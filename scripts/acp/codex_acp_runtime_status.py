#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path
from typing import Any


CODEX_SESSIONS_DIR = Path.home() / ".openclaw" / "agents" / "codex" / "sessions"
CODEX_ACP_MARKER = "codex-acp"
QUEUE_OWNER_MARKER = "acpx/dist/cli.js __queue-owner"


def load_unfinished_streams() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    rows: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []
    for path in CODEX_SESSIONS_DIR.glob("*.acp-stream.jsonl"):
        last = None
        try:
            with path.open("r", encoding="utf-8") as fh:
                for line_number, line in enumerate(fh, start=1):
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        last = json.loads(line)
                    except json.JSONDecodeError as exc:
                        errors.append(
                            {
                                "stream_file": str(path),
                                "line": line_number,
                                "error": f"JSON decode error: {exc.msg}",
                            }
                        )
        except OSError as exc:
            errors.append({"stream_file": str(path), "error": str(exc)})
            continue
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
        rows.append(
            {
                "stream_file": str(path),
                "ts": last.get("ts"),
                "kind": kind,
                "contextKey": ctx,
                "phase": phase,
                "runId": last.get("runId"),
                "childSessionKey": last.get("childSessionKey"),
            }
        )
    return rows, errors


def list_processes() -> list[dict[str, Any]]:
    try:
        result = subprocess.run(
            ["ps", "-ax", "-o", "pid=,ppid=,etime=,command="],
            check=True,
            capture_output=True,
            text=True,
        )
    except (OSError, subprocess.CalledProcessError, PermissionError):
        return []

    rows: list[dict[str, Any]] = []
    for line in result.stdout.splitlines():
        line = line.rstrip()
        if not line:
            continue
        try:
            pid_s, ppid_s, etime_s, command = line.split(None, 3)
        except ValueError:
            continue
        if CODEX_ACP_MARKER not in command and QUEUE_OWNER_MARKER not in command:
            continue
        rows.append(
            {
                "pid": int(pid_s),
                "ppid": int(ppid_s),
                "etime": etime_s,
                "command": command,
            }
        )
    return rows


def collect_process_error() -> str | None:
    try:
        subprocess.run(
            ["ps", "-ax", "-o", "pid=,ppid=,etime=,command="],
            check=True,
            capture_output=True,
            text=True,
        )
    except (OSError, subprocess.CalledProcessError, PermissionError) as exc:
        return str(exc)
    return None


def build_payload() -> dict[str, Any]:
    unfinished_streams, stream_errors = load_unfinished_streams()
    processes = list_processes()
    payload = {
        "unfinished_streams": unfinished_streams,
        "processes": processes,
    }
    if stream_errors:
        payload["stream_errors"] = stream_errors
    if not processes:
        process_error = collect_process_error()
        if process_error:
            payload["process_error"] = process_error
    return payload


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="scripts/acp/acpctl runtime-status",
        description="Report unfinished Codex ACP stream files together with live codex-acp and queue-owner OS processes.",
        epilog=(
            "Examples:\n"
            "  scripts/acp/acpctl runtime-status\n"
            "  scripts/acp/acpctl runtime-status --summary"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--summary",
        action="store_true",
        help="Print a short human-readable summary instead of full JSON.",
    )
    return parser.parse_args()


def print_summary(payload: dict[str, Any]) -> None:
    unfinished = payload["unfinished_streams"]
    processes = payload["processes"]
    print(f"unfinished_streams: {len(unfinished)}")
    for row in unfinished:
        run_id = row.get("runId") or "-"
        stream_file = Path(row["stream_file"]).name
        ts = row.get("ts") or "-"
        print(f"- run_id={run_id} ts={ts} stream={stream_file}")

    print(f"processes: {len(processes)}")
    for row in processes:
        marker = "codex-acp" if CODEX_ACP_MARKER in row["command"] else "__queue-owner"
        print(f"- pid={row['pid']} etime={row['etime']} kind={marker}")

    stream_errors = payload.get("stream_errors", [])
    if stream_errors:
        print(f"stream_errors: {len(stream_errors)}")
        for row in stream_errors[:5]:
            line_info = f" line={row['line']}" if "line" in row else ""
            print(f"- stream={Path(row['stream_file']).name}{line_info} error={row['error']}")

    process_error = payload.get("process_error")
    if process_error:
        print(f"process_error: {process_error}")


def main() -> int:
    args = parse_args()
    payload = build_payload()
    if args.summary:
        print_summary(payload)
        return 0
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
