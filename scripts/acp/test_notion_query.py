from __future__ import annotations

import argparse
from io import StringIO
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))

from notion_query import cmd_task_list


def make_page(*, page_id: str = "page-123") -> dict:
    return {
        "id": page_id,
        "properties": {
            "タスク名": {
                "type": "title",
                "title": [{"plain_text": "4-1. 一般ユーザーログアウト導線追加"}],
            },
            "ステータス": {"type": "select", "select": {"name": "Plan作成済（codex未レビュー）"}},
            "Phase": {"type": "select", "select": {"name": "Phase 1"}},
            "カテゴリ": {"type": "select", "select": {"name": "認証"}},
            "Planファイル": {
                "type": "rich_text",
                "rich_text": [
                    {
                        "plain_text": "docs/plans/2026-04-01_task4-1_user-logout-entrypoint.md"
                    }
                ],
            },
            "task内容": {"type": "rich_text", "rich_text": []},
            "メモ": {"type": "rich_text", "rich_text": []},
            "親タスク": {
                "type": "rich_text",
                "rich_text": [{"plain_text": "4. LINEログイン実装"}],
            },
            "親プラン": {
                "type": "rich_text",
                "rich_text": [{"plain_text": "docs/plans/2026-03-12_line-login.md"}],
            },
            "担当": {"type": "select", "select": {"name": "ジン"}},
            "優先度": {"type": "select", "select": None},
            "期限": {"type": "date", "date": None},
        },
        "archived": False,
        "url": "https://www.notion.so/page-123",
    }


class CmdTaskListTests(unittest.TestCase):
    def make_args(self, **overrides: object) -> argparse.Namespace:
        payload = {
            "status": None,
            "phase": None,
            "category": None,
            "assignee": None,
            "title_contains": None,
            "show_ids": False,
            "limit": 5,
        }
        payload.update(overrides)
        return argparse.Namespace(**payload)

    def test_task_list_keeps_existing_output_shape_by_default(self) -> None:
        args = self.make_args()

        with patch("notion_query.query_database", return_value=[make_page()]), patch(
            "sys.stdout", new_callable=StringIO
        ) as stdout:
            exit_code = cmd_task_list(args, "token", "db123")

        self.assertEqual(exit_code, 0)
        self.assertEqual(
            stdout.getvalue().strip(),
            "Plan作成済（codex未レビュー） | Phase 1 | 認証 | 4-1. 一般ユーザーログアウト導線追加 | "
            "docs/plans/2026-04-01_task4-1_user-logout-entrypoint.md |  |  | "
            "4. LINEログイン実装 | docs/plans/2026-03-12_line-login.md",
        )

    def test_task_list_can_prefix_page_id(self) -> None:
        args = self.make_args(show_ids=True)

        with patch("notion_query.query_database", return_value=[make_page(page_id="abc-123")]), patch(
            "sys.stdout", new_callable=StringIO
        ) as stdout:
            exit_code = cmd_task_list(args, "token", "db123")

        self.assertEqual(exit_code, 0)
        self.assertEqual(
            stdout.getvalue().strip(),
            "abc-123 | Plan作成済（codex未レビュー） | Phase 1 | 認証 | "
            "4-1. 一般ユーザーログアウト導線追加 | "
            "docs/plans/2026-04-01_task4-1_user-logout-entrypoint.md |  |  | "
            "4. LINEログイン実装 | docs/plans/2026-03-12_line-login.md",
        )


if __name__ == "__main__":
    unittest.main()
