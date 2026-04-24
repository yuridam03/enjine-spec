#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import re
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any


CODEX_SESSIONS_DIR = Path.home() / ".openclaw" / "agents" / "codex" / "sessions"
GIN_SESSIONS_JSON = Path.home() / ".openclaw" / "agents" / "gin" / "sessions" / "sessions.json"
STATE_PATH = Path.home() / ".openclaw" / "agents" / "gin" / "state" / "progress_watchdog.json"
GIN_WORK_CHANNEL = "1478632013568282777"
PLAN_RE = re.compile(r"docs/plans/\S+?\.md")
RUN_ID_RE = re.compile(r"\brun_id=([A-Za-z0-9._:-]+)")
CODEX_ACP_MARKER = "codex-acp"
QUEUE_OWNER_MARKER = "acpx/dist/cli.js __queue-owner"


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def parse_ts(raw: str | None) -> datetime | None:
    if not raw:
        return None
    return datetime.fromisoformat(raw.replace("Z", "+00:00"))


def load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def save_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        json.dump(value, fh, ensure_ascii=False, indent=2)


def current_gin_session_file() -> Path | None:
    data = load_json(GIN_SESSIONS_JSON, {"sessions": []})
    session_key = f"agent:gin:discord:channel:{GIN_WORK_CHANNEL}"
    sessions = data.get("sessions", [])
    if isinstance(sessions, list):
        for session in sessions:
            if session.get("sessionKey") == session_key:
                session_id = session.get("sessionId")
                if session_id:
                    path = GIN_SESSIONS_JSON.parent / f"{session_id}.jsonl"
                    if path.exists():
                        return path
    session = data.get(session_key)
    if isinstance(session, dict):
        session_id = session.get("sessionId")
        if session_id:
            path = GIN_SESSIONS_JSON.parent / f"{session_id}.jsonl"
            if path.exists():
                return path
    return None


def list_processes() -> list[dict[str, Any]]:
    result = subprocess.run(
        ["ps", "-ax", "-o", "pid=,ppid=,etime=,command="],
        check=True,
        capture_output=True,
        text=True,
    )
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


def extract_run_context_from_discord() -> dict[str, dict[str, str | None]]:
    session_file = current_gin_session_file()
    if not session_file:
        return {}
    result: dict[str, dict[str, str | None]] = {}
    with session_file.open("r", encoding="utf-8") as fh:
        for line in fh:
            obj = json.loads(line)
            if obj.get("type") != "message":
                continue
            message = obj.get("message", {})
            content = message.get("content")
            if isinstance(content, list):
                text = "\n".join(
                    part.get("text", "") for part in content if part.get("type") == "text"
                )
            elif isinstance(content, str):
                text = content
            else:
                text = ""
            run_id_match = RUN_ID_RE.search(text)
            if not run_id_match:
                continue
            plan_match = PLAN_RE.search(text)
            run_id = run_id_match.group(1)
            result[run_id] = {
                "plan_path": plan_match.group(0) if plan_match else None,
            }
    return result


def trailing_summary(stream_path: Path) -> tuple[str | None, str | None]:
    last_ts: str | None = None
    delta_buf: list[str] = []
    summary: str | None = None
    with stream_path.open("r", encoding="utf-8") as fh:
        lines = fh.readlines()[-80:]
    for raw in reversed(lines):
        obj = json.loads(raw)
        last_ts = last_ts or obj.get("ts")
        kind = obj.get("kind")
        if kind == "system_event":
            text = obj.get("text")
            if text:
                summary = text.strip()
                break
        if kind == "assistant_delta":
            delta = obj.get("delta", "")
            if delta:
                delta_buf.append(delta)
                continue
        if delta_buf:
            break
    if not summary and delta_buf:
        summary = "".join(reversed(delta_buf)).strip()
    if summary:
        summary = re.sub(r"\s+", " ", summary).strip()
        if len(summary) > 180:
            summary = summary[:177] + "..."
    return last_ts, summary


def load_active_runs() -> list[dict[str, Any]]:
    discord_context = extract_run_context_from_discord()
    processes = list_processes()
    rows: list[dict[str, Any]] = []
    for path in CODEX_SESSIONS_DIR.glob("*.acp-stream.jsonl"):
        last = None
        with path.open("r", encoding="utf-8") as fh:
            for line in fh:
                last = json.loads(line)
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
        run_id = last.get("runId")
        last_ts, summary = trailing_summary(path)
        ts_dt = parse_ts(last_ts)
        idle_seconds = int((now_utc() - ts_dt).total_seconds()) if ts_dt else None
        ctx_info = discord_context.get(run_id, {})
        rows.append(
            {
                "run_id": run_id,
                "stream_file": str(path),
                "childSessionKey": last.get("childSessionKey"),
                "plan_path": ctx_info.get("plan_path"),
                "last_ts": last_ts,
                "idle_seconds": idle_seconds,
                "summary": summary,
                "process_count": len(processes),
            }
        )
    return sorted(rows, key=lambda row: row.get("last_ts") or "")


def sync_state() -> dict[str, Any]:
    state = load_json(STATE_PATH, {"runs": {}})
    active_runs = load_active_runs()
    active_ids = {row["run_id"] for row in active_runs if row.get("run_id")}
    runs = state.setdefault("runs", {})
    for run_id in list(runs.keys()):
        if run_id not in active_ids:
            runs.pop(run_id, None)
    return state


def cmd_due(args: argparse.Namespace) -> int:
    state = sync_state()
    active_runs = load_active_runs()
    threshold = timedelta(minutes=args.threshold_minutes)
    due: list[dict[str, Any]] = []
    for row in active_runs:
        run_id = row.get("run_id")
        if not run_id:
            continue
        record = state["runs"].get(run_id, {})
        last_announced = parse_ts(record.get("last_announced_at"))
        if last_announced and now_utc() - last_announced < threshold:
            continue
        state["runs"].setdefault(run_id, {"last_announced_at": None})
        due.append(row)
    save_json(STATE_PATH, state)
    print(json.dumps({"due": due}, ensure_ascii=False, indent=2))
    return 0


def cmd_mark_announced(args: argparse.Namespace) -> int:
    state = sync_state()
    runs = state.setdefault("runs", {})
    runs.setdefault(args.run_id, {})
    runs[args.run_id]["last_announced_at"] = now_utc().isoformat().replace("+00:00", "Z")
    save_json(STATE_PATH, state)
    print(json.dumps({"run_id": args.run_id, "marked": True}, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Throttle long-running ACP progress announcements for gin"
    )
    sub = parser.add_subparsers(dest="command", required=True)

    due = sub.add_parser("due")
    due.add_argument("--threshold-minutes", type=int, default=10)

    mark = sub.add_parser("mark-announced")
    mark.add_argument("--run-id", required=True)
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    if args.command == "due":
        return cmd_due(args)
    if args.command == "mark-announced":
        return cmd_mark_announced(args)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
