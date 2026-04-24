#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import os
import signal
import subprocess
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


CODEX_SESSIONS_DIR = Path.home() / ".openclaw" / "agents" / "codex" / "sessions"
QUEUE_OWNER_MARKER = "acpx/dist/cli.js __queue-owner"
CODEX_ACP_MARKER = "codex-acp"


@dataclass
class Proc:
    pid: int
    ppid: int
    etime_seconds: int
    command: str


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Clean up orphan codex ACP processes when no unfinished ACP stream remains."
    )
    parser.add_argument("--dry-run", action="store_true", help="Report only")
    parser.add_argument(
        "--min-age-seconds",
        type=int,
        default=600,
        help="Only kill matching processes older than this age",
    )
    parser.add_argument(
        "--active-grace-seconds",
        type=int,
        default=300,
        help="If an unfinished stream was updated within this window, skip cleanup",
    )
    return parser.parse_args()


def parse_etime(raw: str) -> int:
    raw = raw.strip()
    day_part = 0
    time_part = raw
    if "-" in raw:
        days, time_part = raw.split("-", 1)
        day_part = int(days) * 86400
    parts = [int(part) for part in time_part.split(":")]
    if len(parts) == 3:
        hours, minutes, seconds = parts
    elif len(parts) == 2:
        hours = 0
        minutes, seconds = parts
    elif len(parts) == 1:
        hours = 0
        minutes = 0
        seconds = parts[0]
    else:
        raise ValueError(f"unexpected etime: {raw}")
    return day_part + hours * 3600 + minutes * 60 + seconds


def load_last_stream_event(path: Path) -> dict[str, Any] | None:
    last = None
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            last = json.loads(line)
    return last


def unfinished_streams(active_grace_seconds: int) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    rows: list[dict[str, Any]] = []
    for path in CODEX_SESSIONS_DIR.glob("*.acp-stream.jsonl"):
        last = load_last_stream_event(path)
        if not last:
            continue
        kind = last.get("kind")
        ctx = last.get("contextKey", "")
        phase = last.get("phase")
        done = (kind == "system_event" and ctx.endswith(":done")) or (
            kind == "lifecycle" and phase == "end"
        )
        if done:
            continue
        ts = last.get("ts")
        age_seconds = None
        if ts:
            age_seconds = int((now - datetime.fromisoformat(ts.replace("Z", "+00:00"))).total_seconds())
        rows.append(
            {
                "stream_file": str(path),
                "ts": ts,
                "age_seconds": age_seconds,
                "recent": age_seconds is not None and age_seconds <= active_grace_seconds,
                "kind": kind,
                "contextKey": ctx,
                "phase": phase,
            }
        )
    return rows


def list_matching_processes() -> list[Proc]:
    result = subprocess.run(
        ["ps", "-ax", "-o", "pid=,ppid=,etime=,command="],
        check=True,
        capture_output=True,
        text=True,
    )
    matches: list[Proc] = []
    for line in result.stdout.splitlines():
        line = line.rstrip()
        if not line:
            continue
        try:
            pid_s, ppid_s, etime_s, command = line.split(None, 3)
        except ValueError:
            continue
        if QUEUE_OWNER_MARKER not in command and CODEX_ACP_MARKER not in command:
            continue
        matches.append(
            Proc(
                pid=int(pid_s),
                ppid=int(ppid_s),
                etime_seconds=parse_etime(etime_s),
                command=command,
            )
        )
    return matches


def kill_processes(processes: list[Proc]) -> None:
    for proc in sorted(processes, key=lambda item: (item.ppid == 1, item.etime_seconds), reverse=True):
        os.kill(proc.pid, signal.SIGTERM)


def main() -> int:
    args = parse_args()
    unfinished = unfinished_streams(args.active_grace_seconds)
    recent_unfinished = [row for row in unfinished if row["recent"]]
    processes = [proc for proc in list_matching_processes() if proc.etime_seconds >= args.min_age_seconds]

    payload: dict[str, Any] = {
        "dry_run": args.dry_run,
        "active_grace_seconds": args.active_grace_seconds,
        "min_age_seconds": args.min_age_seconds,
        "unfinished_streams": unfinished,
        "candidate_processes": [
            {
                "pid": proc.pid,
                "ppid": proc.ppid,
                "etime_seconds": proc.etime_seconds,
                "command": proc.command,
            }
            for proc in processes
        ],
        "killed": [],
        "skipped": False,
        "reason": "",
    }

    if recent_unfinished:
        payload["skipped"] = True
        payload["reason"] = "recent unfinished ACP stream exists"
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    if not args.dry_run and processes:
        kill_processes(processes)
        payload["killed"] = [proc.pid for proc in processes]

    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
