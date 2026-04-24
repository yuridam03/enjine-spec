#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
from pathlib import Path

from env_loader import DEFAULT_ACP_ENV_KEYS, resolve_acp_env, repo_root


def mask(value: str) -> str:
    if len(value) <= 8:
        return "*" * len(value)
    return f"{value[:6]}...{value[-4:]}"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="scripts/acp/acpctl env-status",
        description=(
            "Show which layer resolves ACP-related environment variables. "
            "Resolution order: process env -> project .env.local -> ~/.openclaw/openclaw.json env.vars."
        ),
    )
    parser.add_argument(
        "--key",
        action="append",
        dest="keys",
        help="Inspect a specific environment variable. Repeatable.",
    )
    parser.add_argument(
        "--show-values",
        action="store_true",
        help="Print raw values instead of masked values.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit machine-readable JSON.",
    )
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    keys = tuple(args.keys) if args.keys else DEFAULT_ACP_ENV_KEYS
    project_root = repo_root()
    env_file = project_root / ".env.local"
    openclaw_file = Path.home() / ".openclaw" / "openclaw.json"
    resolved = resolve_acp_env(keys=keys, project_root=project_root)

    rows = []
    for key in keys:
        info = resolved.get(key)
        if info:
            value = info["value"] if args.show_values else mask(info["value"])
            rows.append(
                {
                    "key": key,
                    "resolved": True,
                    "source": info["source"],
                    "value": value,
                }
            )
        else:
            rows.append(
                {
                    "key": key,
                    "resolved": False,
                    "source": "",
                    "value": "",
                }
            )

    if args.json:
        print(
            json.dumps(
                {
                    "project_root": str(project_root),
                    "project_env_file": str(env_file),
                    "openclaw_config": str(openclaw_file),
                    "resolution_order": [
                        "process env",
                        str(env_file),
                        str(openclaw_file),
                    ],
                    "rows": rows,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    print(f"project_root: {project_root}")
    print(f"project_env_file: {env_file}")
    print(f"openclaw_config: {openclaw_file}")
    print("resolution_order: process env -> project .env.local -> ~/.openclaw/openclaw.json env.vars")
    print("")
    for row in rows:
        status = "set" if row["resolved"] else "missing"
        if row["resolved"]:
            print(f"{row['key']}: {status} | source={row['source']} | value={row['value']}")
        else:
            print(f"{row['key']}: {status}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
