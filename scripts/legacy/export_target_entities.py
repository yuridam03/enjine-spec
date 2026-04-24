#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import struct
import sys
from pathlib import Path
from typing import Any

try:
    import blackboxprotobuf  # type: ignore
except ImportError:  # pragma: no cover - one-off operator script
    print(
        "blackboxprotobuf is required. Install it in an isolated venv, for example:\n"
        "  python3 -m venv /tmp/legacy-firestore-tools\n"
        "  /tmp/legacy-firestore-tools/bin/pip install blackboxprotobuf\n"
        "  /tmp/legacy-firestore-tools/bin/python scripts/legacy/export_target_entities.py ...",
        file=sys.stderr,
    )
    raise


RECORD_TYPE_FULL = 1


def decode_bytes(value: bytes) -> str:
    try:
        return value.decode("utf-8")
    except UnicodeDecodeError:
        return value.hex()


def simplify_value(value: Any) -> Any:
    if isinstance(value, bytes):
        return decode_bytes(value)
    if isinstance(value, dict):
        if "3" in value and len(value) == 1:
            return simplify_value(value["3"])
        if "1" in value and len(value) == 1:
            return value["1"]
        return {k: simplify_value(v) for k, v in value.items()}
    if isinstance(value, list):
        return [simplify_value(v) for v in value]
    return value


def read_varint(buf: bytes, offset: int) -> tuple[int, int]:
    value = 0
    shift = 0
    while offset < len(buf):
        byte = buf[offset]
        offset += 1
        value |= (byte & 0x7F) << shift
        if byte < 0x80:
            return value, offset
        shift += 7
    raise ValueError("unterminated varint")


def parse_path_segments(raw_path: bytes) -> list[tuple[str, str]]:
    segments: list[tuple[str, str]] = []
    for chunk in raw_path.split(b"\x0c"):
        if not chunk:
            continue

        try:
            offset = 1 if chunk[0] == 0x0B else 0
            if offset >= len(chunk) or chunk[offset] != 0x12:
                continue
            offset += 1

            kind_length, offset = read_varint(chunk, offset)
            kind = chunk[offset : offset + kind_length]
            offset += kind_length

            if offset >= len(chunk) or chunk[offset] != 0x22:
                continue
            offset += 1

            doc_id_length, offset = read_varint(chunk, offset)
            doc_id = chunk[offset : offset + doc_id_length]
        except (IndexError, ValueError):
            continue

        segments.append((decode_bytes(kind), decode_bytes(doc_id)))

    return segments


def extract_root_ref(msg: dict[str, Any]) -> tuple[str | None, str | None]:
    key = msg.get("13")
    if not isinstance(key, dict):
        return None, None

    raw_path = key.get("14")
    if isinstance(raw_path, dict):
        first_segment = raw_path.get("1")
        if isinstance(first_segment, dict):
            kind = first_segment.get("2")
            doc_id = first_segment.get("4")
            if isinstance(kind, bytes):
                kind = decode_bytes(kind)
            if isinstance(doc_id, bytes):
                doc_id = decode_bytes(doc_id)
            if isinstance(kind, str) and isinstance(doc_id, str):
                return kind, doc_id

    if isinstance(raw_path, bytes):
        segments = parse_path_segments(raw_path)
        if len(segments) == 1:
            return segments[0]

    return None, None


def extract_properties(msg: dict[str, Any]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for item in msg.get("15", []):
        if not isinstance(item, dict):
            continue
        name = item.get("3")
        value = item.get("5")
        if not isinstance(name, bytes):
            continue
        key = decode_bytes(name)
        simplified = simplify_value(value)
        if key in result:
            existing = result[key]
            if isinstance(existing, list):
                existing.append(simplified)
            else:
                result[key] = [existing, simplified]
        else:
            result[key] = simplified
    return result


def iter_leveldb_records(shard: Path):
    data = shard.read_bytes()
    offset = 0
    while offset + 7 <= len(data):
        _checksum, length, record_type = struct.unpack("<IHB", data[offset : offset + 7])
        payload_start = offset + 7
        payload_end = payload_start + length
        if payload_end > len(data):
            break
        payload = data[payload_start:payload_end]
        yield {
            "length": length,
            "record_type": record_type,
            "payload": payload,
            "offset": offset,
        }
        offset = payload_end


def resolve_shards(path: Path) -> list[Path]:
    if path.is_file():
        return [path]
    if path.is_dir():
        return sorted(path.glob("output-*"))
    raise FileNotFoundError(path)


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="scripts/legacy/export_target_entities.py",
        description="Extract root Firestore entities from legacy export shards into JSON files.",
    )
    parser.add_argument(
        "path",
        help="Path to an export shard or to the all_namespaces/all_kinds directory.",
    )
    parser.add_argument(
        "--kinds",
        nargs="+",
        default=["companies", "users", "projects"],
        help="Target root kinds to export.",
    )
    parser.add_argument(
        "--output-dir",
        default="tmp/legacy-export",
        help="Directory to write <kind>.json files into.",
    )
    parser.add_argument(
        "--limit-per-kind",
        type=int,
        default=0,
        help="Optional cap per kind for sampling. 0 means no limit.",
    )
    args = parser.parse_args()

    shards = resolve_shards(Path(args.path))
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    targets = set(args.kinds)
    extracted: dict[str, dict[str, dict[str, Any]]] = {kind: {} for kind in targets}

    def reached_limit_for_all_kinds() -> bool:
        if args.limit_per_kind <= 0:
            return False
        return all(len(extracted[kind]) >= args.limit_per_kind for kind in targets)

    for shard in shards:
        for record in iter_leveldb_records(shard):
            if record["record_type"] != RECORD_TYPE_FULL or not record["payload"]:
                continue
            try:
                msg, _typedef = blackboxprotobuf.decode_message(record["payload"])
            except Exception:
                continue

            root_kind, root_id = extract_root_ref(msg)
            if root_kind is None or root_id is None:
                continue
            if root_kind not in targets:
                continue

            if args.limit_per_kind and len(extracted[root_kind]) >= args.limit_per_kind:
                continue

            extracted[root_kind][root_id] = {
                "id": root_id,
                "kind": root_kind,
                "properties": extract_properties(msg),
                "source": {
                    "shard": shard.name,
                    "offset": record["offset"],
                },
            }

            if reached_limit_for_all_kinds():
                break
        if reached_limit_for_all_kinds():
            break

    summary: list[dict[str, Any]] = []
    for kind in sorted(targets):
        records = list(extracted[kind].values())
        records.sort(key=lambda item: item["id"])
        out_path = output_dir / f"{kind}.json"
        out_path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n")
        summary.append({"kind": kind, "count": len(records), "path": str(out_path)})

    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
