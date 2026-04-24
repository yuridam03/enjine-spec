---
name: codex-review
description: codex-delegate を使ったコードレビューまたは Plan レビューを実行する
disable-model-invocation: false
---

# /codex-review スキル

codex-delegate でレビューを実行する。

## 引数

- 第1引数: ロール（`plan-reviewer` / `code-reviewer` / `security`）

## 実行コマンド

```bash
timeout 360s codex-delegate --role <ロール> --full-auto </dev/null
```

**必ず `timeout 360s` と `</dev/null` を付けること。** 非インタラクティブ環境でハングする問題の対策。

## ロール使い分け

| フェーズ | ロール |
|----------|--------|
| Plan 作成後 | `plan-reviewer` |
| 実装完了後 | `code-reviewer` |
| セキュリティ懸念時 | `security` |

## レビュー結果の保存

コードレビューの場合、結果を以下の形式で `docs/reviews/YYYY-MM-DD_<slug>.md` に保存しろ:

- **重大な問題**: 即修正が必要なもの（バグ、セキュリティ、データ破壊等）
- **改善推奨**: 品質向上のための提案
- **軽微**: スタイル・命名等
- **総評**: 全体的な品質評価（1行）

`docs/reviews/` がなければ作れ。

Plan レビューの場合は、指摘に沿って Plan ファイルを修正・再保存しろ。
