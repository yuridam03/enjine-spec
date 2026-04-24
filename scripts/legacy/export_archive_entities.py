#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import struct
import sys
from collections import Counter
from pathlib import Path
from typing import Any

try:
    import blackboxprotobuf  # type: ignore
except ImportError:  # pragma: no cover - operator script
    print(
        "blackboxprotobuf is required. Install it in an isolated venv, for example:\n"
        "  python3 -m venv /tmp/legacy-firestore-tools\n"
        "  /tmp/legacy-firestore-tools/bin/pip install blackboxprotobuf\n"
        "  /tmp/legacy-firestore-tools/bin/python scripts/legacy/export_archive_entities.py ...",
        file=sys.stderr,
    )
    raise


RECORD_TYPE_FULL = 1
CORE_ROOT_KINDS = {"users", "companies", "jobs", "collaborators", "projects"}
ARCHIVE_ONLY_ROOT_KINDS = {
    "changeLogs",
    "rooms",
    "broadcasts",
    "adminTemplates",
    "jobForms",
    "tags",
    "matchingLogs",
    "notifications",
    "topics",
    "promotions",
}
IGNORE_ROOT_KINDS = {"logs", "searchLogs", "btnClicks", "urlClicks", "dailyAnalysis", "config", "tikTokProfile"}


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


def extract_path_segments(msg: dict[str, Any]) -> list[tuple[str, str]]:
    key = msg.get("13")
    if not isinstance(key, dict):
        return []

    raw_path = key.get("14")
    if isinstance(raw_path, dict):
        first_segment = raw_path.get("1")
        if isinstance(first_segment, dict):
            kind = first_segment.get("2")
            doc_id = first_segment.get("4")
            if isinstance(kind, bytes) and isinstance(doc_id, bytes):
                return [(decode_bytes(kind), decode_bytes(doc_id))]
    if isinstance(raw_path, bytes):
        return parse_path_segments(raw_path)

    return []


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


def classify_root_kind(root_kind: str) -> str:
    if root_kind in CORE_ROOT_KINDS:
        return "core_migration"
    if root_kind in ARCHIVE_ONLY_ROOT_KINDS:
        return "archive_only"
    if root_kind in IGNORE_ROOT_KINDS:
        return "ignore"
    return "ignore"


def should_archive_record(path_segments: list[tuple[str, str]]) -> bool:
    if not path_segments:
        return False

    root_kind = path_segments[0][0]
    classification = classify_root_kind(root_kind)
    if classification == "ignore":
        return False

    # `users` root docs are a separate migration problem. `43-7` preserves the
    # non-current descendants (`streams`, `templates`) instead of bulk-copying
    # the massive root collection into the archive layer.
    if root_kind == "users" and len(path_segments) == 1:
        return False

    return True


def safe_json_line(value: Any) -> str:
    return (
        json.dumps(value, ensure_ascii=False)
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="scripts/legacy/export_archive_entities.py",
        description="Decode legacy Firestore export shards into archive NDJSON with full path preservation.",
    )
    parser.add_argument(
        "path",
        help="Path to an export shard or to the all_namespaces/all_kinds directory.",
    )
    parser.add_argument(
        "--output",
        default="tmp/legacy-archive/entities.ndjson",
        help="NDJSON file to write archive rows into.",
    )
    parser.add_argument(
        "--summary-out",
        default="tmp/legacy-archive/summary.json",
        help="JSON file to write extraction summary into.",
    )
    parser.add_argument(
        "--include-root-kinds",
        nargs="*",
        default=sorted(CORE_ROOT_KINDS | ARCHIVE_ONLY_ROOT_KINDS),
        help="Root kinds to preserve. Defaults to all non-ignore kinds from the inventory.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Optional record cap for sampling. 0 means no cap.",
    )
    args = parser.parse_args()

    shards = resolve_shards(Path(args.path))
    output_path = Path(args.output)
    summary_path = Path(args.summary_out)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.parent.mkdir(parents=True, exist_ok=True)

    include_root_kinds = set(args.include_root_kinds)
    root_counts = Counter()
    leaf_counts = Counter()
    classification_counts = Counter()
    root_depth_counts = Counter()
    descendant_counts = Counter()
    total_records = 0

    with output_path.open("w", encoding="utf-8") as handle:
        for shard in shards:
            for record in iter_leveldb_records(shard):
                if record["record_type"] != RECORD_TYPE_FULL or not record["payload"]:
                    continue
                try:
                    msg, _typedef = blackboxprotobuf.decode_message(record["payload"])
                except Exception:
                    continue

                path_segments = extract_path_segments(msg)
                if not path_segments:
                    continue

                root_kind, root_id = path_segments[0]
                if root_kind not in include_root_kinds:
                    continue

                if not should_archive_record(path_segments):
                    continue
                classification = classify_root_kind(root_kind)

                entity_kind, entity_id = path_segments[-1]
                properties = extract_properties(msg)
                row = {
                    "rootKind": root_kind,
                    "rootId": root_id,
                    "entityKind": entity_kind,
                    "entityId": entity_id,
                    "pathSegments": [{"kind": kind, "id": entity_id_} for kind, entity_id_ in path_segments],
                    "depth": len(path_segments),
                    "isRoot": len(path_segments) == 1,
                    "classification": classification,
                    "payload": properties,
                    "source": {
                        "shard": shard.name,
                        "offset": record["offset"],
                    },
                }
                handle.write(safe_json_line(row) + "\n")

                total_records += 1
                root_counts[root_kind] += 1
                leaf_counts[entity_kind] += 1
                classification_counts[classification] += 1
                if row["isRoot"]:
                    root_depth_counts[root_kind] += 1
                else:
                    descendant_counts[root_kind] += 1

                if args.limit and total_records >= args.limit:
                    break
            if args.limit and total_records >= args.limit:
                break

    summary = {
        "sourcePath": str(Path(args.path).resolve()),
        "output": str(output_path.resolve()),
        "includedRootKinds": sorted(include_root_kinds),
        "recordRules": {
            "excludeUsersRootDocuments": True,
        },
        "totalRecords": total_records,
        "classificationCounts": dict(sorted(classification_counts.items())),
        "rootKindCounts": dict(sorted(root_counts.items())),
        "rootRecords": dict(sorted(root_depth_counts.items())),
        "descendantRecords": dict(sorted(descendant_counts.items())),
        "leafKindCounts": dict(sorted(leaf_counts.items())),
    }
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
