#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from collections import Counter

from env_loader import load_acp_env


NOTION_VERSION = "2022-06-28"
DEFAULT_DATABASE_ID = "320def38696681588761d1d17b2a6a17"


def normalize_summary_text(text: str) -> str:
    return " ".join(text.replace(" | ", " / ").split())


def notion_headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
    }


def request_json(method: str, url: str, token: str, payload: dict | None = None) -> dict:
    body = None
    if payload is not None:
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
        return normalize_summary_text("".join(part.get("plain_text", "") for part in payload or []))
    if ptype == "rich_text":
        return normalize_summary_text("".join(part.get("plain_text", "") for part in payload or []))
    if ptype == "select":
        return normalize_summary_text((payload or {}).get("name", ""))
    if ptype == "date":
        if not payload:
            return ""
        start = payload.get("start", "")
        end = payload.get("end")
        return normalize_summary_text(f"{start}..{end}" if end else start)
    return ""


def page_summary(page: dict) -> dict[str, str | bool]:
    props = page.get("properties", {})
    return {
        "id": page.get("id", ""),
        "title": property_text(props.get("タスク名")),
        "status": property_text(props.get("ステータス")),
        "assignee": property_text(props.get("担当")),
        "priority": property_text(props.get("優先度")),
        "phase": property_text(props.get("Phase")),
        "category": property_text(props.get("カテゴリ")),
        "plan_path": property_text(props.get("Planファイル")),
        "task_content": property_text(props.get("task内容")),
        "memo": property_text(props.get("メモ")),
        "parent_task": property_text(props.get("親タスク")),
        "parent_plan": property_text(props.get("親プラン")),
        "due": property_text(props.get("期限")),
        "archived": bool(page.get("archived", False)),
        "url": page.get("url", ""),
    }


def build_filter(args: argparse.Namespace) -> dict | None:
    filters: list[dict] = []
    if getattr(args, "status", None):
        filters.append({"property": "ステータス", "select": {"equals": args.status}})
    if getattr(args, "phase", None):
        filters.append({"property": "Phase", "select": {"equals": args.phase}})
    if getattr(args, "category", None):
        filters.append({"property": "カテゴリ", "select": {"equals": args.category}})
    if getattr(args, "assignee", None):
        filters.append({"property": "担当", "select": {"equals": args.assignee}})
    if getattr(args, "title_contains", None):
        filters.append({"property": "タスク名", "title": {"contains": args.title_contains}})

    if not filters:
        return None
    if len(filters) == 1:
        return filters[0]
    return {"and": filters}


def query_database(
    token: str,
    database_id: str,
    *,
    filter_obj: dict | None,
    page_size: int,
) -> list[dict]:
    rows: list[dict] = []
    next_cursor: str | None = None
    remaining = page_size if page_size > 0 else None

    while True:
        payload: dict[str, object] = {}
        if remaining is not None:
            payload["page_size"] = min(remaining, 100)
        elif page_size > 0:
            payload["page_size"] = min(page_size, 100)
        else:
            payload["page_size"] = 100
        if filter_obj:
            payload["filter"] = filter_obj
        if next_cursor:
            payload["start_cursor"] = next_cursor

        response = request_json(
            "POST",
            f"https://api.notion.com/v1/databases/{database_id}/query",
            token,
            payload,
        )
        batch = response.get("results", [])
        rows.extend(batch)

        if remaining is not None:
            remaining -= len(batch)
            if remaining <= 0:
                return rows[:page_size]

        if not response.get("has_more"):
            return rows

        next_cursor = response.get("next_cursor")
        if not next_cursor:
            return rows


def cmd_page_summary(args: argparse.Namespace, token: str) -> int:
    page = request_json("GET", f"https://api.notion.com/v1/pages/{args.page_id}", token)
    print(json.dumps(page_summary(page), ensure_ascii=False, indent=2))
    return 0


def cmd_task_list(args: argparse.Namespace, token: str, database_id: str) -> int:
    rows = query_database(
        token,
        database_id,
        filter_obj=build_filter(args),
        page_size=args.limit,
    )
    for page in rows:
        item = page_summary(page)
        columns = []
        if args.show_ids:
            columns.append(item["id"])
        columns.extend(
            [
                item["status"],
                item["phase"],
                item["category"],
                item["title"],
                item["plan_path"],
                item["task_content"],
                item["memo"],
                item["parent_task"],
                item["parent_plan"],
            ]
        )
        print(
            " | ".join(columns)
        )
    return 0


def cmd_task_counts(args: argparse.Namespace, token: str, database_id: str) -> int:
    rows = query_database(
        token,
        database_id,
        filter_obj=build_filter(args),
        page_size=args.limit,
    )
    status_counts = Counter()
    phase_counts = Counter()
    for page in rows:
        item = page_summary(page)
        status_counts[item["status"] or "(empty)"] += 1
        phase_counts[item["phase"] or "(empty)"] += 1

    result = {
        "count": len(rows),
        "status_counts": dict(sorted(status_counts.items())),
        "phase_counts": dict(sorted(phase_counts.items())),
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser()
    subparsers = parser.add_subparsers(dest="command", required=True)

    page_summary = subparsers.add_parser("page-summary")
    page_summary.add_argument("--page-id", required=True)

    task_list = subparsers.add_parser("task-list")
    task_list.add_argument("--status")
    task_list.add_argument("--phase")
    task_list.add_argument("--category")
    task_list.add_argument("--assignee")
    task_list.add_argument("--title-contains")
    task_list.add_argument("--show-ids", action="store_true")
    task_list.add_argument("--limit", type=int, default=0)

    task_counts = subparsers.add_parser("task-counts")
    task_counts.add_argument("--status")
    task_counts.add_argument("--phase")
    task_counts.add_argument("--category")
    task_counts.add_argument("--assignee")
    task_counts.add_argument("--title-contains")
    task_counts.add_argument("--limit", type=int, default=0)

    return parser


def main() -> int:
    load_acp_env()
    parser = build_parser()
    args = parser.parse_args()

    token = os.environ.get("NOTION_TOKEN") or os.environ.get("NOTION_INTERNAL_TOKEN")
    database_id = os.environ.get("NOTION_TASK_DB_ID", DEFAULT_DATABASE_ID)

    if not token:
        parser.error("NOTION_TOKEN or NOTION_INTERNAL_TOKEN is required")

    if args.command == "page-summary":
        return cmd_page_summary(args, token)
    if args.command == "task-list":
        return cmd_task_list(args, token, database_id)
    if args.command == "task-counts":
        return cmd_task_counts(args, token, database_id)

    parser.error(f"unsupported command: {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
