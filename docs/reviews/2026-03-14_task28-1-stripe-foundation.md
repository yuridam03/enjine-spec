# Code Review: Task 28-1 Stripe Identity 基盤 + セッション作成 API

**日付:** 2026-03-14
**レビュアー:** codex-delegate (code-reviewer)

## 重大な問題（修正済み）

1. **pending 時に Stripe 側が verified でも DB が pending のまま固定される**
   - `create-session/route.ts:57` — Webhook 未達で Stripe が verified でも回復導線がなかった
   - 修正: `verified` 検出時に DB を `verified` に更新し 409(完了) を返すように追加

2. **session.url が null 時に DB が pending のまま残る**
   - `create-session/route.ts:131` — DB 更新後に URL null で 502 を返すが、DB ロールバックなし
   - 修正: URL null 時に `identity_verification_status` を `failed`、`stripe_identity_session_id` を null に戻す

3. **`expired` ステータスの扱い** — Stripe SDK v20 の型定義に `expired` が存在しないため TypeScript コンパイルエラー。false positive（Plan の記載と SDK の型が乖離）。コメントを修正。

## 改善推奨

- なし

## 軽微

- コメント内の「expired」表記を「canceled」に統一（修正済み）

## 総評

回復導線の不備を2件修正。Webhook 未達時の永久ブロックリスクが解消され、運用耐性が向上。
