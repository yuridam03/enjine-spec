#!/usr/bin/env python3
from __future__ import annotations

import argparse
import collections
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
        "  /tmp/legacy-firestore-tools/bin/python scripts/legacy/inspect_export_records.py ...",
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


def extract_path_info(msg: dict[str, Any]) -> dict[str, Any]:
    key = msg.get("13")
    if not isinstance(key, dict):
        return {
            "root_kind": None,
            "root_id": None,
            "leaf_kind": None,
            "leaf_id": None,
            "path_depth": 0,
            "path": [],
        }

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
                return {
                    "root_kind": kind,
                    "root_id": doc_id,
                    "leaf_kind": kind,
                    "leaf_id": doc_id,
                    "path_depth": 1,
                    "path": [{"kind": kind, "id": doc_id}],
                }

    if not isinstance(raw_path, bytes):
        return {
            "root_kind": None,
            "root_id": None,
            "leaf_kind": None,
            "leaf_id": None,
            "path_depth": 0,
            "path": [],
        }

    path_segments = parse_path_segments(raw_path)
    if not path_segments:
        return {
            "root_kind": None,
            "root_id": None,
            "leaf_kind": None,
            "leaf_id": None,
            "path_depth": 0,
            "path": [],
        }

    root_kind, root_id = path_segments[0]
    leaf_kind, leaf_id = path_segments[-1]
    return {
        "root_kind": root_kind,
        "root_id": root_id,
        "leaf_kind": leaf_kind,
        "leaf_id": leaf_id,
        "path_depth": len(path_segments),
        "path": [
            {"kind": kind, "id": doc_id}
            for kind, doc_id in path_segments
        ],
    }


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
        checksum, length, record_type = struct.unpack("<IHB", data[offset : offset + 7])
        payload_start = offset + 7
        payload_end = payload_start + length
        if payload_end > len(data):
            break
        payload = data[payload_start:payload_end]
        yield {
            "checksum": checksum,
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
        prog="scripts/legacy/inspect_export_records.py",
        description="Inspect Firestore/Datastore export shards by decoding LevelDB log records.",
    )
    parser.add_argument(
        "path",
        help="Path to an export shard or to the all_namespaces/all_kinds directory.",
    )
    parser.add_argument("--kind", help="Only print records for the given kind.")
    parser.add_argument("--limit", type=int, default=20, help="Max records to print.")
    parser.add_argument(
        "--list-kinds",
        action="store_true",
        help="Print distinct root kind names with counts instead of sample records.",
    )
    parser.add_argument(
        "--show-fields",
        nargs="*",
        default=[],
        help="Optional field names to restrict the printed properties.",
    )
    args = parser.parse_args()

    shards = resolve_shards(Path(args.path))
    printed = 0
    kind_counts: collections.Counter[str] = collections.Counter()
    for shard in shards:
        for record in iter_leveldb_records(shard):
            if record["record_type"] != RECORD_TYPE_FULL or not record["payload"]:
                continue
            try:
                msg, _typedef = blackboxprotobuf.decode_message(record["payload"])
            except Exception:
                continue
            path_info = extract_path_info(msg)
            root_kind = path_info["root_kind"]
            if args.list_kinds:
                if root_kind:
                    kind_counts[root_kind] += 1
                continue
            if args.kind and root_kind != args.kind:
                continue
            props = extract_properties(msg)
            if args.show_fields:
                props = {k: v for k, v in props.items() if k in args.show_fields}
            payload = {
                "shard": shard.name,
                "offset": record["offset"],
                "root_kind": root_kind,
                "root_id": path_info["root_id"],
                "leaf_kind": path_info["leaf_kind"],
                "leaf_id": path_info["leaf_id"],
                "path_depth": path_info["path_depth"],
                "path": path_info["path"],
                "properties": props,
            }
            print(json.dumps(payload, ensure_ascii=False))
            printed += 1
            if printed >= args.limit:
                return 0
    if args.list_kinds:
        for kind, count in kind_counts.most_common():
            print(json.dumps({"kind": kind, "count": count}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
