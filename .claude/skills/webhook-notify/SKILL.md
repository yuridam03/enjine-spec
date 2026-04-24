---
name: webhook-notify
description: Discord webhook で完了通知を送信する。成功時・失敗時のフォーマットと耐圧縮ルールを含む
disable-model-invocation: false
---

# /webhook-notify スキル

Discord webhook で完了通知を送信する。

## 引数

- 第1引数: 通知メッセージ（完了内容を簡潔に）
- 第2引数（任意）: 添付パス（Plan ファイルやレビュー結果のパス）

## 成功時

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"<@1481222096410513408> ジンの兄貴、<通知メッセージ>。確認お願いしやす。\n\n<添付パスがあれば記載>"}'
```

## 失敗時

```bash
curl -s -X POST 'https://discord.com/api/webhooks/1481419443044094105/1v3uvJHHT75dbbfpNxHiKZ_j8leZ5IKXmk252bOnNKspX0bZkstcQKLaCvGLE9dy8Y-p' \
  -H 'Content-Type: application/json' \
  -d '{"content":"<@1481222096410513408> すまねぇ、ジンの兄貴…失敗しちまった。理由: <失敗理由を簡潔に>"}'
```

## 耐圧縮ルール

**【重要】** 長時間タスクではコンテキスト圧縮（Compacting）が発生し、上記 webhook URL が消える場合がある。

webhook 送信時に URL が不明・失敗した場合は、**TOOLS.md の Webhook 節を読んで URL を取得** してから再送しろ。

「token expired」「invalid」で諦めるな。
