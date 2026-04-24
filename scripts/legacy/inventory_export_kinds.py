#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

try:
    import blackboxprotobuf  # type: ignore
except ImportError as exc:  # pragma: no cover - operator script
    raise SystemExit(
        "blackboxprotobuf is required. Use the isolated venv prepared for legacy tooling:\n"
        "  /tmp/legacy-firestore-tools/bin/python scripts/legacy/inventory_export_kinds.py ..."
    ) from exc

from inspect_export_records import (  # noqa: E402
    RECORD_TYPE_FULL,
    extract_path_info,
    extract_properties,
    iter_leveldb_records,
    resolve_shards,
)


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="scripts/legacy/inventory_export_kinds.py",
        description="Build a reproducible kind inventory from a legacy Firestore export.",
    )
    parser.add_argument(
        "path",
        help="Path to export all_namespaces/all_kinds directory or a single shard.",
    )
    parser.add_argument(
        "--output",
        default="tmp/legacy-export/kind_inventory.json",
        help="Output JSON path.",
    )
    parser.add_argument(
        "--sample-fields-limit",
        type=int,
        default=20,
        help="Maximum number of field names to keep in the inventory for each kind.",
    )
    parser.add_argument(
        "--progress-every",
        type=int,
        default=100000,
        help="Print a progress line to stderr every N decoded records. 0 disables progress output.",
    )
    args = parser.parse_args()

    shards = resolve_shards(Path(args.path))
    by_kind: dict[str, dict[str, Any]] = {}
    decoded_records = 0

    for shard in shards:
        for record in iter_leveldb_records(shard):
            if record["record_type"] != RECORD_TYPE_FULL or not record["payload"]:
                continue
            try:
                msg, _typedef = blackboxprotobuf.decode_message(record["payload"])
            except Exception:
                continue
            decoded_records += 1
            if args.progress_every and decoded_records % args.progress_every == 0:
                print(
                    json.dumps(
                        {
                            "progress_records": decoded_records,
                            "progress_kinds": len(by_kind),
                            "current_shard": shard.name,
                        }
                    ),
                    flush=True,
                )

            path_info = extract_path_info(msg)
            root_kind = path_info["root_kind"]
            if not root_kind:
                continue

            props = extract_properties(msg)
            item = by_kind.setdefault(
                root_kind,
                {
                    "kind": root_kind,
                    "count": 0,
                    "sample_root_id": None,
                    "sample_leaf_kind": None,
                    "sample_leaf_id": None,
                    "sample_shard": None,
                    "sample_offset": None,
                    "sample_fields": {},
                    "leaf_kind_counts": {},
                    "path_depth_counts": {},
                },
            )

            item["count"] += 1
            leaf_kind = path_info["leaf_kind"] or root_kind
            path_depth = str(path_info["path_depth"])
            item["leaf_kind_counts"][leaf_kind] = item["leaf_kind_counts"].get(leaf_kind, 0) + 1
            item["path_depth_counts"][path_depth] = item["path_depth_counts"].get(path_depth, 0) + 1

            if item["sample_root_id"] is None:
                props = extract_properties(msg)
                item["sample_root_id"] = path_info["root_id"]
                item["sample_leaf_kind"] = path_info["leaf_kind"]
                item["sample_leaf_id"] = path_info["leaf_id"]
                item["sample_shard"] = shard.name
                item["sample_offset"] = record["offset"]
                sample_fields: dict[str, Any] = {}
                for key in sorted(props.keys())[: args.sample_fields_limit]:
                    sample_fields[key] = props[key]
                item["sample_fields"] = sample_fields

    inventory: list[dict[str, Any]] = []
    for kind in sorted(by_kind.keys()):
        item = by_kind[kind]
        inventory.append(
            {
                "kind": kind,
                "count": item["count"],
                "sample_root_id": item["sample_root_id"],
                "sample_leaf_kind": item["sample_leaf_kind"],
                "sample_leaf_id": item["sample_leaf_id"],
                "sample_shard": item["sample_shard"],
                "sample_offset": item["sample_offset"],
                "sample_fields": item["sample_fields"],
                "sample_field_names": sorted(item["sample_fields"].keys()),
                "leaf_kind_counts": dict(sorted(item["leaf_kind_counts"].items(), key=lambda kv: (-kv[1], kv[0]))),
                "path_depth_counts": dict(sorted(item["path_depth_counts"].items(), key=lambda kv: (int(kv[0]), kv[1]))),
            }
        )

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n")
    print(str(output_path))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
