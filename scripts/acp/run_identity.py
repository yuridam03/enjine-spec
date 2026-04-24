#!/usr/bin/env python3
from __future__ import annotations

import argparse
import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any


STATE_PATH = Path.home() / ".openclaw" / "agents" / "gin" / "state" / "run_identity.json"
STALE_AFTER = timedelta(hours=8)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def load_state() -> dict[str, Any]:
    if not STATE_PATH.exists():
        return {"runs": {}}
    with STATE_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def save_state(state: dict[str, Any]) -> None:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with STATE_PATH.open("w", encoding="utf-8") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=2)


def plan_key(plan_path: str, workflow: str) -> str:
    raw = f"{workflow}:{plan_path}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:16]


def is_stale(run: dict[str, Any]) -> bool:
    started_at = run.get("started_at")
    if not started_at:
        return True
    dt = datetime.fromisoformat(started_at.replace("Z", "+00:00"))
    return utcnow() - dt > STALE_AFTER


def cmd_start(args: argparse.Namespace) -> int:
    state = load_state()
    key = plan_key(args.plan_path, args.workflow)
    runs = state.setdefault("runs", {})
    run = runs.get(key)
    if run and not run.get("completed_at") and not is_stale(run):
        payload = run
    else:
        payload = {
            "run_id": f"{args.workflow}-{uuid.uuid4()}",
            "plan_path": args.plan_path,
            "workflow": args.workflow,
            "started_at": utcnow().isoformat().replace("+00:00", "Z"),
            "completed_at": None,
        }
        runs[key] = payload
        save_state(state)
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


def cmd_current(args: argparse.Namespace) -> int:
    state = load_state()
    run = state.get("runs", {}).get(plan_key(args.plan_path, args.workflow))
    print(json.dumps({"run": run}, ensure_ascii=False, indent=2))
    return 0


def cmd_complete(args: argparse.Namespace) -> int:
    state = load_state()
    key = plan_key(args.plan_path, args.workflow)
    run = state.get("runs", {}).get(key)
    if not run:
        raise SystemExit("run not found")
    run["completed_at"] = utcnow().isoformat().replace("+00:00", "Z")
    save_state(state)
    print(json.dumps(run, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Manage stable run_id values for ACP plan runs")
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("start", "current", "complete"):
        cmd = sub.add_parser(name)
        cmd.add_argument("--plan-path", required=True)
        cmd.add_argument("--workflow", required=True)
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    if args.command == "start":
        return cmd_start(args)
    if args.command == "current":
        return cmd_current(args)
    if args.command == "complete":
        return cmd_complete(args)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
