from __future__ import annotations

import argparse
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))

from notion_update import cmd_create_subtask, cmd_create_task, next_subtask_number, parse_task_number


def title_property(value: str) -> dict:
    return {"type": "title", "title": [{"plain_text": value}]}


class ParseTaskNumberTests(unittest.TestCase):
    def test_parses_parent_and_subtask_numbers(self) -> None:
        self.assertEqual(parse_task_number("55. Parent"), [55])
        self.assertEqual(parse_task_number("55-2. Child"), [55, 2])

    def test_rejects_titles_without_numeric_prefix(self) -> None:
        with self.assertRaises(SystemExit):
            parse_task_number("Parent only")


class NextSubtaskNumberTests(unittest.TestCase):
    def test_returns_next_sequence_number(self) -> None:
        siblings = [
            {"properties": {"タスク名": title_property("55-1. One")}},
            {"properties": {"タスク名": title_property("55-2. Two")}},
        ]
        self.assertEqual(next_subtask_number([55], siblings), 3)

    def test_ignores_empty_titles(self) -> None:
        siblings = [{"properties": {"タスク名": title_property("")}}]
        self.assertEqual(next_subtask_number([55], siblings), 1)

    def test_rejects_duplicate_or_out_of_scope_numbering_shape(self) -> None:
        siblings = [{"properties": {"タスク名": title_property("56-1. Wrong Parent")}}]
        with self.assertRaises(SystemExit):
            next_subtask_number([55], siblings)

    def test_rejects_nested_sibling_numbers(self) -> None:
        siblings = [{"properties": {"タスク名": title_property("55-1-1. Nested")}}]
        with self.assertRaises(SystemExit):
            next_subtask_number([55], siblings)

    def test_rejects_duplicate_sibling_numbers(self) -> None:
        siblings = [
            {"properties": {"タスク名": title_property("55-1. One")}},
            {"properties": {"タスク名": title_property("55-1. Duplicate")}},
        ]
        with self.assertRaises(SystemExit):
            next_subtask_number([55], siblings)


class CreateSubtaskTests(unittest.TestCase):
    def make_args(self, **overrides: str) -> argparse.Namespace:
        payload = {
            "title": "55-1. Child",
            "phase": "Phase 2",
            "category": "認証",
            "status": "Plan作成済（codexレビュー済）",
            "parent_task": "55. Parent",
            "parent_plan": "docs/plans/2026-03-19_parent.md",
            "plan_path": "docs/plans/2026-03-19_child.md",
            "assignee": "ジン",
        }
        payload.update(overrides)
        return argparse.Namespace(**payload)

    def test_create_subtask_posts_expected_payload(self) -> None:
        args = self.make_args()

        with patch("notion_update.ensure_plan_file_ready"), patch(
            "notion_update.query_siblings", return_value=[]
        ), patch("notion_update.request_json", return_value={}
        ) as request_json:
            exit_code = cmd_create_subtask(args, "token", "db123")

        self.assertEqual(exit_code, 0)
        request_json.assert_called_once_with(
            "POST",
            "https://api.notion.com/v1/pages",
            "token",
            {
                "parent": {"database_id": "db123"},
                "properties": {
                    "タスク名": {"title": [{"text": {"content": "55-1. Child"}}]},
                    "Phase": {"select": {"name": "Phase 2"}},
                    "カテゴリ": {"select": {"name": "認証"}},
                    "ステータス": {"select": {"name": "Plan作成済（codexレビュー済）"}},
                    "親タスク": {"rich_text": [{"text": {"content": "55. Parent"}}]},
                    "親プラン": {
                        "rich_text": [
                            {"text": {"content": "docs/plans/2026-03-19_parent.md"}}
                        ]
                    },
                    "Planファイル": {
                        "rich_text": [
                            {"text": {"content": "docs/plans/2026-03-19_child.md"}}
                        ]
                    },
                    "担当": {"select": {"name": "ジン"}},
                },
            },
        )

    def test_create_subtask_rejects_non_sequential_numbers(self) -> None:
        args = self.make_args(title="55-3. Skipped")
        siblings = [{"properties": {"タスク名": title_property("55-1. Existing")}}]

        with patch("notion_update.ensure_plan_file_ready"), patch(
            "notion_update.query_siblings", return_value=siblings
        ), self.assertRaises(SystemExit):
            cmd_create_subtask(args, "token", "db123")

    def test_create_subtask_rejects_nested_numbering(self) -> None:
        args = self.make_args(
            title="55-1-1. Nested Child",
            parent_task="55-1. Child Parent",
        )

        with patch("notion_update.ensure_plan_file_ready"), self.assertRaises(SystemExit):
            cmd_create_subtask(args, "token", "db123")

    def test_create_subtask_rejects_wrong_parent_prefix(self) -> None:
        args = self.make_args(title="56-1. Wrong Prefix")

        with patch("notion_update.ensure_plan_file_ready"), self.assertRaises(SystemExit):
            cmd_create_subtask(args, "token", "db123")


class CreateTaskTests(unittest.TestCase):
    def make_args(self, **overrides: str) -> argparse.Namespace:
        payload = {
            "title": "取引先要望: 企業詳細の表示文言調整",
            "task_content": "EnjoyWorks から企業詳細の文言調整要望を受領",
            "status": "Plan未作成",
            "priority": "中",
            "phase": None,
            "category": None,
            "memo": None,
            "assignee": None,
        }
        payload.update(overrides)
        return argparse.Namespace(**payload)

    def test_create_task_posts_required_properties_with_defaults(self) -> None:
        args = self.make_args()

        with patch("notion_update.request_json", return_value={}) as request_json:
            exit_code = cmd_create_task(args, "token", "db123")

        self.assertEqual(exit_code, 0)
        request_json.assert_called_once_with(
            "POST",
            "https://api.notion.com/v1/pages",
            "token",
            {
                "parent": {"database_id": "db123"},
                "properties": {
                    "タスク名": {
                        "title": [
                            {"text": {"content": "取引先要望: 企業詳細の表示文言調整"}}
                        ]
                    },
                    "task内容": {
                        "rich_text": [
                            {"text": {"content": "EnjoyWorks から企業詳細の文言調整要望を受領"}}
                        ]
                    },
                    "ステータス": {"select": {"name": "Plan未作成"}},
                    "優先度": {"select": {"name": "中"}},
                },
            },
        )

    def test_create_task_posts_optional_properties_when_provided(self) -> None:
        args = self.make_args(
            phase="Phase 1",
            category="企業管理",
            memo="client_channel=123 requester=林様",
            assignee="ジン",
        )

        with patch("notion_update.request_json", return_value={}) as request_json:
            cmd_create_task(args, "token", "db123")

        self.assertEqual(
            request_json.call_args.args[3]["properties"],
            {
                "タスク名": {
                    "title": [{"text": {"content": "取引先要望: 企業詳細の表示文言調整"}}]
                },
                "task内容": {
                    "rich_text": [
                        {"text": {"content": "EnjoyWorks から企業詳細の文言調整要望を受領"}}
                    ]
                },
                "ステータス": {"select": {"name": "Plan未作成"}},
                "優先度": {"select": {"name": "中"}},
                "Phase": {"select": {"name": "Phase 1"}},
                "カテゴリ": {"select": {"name": "企業管理"}},
                "メモ": {
                    "rich_text": [{"text": {"content": "client_channel=123 requester=林様"}}]
                },
                "担当": {"select": {"name": "ジン"}},
            },
        )

    def test_create_task_rejects_plan_required_status_without_plan_path(self) -> None:
        args = self.make_args(status="Plan作成済（codexレビュー済）")

        with patch("notion_update.request_json") as request_json, self.assertRaises(SystemExit):
            cmd_create_task(args, "token", "db123")

        request_json.assert_not_called()


if __name__ == "__main__":
    unittest.main()
