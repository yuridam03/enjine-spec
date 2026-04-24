#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = PROJECT_ROOT / ".sheets-config.json"
EXAMPLE_PATH = PROJECT_ROOT / ".sheets-config.example.json"


def load_status() -> dict:
    status: dict[str, object] = {
        "project_root": str(PROJECT_ROOT),
        "config_path": str(CONFIG_PATH),
        "config_exists": CONFIG_PATH.exists(),
        "example_path": str(EXAMPLE_PATH),
        "example_exists": EXAMPLE_PATH.exists(),
        "configured": False,
    }

    if not CONFIG_PATH.exists():
        return status

    try:
        config = json.loads(CONFIG_PATH.read_text())
    except Exception as exc:  # pragma: no cover - defensive status reporting
        status["error"] = f"invalid_json: {exc}"
        return status

    key_path_raw = config.get("keyFilePath", "")
    key_path = Path(key_path_raw).expanduser() if key_path_raw else None
    spreadsheet_id = config.get("spreadsheetId", "")
    worker_name = config.get("workerName", "")
    sheets = config.get("sheets", {}) or {}

    status.update(
        {
            "spreadsheet_id": spreadsheet_id,
            "worker_name": worker_name,
            "key_file_path": str(key_path) if key_path else "",
            "key_file_exists": bool(key_path and key_path.exists()),
            "build_sheet": sheets.get("build", ""),
            "work_sheet": sheets.get("work", ""),
            "configured": bool(
                spreadsheet_id
                and spreadsheet_id != "YOUR_SPREADSHEET_ID"
                and key_path
                and key_path_raw != "/path/to/service-account-key.json"
                and key_path.exists()
            ),
        }
    )
    return status


def print_human(status: dict) -> None:
    print(f"project_root: {status['project_root']}")
    print(f"config_exists: {status['config_exists']}")
    if "error" in status:
        print(f"error: {status['error']}")
        return
    if not status["config_exists"]:
        print("configured: False")
        print(f"hint: create {status['config_path']} from {status['example_path']}")
        return
    print(f"configured: {status['configured']}")
    print(f"spreadsheet_id: {status.get('spreadsheet_id', '')}")
    print(f"worker_name: {status.get('worker_name', '')}")
    print(f"key_file_path: {status.get('key_file_path', '')}")
    print(f"key_file_exists: {status.get('key_file_exists', False)}")
    print(f"work_sheet: {status.get('work_sheet', '')}")
    print(f"build_sheet: {status.get('build_sheet', '')}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="scripts/acp/acpctl sheets-status",
        description="Check spreadsheet integration config and service account key state.",
    )
    parser.add_argument("--json", action="store_true", help="Print machine-readable JSON.")
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Exit non-zero when spreadsheet integration is not fully configured.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    status = load_status()
    if args.json:
        print(json.dumps(status, ensure_ascii=False, indent=2))
    else:
        print_human(status)

    if args.strict and not status.get("configured", False):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
