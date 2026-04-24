---
name: notion-update
description: Notion タスク管理 DB のステータスや Plan ファイル列を更新する
disable-model-invocation: false
---

# /notion-update スキル

Notion タスク管理 DB を更新する。

## 引数

- 第1引数: Notion page_id（タスクの UUID）
- 第2引数: ステータス名（例: `Plan作成済（codexレビュー済）`, `実装済`）
- 第3引数（任意）: Plan ファイルパス（例: `docs/plans/2026-03-13_task20.md`）

## ステータスのみ更新

```bash
curl -s -X PATCH "https://api.notion.com/v1/pages/<page_id>" \
  -H "Authorization: Bearer ${NOTION_TOKEN}" \
  -H 'Notion-Version: 2022-06-28' \
  -H 'Content-Type: application/json' \
  -d '{"properties": {"ステータス": {"select": {"name": "<ステータス名>"}}}}'
```

## ステータス + Plan ファイル更新

```bash
curl -s -X PATCH "https://api.notion.com/v1/pages/<page_id>" \
  -H "Authorization: Bearer ${NOTION_TOKEN}" \
  -H 'Notion-Version: 2022-06-28' \
  -H 'Content-Type: application/json' \
  -d '{"properties": {"Planファイル": {"rich_text": [{"text": {"content": "<Planファイルパス>"}}]}, "ステータス": {"select": {"name": "<ステータス名>"}}}}'
```

## 注意

- 実際に保存したファイルパスを正確に記入しろ
- HEARTBEAT からは更新するな（読み取り専用）
