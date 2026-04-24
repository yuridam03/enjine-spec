#!/usr/bin/env python3

from __future__ import annotations

import json
import os
from pathlib import Path

DEFAULT_ACP_ENV_KEYS = (
    "NOTION_TOKEN",
    "NOTION_INTERNAL_TOKEN",
    "DISCORD_ACP_WEBHOOK_URL",
)


def repo_root() -> Path:
    return Path(__file__).resolve().parents[2]


def _parse_env_line(raw_line: str) -> tuple[str, str] | None:
    line = raw_line.strip()
    if not line or line.startswith("#"):
        return None
    if line.startswith("export "):
        line = line[len("export ") :].strip()
    if "=" not in line:
        return None

    key, value = line.split("=", 1)
    key = key.strip()
    value = value.strip()
    if not key:
        return None

    if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
        quote = value[0]
        value = value[1:-1]
        if quote == '"':
            value = bytes(value, "utf-8").decode("unicode_escape")

    return key, value


def read_dotenv_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists() or not path.is_file():
        return values

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        parsed = _parse_env_line(raw_line)
        if not parsed:
            continue
        key, value = parsed
        values[key] = value
    return values


def read_openclaw_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists() or not path.is_file():
        return values

    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return values

    env_vars = payload.get("env", {}).get("vars", {})
    if not isinstance(env_vars, dict):
        return values

    for key, value in env_vars.items():
        if not isinstance(key, str) or not isinstance(value, str):
            continue
        values[key] = value
    return values


def _non_empty(value: str | None) -> bool:
    return value is not None and value != ""


def resolve_acp_env(
    *,
    keys: tuple[str, ...] | list[str] | None = None,
    project_root: Path | None = None,
) -> dict[str, dict[str, str]]:
    target_root = project_root or repo_root()
    env_path = target_root / ".env.local"
    openclaw_path = Path.home() / ".openclaw" / "openclaw.json"
    dotenv_values = read_dotenv_file(env_path)
    openclaw_values = read_openclaw_env(openclaw_path)

    key_filter = set(keys) if keys else None
    resolved: dict[str, dict[str, str]] = {}

    for key, value in openclaw_values.items():
        if key_filter and key not in key_filter:
            continue
        if _non_empty(value):
            resolved[key] = {"value": value, "source": str(openclaw_path)}

    for key, value in dotenv_values.items():
        if key_filter and key not in key_filter:
            continue
        if _non_empty(value):
            resolved[key] = {"value": value, "source": str(env_path)}

    process_keys = key_filter if key_filter else tuple(os.environ.keys())
    for key in process_keys:
        value = os.environ.get(key)
        if _non_empty(value):
            resolved[key] = {"value": value, "source": "process env"}

    return resolved


def load_acp_env(
    *,
    keys: tuple[str, ...] | list[str] | None = None,
    project_root: Path | None = None,
) -> dict[str, dict[str, str]]:
    resolved = resolve_acp_env(keys=keys, project_root=project_root)
    for key, info in resolved.items():
        if key not in os.environ or os.environ[key] == "":
            os.environ[key] = info["value"]
    return resolved
