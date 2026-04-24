#!/usr/bin/env python3

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from env_loader import load_acp_env
from notion_query import (
    DEFAULT_DATABASE_ID,
    build_filter,
    page_summary,
    query_database,
)


AUDIT_STATUSES = (
    "Plan作成済（codex未レビュー）",
    "Plan作成済（codexレビュー済）",
    "実装済",
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Audit Notion plan paths against the local repository."
    )
    parser.add_argument("--status")
    parser.add_argument("--phase")
    parser.add_argument("--category")
    parser.add_argument("--assignee")
    parser.add_argument("--title-contains")
    parser.add_argument("--limit", type=int, default=0)
    return parser.parse_args()


def repo_root() -> Path:
    result = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"],
        check=True,
        capture_output=True,
        text=True,
    )
    return Path(result.stdout.strip())


def is_git_tracked(path: str) -> bool:
    result = subprocess.run(
        ["git", "ls-files", "--error-unmatch", path],
        capture_output=True,
        text=True,
    )
    return result.returncode == 0


def audit_path(root: Path, path: str) -> list[str]:
    issues: list[str] = []
    resolved = root / path
    if not resolved.exists():
        issues.append("missing")
        return issues
    if not resolved.is_file():
        issues.append("not_file")
        return issues
    if not is_git_tracked(path):
        issues.append("untracked")
    return issues


def main() -> int:
    load_acp_env()
    args = parse_args()
    token = os.environ.get("NOTION_TOKEN") or os.environ.get("NOTION_INTERNAL_TOKEN")
    database_id = os.environ.get("NOTION_TASK_DB_ID", DEFAULT_DATABASE_ID)
    if not token:
        print("NOTION_TOKEN or NOTION_INTERNAL_TOKEN is required", file=sys.stderr)
        return 2

    rows = query_database(
        token,
        database_id,
        filter_obj=build_filter(args),
        page_size=args.limit,
    )
    root = repo_root()

    checked = 0
    failures: list[str] = []
    for page in rows:
        item = page_summary(page)
        status = item["status"]
        plan_path = item["plan_path"]
        if status not in AUDIT_STATUSES:
            continue
        if not plan_path:
            failures.append(f"MISSING_PLAN_PATH | {status} | {item['title']} | {item['id']}")
            continue

        checked += 1
        issues = audit_path(root, plan_path)
        if issues:
            failures.append(
                f"{','.join(issues).upper()} | {status} | {item['title']} | {plan_path} | {item['id']}"
            )

    if failures:
        for line in failures:
            print(line)
        print(f"summary checked={checked} failures={len(failures)}")
        return 1

    print(f"summary checked={checked} failures=0")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
