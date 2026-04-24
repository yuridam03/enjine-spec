#!/usr/bin/env python3
"""Back up and remove stale OpenClaw Codex ACP sessions."""

from __future__ import annotations

import argparse
import json
import shutil
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any


SESSIONS_DIR = Path.home() / ".openclaw" / "agents" / "codex" / "sessions"
SESSIONS_PATH = SESSIONS_DIR / "sessions.json"
KEY_PREFIX = "agent:codex:acp:"


@dataclass
class Match:
    key: str
    session_file: Path | None
    stream_file: Path | None


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Back up and remove stale OpenClaw Codex ACP sessions."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Show matching sessions without modifying files.",
    )
    return parser.parse_args()


def load_sessions(path: Path) -> tuple[dict[str, Any], dict[str, Any], bool]:
    if not path.exists():
        raise FileNotFoundError(f"sessions file not found: {path}")

    raw = json.loads(path.read_text())
    if isinstance(raw, dict) and isinstance(raw.get("sessions"), dict):
        return raw, raw["sessions"], True
    if isinstance(raw, dict):
        return raw, raw, False
    raise ValueError(f"unexpected sessions.json structure: {path}")


def session_file_from_value(value: dict[str, Any]) -> Path | None:
    raw = value.get("sessionFile")
    if not raw:
        return None
    path = Path(raw)
    return path if path.is_absolute() else SESSIONS_DIR / path


def stream_file_from_session_file(session_file: Path | None) -> Path | None:
    if session_file is None or session_file.suffix != ".jsonl":
        return None
    return session_file.with_name(f"{session_file.stem}.acp-stream.jsonl")


def collect_matches(sessions: dict[str, Any]) -> list[Match]:
    matches: list[Match] = []
    for key, value in sessions.items():
        if not key.startswith(KEY_PREFIX) or not isinstance(value, dict):
            continue
        session_file = session_file_from_value(value)
        matches.append(
            Match(
                key=key,
                session_file=session_file,
                stream_file=stream_file_from_session_file(session_file),
            )
        )
    return matches


def backup_and_reset(
    sessions_path: Path,
    root_obj: dict[str, Any],
    sessions: dict[str, Any],
    nested: bool,
    matches: list[Match],
) -> Path:
    stamp = datetime.now().astimezone().isoformat(timespec="seconds").replace(":", "-")
    backup_dir = SESSIONS_DIR / f"reset-backups-{stamp}"
    backup_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(sessions_path, backup_dir / "sessions.json.before")

    for match in matches:
        if match.key not in sessions:
            continue
        for path in (match.session_file, match.stream_file):
            if path is None or not path.exists():
                continue
            shutil.copy2(path, backup_dir / path.name)
            path.rename(path.with_name(f"{path.name}.reset.{stamp}"))
        del sessions[match.key]

    output_obj = root_obj if nested else sessions
    sessions_path.write_text(json.dumps(output_obj, ensure_ascii=False, indent=2) + "\n")
    return backup_dir


def main() -> int:
    args = parse_args()
    root_obj, sessions, nested = load_sessions(SESSIONS_PATH)
    matches = collect_matches(sessions)

    if not matches:
        print("matched=0")
        return 0

    for match in matches:
        print(f"match {match.key}")
        print(f"  session_file={match.session_file or '-'}")
        print(f"  stream_file={match.stream_file or '-'}")

    if args.dry_run:
        print(f"matched={len(matches)} dry_run=true")
        return 0

    backup_dir = backup_and_reset(SESSIONS_PATH, root_obj, sessions, nested, matches)
    print(f"matched={len(matches)} dry_run=false")
    print(f"backup_dir={backup_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
