#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import os
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any


GIN_SESSIONS_JSON = Path.home() / ".openclaw" / "agents" / "gin" / "sessions" / "sessions.json"
STATE_PATH = Path.home() / ".openclaw" / "agents" / "gin" / "state" / "webhook_completion_queue.json"
GIN_WORK_CHANNEL = "1478632013568282777"
WOKKA_SENDER_ID = "1481419443044094105"
PLAN_RE = re.compile(r"docs/plans/\S+?\.md")
RUN_ID_RE = re.compile(r"\brun_id=([A-Za-z0-9._:-]+)")
MESSAGE_ID_RE = re.compile(r'"message_id":\s*"([^"]+)"')
SENDER_ID_RE = re.compile(r'"sender_id":\s*"([^"]+)"')
WAS_MENTIONED_RE = re.compile(r'"was_mentioned":\s*(true|false)')


@dataclass
class Event:
    message_id: str
    timestamp: str
    sender_id: str
    session_id: str
    summary: str
    plan_path: str | None
    run_id: str | None
    status: str


def load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def save_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        json.dump(value, fh, ensure_ascii=False, indent=2)


def current_gin_session_file() -> Path:
    data = load_json(GIN_SESSIONS_JSON, {"sessions": []})
    session_key = f"agent:gin:discord:channel:{GIN_WORK_CHANNEL}"
    sessions = data.get("sessions", [])
    if isinstance(sessions, list):
        for session in sessions:
            if session.get("sessionKey") == session_key:
                session_id = session.get("sessionId")
                if session_id:
                    return GIN_SESSIONS_JSON.parent / f"{session_id}.jsonl"
    session = data.get(session_key)
    if isinstance(session, dict):
        session_id = session.get("sessionId")
        if session_id:
            return GIN_SESSIONS_JSON.parent / f"{session_id}.jsonl"
    raise SystemExit("gin work-channel session not found")


def extract_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(part.get("text", "") for part in content if part.get("type") == "text")
    return ""


def parse_completion_event(message_text: str, session_id: str, timestamp: str) -> Event | None:
    message_id_match = MESSAGE_ID_RE.search(message_text)
    sender_id_match = SENDER_ID_RE.search(message_text)
    mentioned_match = WAS_MENTIONED_RE.search(message_text)
    if not message_id_match or not sender_id_match or not mentioned_match:
        return None
    sender_id = sender_id_match.group(1)
    if sender_id != WOKKA_SENDER_ID or mentioned_match.group(1) != "true":
        return None
    if "次のタスクも待ってますぜ。" not in message_text:
        return None
    plan_match = PLAN_RE.search(message_text)
    run_id_match = RUN_ID_RE.search(message_text)
    raw_summary = message_text.split("```", 4)[-1].strip()
    raw_summary = raw_summary.replace("\n", " ").strip()
    return Event(
        message_id=message_id_match.group(1),
        timestamp=timestamp,
        sender_id=sender_id,
        session_id=session_id,
        summary=raw_summary,
        plan_path=plan_match.group(0) if plan_match else None,
        run_id=run_id_match.group(1) if run_id_match else None,
        status="new",
    )


def sync_events(state: dict[str, Any]) -> dict[str, Any]:
    state.setdefault("events", {})
    session_file = current_gin_session_file()
    completion_events: list[Event] = []
    with session_file.open("r", encoding="utf-8") as fh:
        for line in fh:
            obj = json.loads(line)
            if obj.get("type") != "message":
                continue
            message = obj.get("message", {})
            if message.get("role") != "user":
                continue
            message_text = extract_text(message.get("content"))
            if not message_text:
                continue
            event = parse_completion_event(message_text, session_file.stem, obj.get("timestamp", ""))
            if not event:
                continue
            completion_events.append(event)

    if not completion_events:
        return state

    last_seen = state.get("last_seen")
    if not last_seen and not state["events"]:
        latest = completion_events[-1]
        state["last_seen"] = {"timestamp": latest.timestamp, "message_id": latest.message_id}
        return state

    last_seen_timestamp = ""
    last_seen_message_id = ""
    if isinstance(last_seen, dict):
        last_seen_timestamp = last_seen.get("timestamp", "")
        last_seen_message_id = last_seen.get("message_id", "")

    for event in completion_events:
        existing = state["events"].get(event.message_id)
        if existing:
            continue
        if (event.timestamp, event.message_id) <= (last_seen_timestamp, last_seen_message_id):
            continue
        state["events"][event.message_id] = asdict(event)

    latest = completion_events[-1]
    state["last_seen"] = {"timestamp": latest.timestamp, "message_id": latest.message_id}
    return state


def ordered_events(state: dict[str, Any], status: str | None = None) -> list[dict[str, Any]]:
    events = list(state.get("events", {}).values())
    if status:
        events = [event for event in events if event.get("status") == status]
    return sorted(events, key=lambda event: (event.get("timestamp", ""), event.get("message_id", "")))


def cmd_sync(_args: argparse.Namespace) -> int:
    state = sync_events(load_json(STATE_PATH, {}))
    save_json(STATE_PATH, state)
    payload = {
        "state_path": str(STATE_PATH),
        "events": ordered_events(state),
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


def cmd_next(args: argparse.Namespace) -> int:
    state = sync_events(load_json(STATE_PATH, {}))
    save_json(STATE_PATH, state)
    events = ordered_events(state, args.status)
    payload = {"event": events[0] if events else None}
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


def mark_status(message_id: str, status: str) -> int:
    state = sync_events(load_json(STATE_PATH, {}))
    event = state.get("events", {}).get(message_id)
    if not event:
        raise SystemExit(f"message_id not found: {message_id}")
    event["status"] = status
    save_json(STATE_PATH, state)
    print(json.dumps({"event": event}, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Track webhook completion events for gin")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("sync")

    next_parser = sub.add_parser("next")
    next_parser.add_argument("--status", choices=["new", "announced", "spawned"], required=True)

    announced = sub.add_parser("mark-announced")
    announced.add_argument("--message-id", required=True)

    spawned = sub.add_parser("mark-spawned")
    spawned.add_argument("--message-id", required=True)

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    if args.command == "sync":
        return cmd_sync(args)
    if args.command == "next":
        return cmd_next(args)
    if args.command == "mark-announced":
        return mark_status(args.message_id, "announced")
    if args.command == "mark-spawned":
        return mark_status(args.message_id, "spawned")
    parser.error(f"unknown command: {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
