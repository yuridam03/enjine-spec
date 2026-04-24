#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

from env_loader import load_acp_env


NOTION_VERSION = "2022-06-28"
DEFAULT_DATABASE_ID = "320def38696681588761d1d17b2a6a17"
NUMBERED_TITLE_RE = re.compile(r"^(?P<number>\d+(?:-\d+)*)\.\s+.+$")
PLAN_REQUIRED_STATUSES = {
    "Plan作成済（codex未レビュー）",
    "Plan作成済（codexレビュー済）",
    "実装済",
}


def notion_headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
    }


def request_json(method: str, url: str, token: str, payload: dict) -> dict:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(url, data=body, method=method, headers=notion_headers(token))
    try:
        with urllib.request.urlopen(request) as response:
            data = response.read().decode("utf-8")
            return json.loads(data) if data else {}
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        print(error_body or str(exc), file=sys.stderr)
        raise SystemExit(exc.code) from exc


def property_text(value: dict | None) -> str:
    if not value:
        return ""
    ptype = value.get("type")
    payload = value.get(ptype) if ptype else None
    if ptype == "title":
        return "".join(part.get("plain_text", "") for part in payload or [])
    if ptype == "rich_text":
        return "".join(part.get("plain_text", "") for part in payload or [])
    return ""


def parse_task_number(value: str) -> list[int]:
    match = NUMBERED_TITLE_RE.match(value.strip())
    if not match:
        raise SystemExit(f"task title must start with a numbered prefix: {value}")
    return [int(part) for part in match.group("number").split("-")]


def next_subtask_number(parent_numbers: list[int], siblings: list[dict]) -> int:
    sibling_numbers: list[int] = []
    for page in siblings:
        task_title = property_text(page.get("properties", {}).get("タスク名"))
        if not task_title:
            continue
        numbers = parse_task_number(task_title)
        if len(numbers) != len(parent_numbers) + 1:
            raise SystemExit(f"existing sibling has invalid numbering: {task_title}")
        if numbers[:-1] != parent_numbers:
            raise SystemExit(f"existing sibling has mismatched parent prefix: {task_title}")
        if numbers[-1] in sibling_numbers:
            raise SystemExit(f"existing sibling has duplicate numbering: {task_title}")
        sibling_numbers.append(numbers[-1])

    return max(sibling_numbers, default=0) + 1


def query_siblings(token: str, database_id: str, parent_task: str) -> list[dict]:
    results: list[dict] = []
    next_cursor: str | None = None

    while True:
        payload: dict[str, object] = {
            "page_size": 100,
            "filter": {"property": "親タスク", "rich_text": {"equals": parent_task}},
        }
        if next_cursor:
            payload["start_cursor"] = next_cursor

        response = request_json(
            "POST",
            f"https://api.notion.com/v1/databases/{database_id}/query",
            token,
            payload,
        )
        results.extend(response.get("results", []))
        if not response.get("has_more"):
            return results
        next_cursor = response.get("next_cursor")


def rich_text(value: str) -> dict:
    return {"rich_text": [{"text": {"content": value}}]}


def title(value: str) -> dict:
    return {"title": [{"text": {"content": value}}]}


def select(value: str) -> dict:
    return {"select": {"name": value}}


def repo_root() -> Path:
    result = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"],
        check=True,
        capture_output=True,
        text=True,
    )
    return Path(result.stdout.strip())


def ensure_git_tracked(path: str) -> None:
    result = subprocess.run(
        ["git", "ls-files", "--error-unmatch", path],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise SystemExit(f"plan file is not tracked by git: {path}")


def ensure_plan_file_ready(path: str, *, label: str = "plan file") -> None:
    root = repo_root()
    resolved = root / path
    if not resolved.exists():
        raise SystemExit(f"{label} does not exist: {path}")
    if not resolved.is_file():
        raise SystemExit(f"{label} is not a file: {path}")
    ensure_git_tracked(path)


def ensure_plan_transition_allowed(status: str, plan_path: str | None) -> None:
    if status not in PLAN_REQUIRED_STATUSES:
        return
    if not plan_path:
        raise SystemExit(f"--plan-path is required when status is {status}")
    ensure_plan_file_ready(plan_path)


def cmd_update(args: argparse.Namespace, token: str) -> int:
    ensure_plan_transition_allowed(args.status, args.plan_path)
    properties = {"ステータス": select(args.status)}
    if args.plan_path:
        properties["Planファイル"] = rich_text(args.plan_path)

    request_json(
        "PATCH",
        f"https://api.notion.com/v1/pages/{args.page_id}",
        token,
        {"properties": properties},
    )
    return 0


def cmd_archive(args: argparse.Namespace, token: str) -> int:
    request_json(
        "PATCH",
        f"https://api.notion.com/v1/pages/{args.page_id}",
        token,
        {"archived": True},
    )
    return 0


def cmd_create_task(args: argparse.Namespace, token: str, database_id: str) -> int:
    ensure_plan_transition_allowed(args.status, None)
    properties = {
        "タスク名": title(args.title),
        "task内容": rich_text(args.task_content),
        "ステータス": select(args.status),
        "優先度": select(args.priority),
    }
    if args.phase:
        properties["Phase"] = select(args.phase)
    if args.category:
        properties["カテゴリ"] = select(args.category)
    if args.memo:
        properties["メモ"] = rich_text(args.memo)
    if args.assignee:
        properties["担当"] = select(args.assignee)

    request_json(
        "POST",
        "https://api.notion.com/v1/pages",
        token,
        {"parent": {"database_id": database_id}, "properties": properties},
    )
    return 0


def cmd_create_subtask(args: argparse.Namespace, token: str, database_id: str) -> int:
    ensure_plan_file_ready(args.parent_plan, label="parent plan")
    ensure_plan_file_ready(args.plan_path)
    parent_numbers = parse_task_number(args.parent_task)
    title_numbers = parse_task_number(args.title)

    if len(title_numbers) != len(parent_numbers) + 1:
        raise SystemExit(
            f"subtask title must be exactly one level deeper than parent: {args.title}"
        )
    if title_numbers[:-1] != parent_numbers:
        raise SystemExit(f"subtask title must share the parent prefix: {args.title}")
    if len(title_numbers) > 2:
        raise SystemExit(f"nested subtask numbering is not allowed: {args.title}")

    siblings = query_siblings(token, database_id, args.parent_task)
    expected_suffix = next_subtask_number(parent_numbers, siblings)
    if title_numbers[-1] != expected_suffix:
        raise SystemExit(
            f"subtask number must be the next sibling number ({expected_suffix}): {args.title}"
        )

    properties = {
        "タスク名": title(args.title),
        "Phase": select(args.phase),
        "カテゴリ": select(args.category),
        "ステータス": select(args.status),
        "親タスク": rich_text(args.parent_task),
        "親プラン": rich_text(args.parent_plan),
        "Planファイル": rich_text(args.plan_path),
    }
    if args.assignee:
        properties["担当"] = select(args.assignee)

    request_json(
        "POST",
        "https://api.notion.com/v1/pages",
        token,
        {"parent": {"database_id": database_id}, "properties": properties},
    )
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser()
    subparsers = parser.add_subparsers(dest="command", required=True)

    update = subparsers.add_parser("update")
    update.add_argument("--page-id", required=True)
    update.add_argument("--status", required=True)
    update.add_argument("--plan-path")

    archive = subparsers.add_parser("archive")
    archive.add_argument("--page-id", required=True)

    create_task = subparsers.add_parser("create-task")
    create_task.add_argument("--title", required=True)
    create_task.add_argument("--task-content", required=True)
    create_task.add_argument("--status", default="Plan未作成")
    create_task.add_argument("--priority", default="中")
    create_task.add_argument("--phase")
    create_task.add_argument("--category")
    create_task.add_argument("--memo")
    create_task.add_argument("--assignee")

    create_subtask = subparsers.add_parser("create-subtask")
    create_subtask.add_argument("--title", required=True)
    create_subtask.add_argument("--phase", required=True)
    create_subtask.add_argument("--category", required=True)
    create_subtask.add_argument("--status", default="Plan作成済（codexレビュー済）")
    create_subtask.add_argument("--parent-task", required=True)
    create_subtask.add_argument("--parent-plan", required=True)
    create_subtask.add_argument("--plan-path", required=True)
    create_subtask.add_argument("--assignee", default="ジン")

    return parser


def main() -> int:
    load_acp_env()
    parser = build_parser()
    args = parser.parse_args()

    token = os.environ.get("NOTION_TOKEN") or os.environ.get("NOTION_INTERNAL_TOKEN")
    database_id = os.environ.get("NOTION_TASK_DB_ID", DEFAULT_DATABASE_ID)

    if not token:
        parser.error("NOTION_TOKEN or NOTION_INTERNAL_TOKEN is required")

    if args.command == "update":
        return cmd_update(args, token)
    if args.command == "archive":
        return cmd_archive(args, token)
    if args.command == "create-task":
        return cmd_create_task(args, token, database_id)
    if args.command == "create-subtask":
        return cmd_create_subtask(args, token, database_id)

    parser.error(f"unsupported command: {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
