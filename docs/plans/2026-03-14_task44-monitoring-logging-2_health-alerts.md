# Task 44-2: ヘルスチェック + フィード監視 + 既存ルートへのログ適用

## 背景/目的

44-1で導入したSentry + ログラッパーを活用し、以下を実装する:
1. ヘルスチェックエンドポイント（DB・外部API疎通確認）
2. XMLフィード正常性監視（Vercel Cronで定期チェック）
3. クリティカルパスの既存APIルートへのログラッパー適用

## 非ゴール

- 全APIルートへのログラッパー適用（段階的に移行）
- 外部死活監視サービスとの連携
- アラート通知先の多様化（Slack/Discord等）

## 関連する過去plan

- `2026-03-14_task44-monitoring-logging.md` — 親Plan
- `2026-03-14_task44-monitoring-logging-1_sentry-setup.md` — 依存（Sentry + ログラッパー）

## 前提条件・制約

- 44-1（Sentry SDK + ログラッパー）が完了していること
- Vercel Cron上限対策: Hobbyプランは2 cron上限（現在2本使用中）。独立cronではなく、既存の `antisocial-check-expiry` cron末尾にフィード検証を統合する方針（Pro移行不要）
- `CRON_SECRET` による認証を既存cronと同様に実施
- 内部fetch用ベースURL: `NEXT_PUBLIC_APP_URL`（既存の環境変数）を使用
- `/api/health` は `CRON_SECRET` 認証付き。未認証リクエストには簡易ステータスのみ返却（詳細レスポンスは認証時のみ）

## 設計方針

### ヘルスチェックエンドポイント

```typescript
// GET /api/health
// レスポンス例
{
  "status": "healthy" | "degraded" | "unhealthy",
  "timestamp": "2026-03-14T10:00:00Z",
  "checks": {
    "database": { "status": "ok", "latencyMs": 12 },
    "stripe": { "status": "ok" },
    "feeds": {
      "kyujinbox": { "status": "ok", "jobCount": 15 },
      "stanby": { "status": "ok", "jobCount": 15 }
    }
  }
}
```

- DB: `SELECT 1` で疎通確認（5秒タイムアウト）
- Stripe: `stripe.balance.retrieve()` で疎通確認（5秒タイムアウト）。`STRIPE_SECRET_KEY` 未設定時は `skipped` を返却
- Feeds: 各フィードURLに `NEXT_PUBLIC_APP_URL` ベースで内部リクエスト（5秒タイムアウト）、200 + valid XML を確認
- LINE/Twilio: 認証情報の存在確認のみ（API呼び出しは課金対象のため省略）
- 全外部呼び出しに `AbortController` + 5秒タイムアウトを設定（ハング防止）

### ステータス判定基準

| チェック | ok | NG時のステータス |
|---|---|---|
| database | `SELECT 1` 成功 | **unhealthy**（コアインフラ） |
| stripe | `balance.retrieve()` 成功 or キー未設定(`skipped`) | **degraded**（決済系のみ影響） |
| feeds.kyujinbox | 200 + valid XML | **degraded**（外部連携のみ影響） |
| feeds.stanby | 200 + valid XML | **degraded** |

- 1つでも `unhealthy` → 全体ステータス `unhealthy`
- `unhealthy` なしで1つ以上 `degraded` → 全体ステータス `degraded`
- 全 `ok` or `skipped` → `healthy`

### フィード監視（既存cronに統合）

Vercel Cron上限（Hobbyプラン: 2本）のため、独立cronではなく既存の `antisocial-check-expiry` cron末尾にフィード検証ロジックを統合する。

```typescript
// 既存: POST /api/cron/antisocial-check-expiry
// 末尾に追加: フィード正常性チェック
```

- kyujinbox.xml と stanby.xml を `NEXT_PUBLIC_APP_URL` ベースで内部フェッチ（5秒タイムアウト）
- 検証項目:
  1. HTTP 200 レスポンス
  2. Content-Type が `application/xml` または `text/xml`
  3. XMLパース成功（well-formed）
  4. 求人件数チェック: 0件の場合は `logger.warn()`（staging/初期環境では正常な場合があるためerrorではなくwarning）
- 異常時: `logger.error()` → Sentryアラート発火
- フィード検証の失敗はcron全体を失敗させない（`try-catch` で分離）

### 既存ルートへのログ適用対象（クリティカルパス）

| ルート | 理由 |
|---|---|
| `webhooks/stripe/route.ts` | 決済・本人確認の根幹。障害時の影響大 |
| `cron/receiving-interest-decay/route.ts` | 日次バッチ。失敗に気付きにくい |
| `cron/antisocial-check-expiry/route.ts` | 日次バッチ。通知漏れのリスク |
| `feed/kyujinbox.xml/route.ts` | 外部連携フィード。異常に即時対応必要 |
| `feed/stanby.xml/route.ts` | 同上 |

適用方針: 既存の `console.error` → `logger.error`、`console.warn` → `logger.warn` に置換。
`console.log` は `logger.info` に置換（Sentryには送信しない）。

## 影響範囲

### 新規作成
- `src/app/api/health/route.ts`
- `src/lib/monitoring/feed-health.ts` — フィード検証ロジック（cron統合用）
- `src/__tests__/unit/monitoring/health.test.ts`
- `src/__tests__/unit/monitoring/feed-health.test.ts`

### 変更
- `src/app/api/cron/antisocial-check-expiry/route.ts` — ログラッパー適用 + フィード検証統合
- `src/app/api/webhooks/stripe/route.ts` — ログラッパー適用
- `src/app/api/cron/receiving-interest-decay/route.ts` — ログラッパー適用
- `src/app/feed/kyujinbox.xml/route.ts` — ログラッパー適用
- `src/app/feed/stanby.xml/route.ts` — ログラッパー適用

## 実装ステップ

1. **ヘルスチェックエンドポイント実装** — `src/app/api/health/route.ts`（`CRON_SECRET` 認証、`AbortController` タイムアウト、`STRIPE_SECRET_KEY` 未設定時スキップ対応） ← コミットポイント
2. **フィード検証ロジック実装** — `src/lib/monitoring/feed-health.ts`（独立モジュール。`antisocial-check-expiry` からインポートして使用） ← コミットポイント
3. **既存cronへのフィード検証統合** — `antisocial-check-expiry/route.ts` 末尾にフィード検証を追加 + ログラッパー適用 ← コミットポイント
4. **残りの既存ルートへのログラッパー適用** — Stripe webhook + receiving-interest-decay + 2 feed ← コミットポイント
5. **テスト作成** — `health.test.ts` + `feed-health.test.ts` ← コミットポイント
6. **セルフレビュー + ビルド検証** ← コミットポイント（最終）

## リスクとロールバック

| リスク | 対策 |
|---|---|
| 既存cronへの統合で既存機能に影響 | フィード検証は `try-catch` で分離。検証失敗がcron本来の処理に影響しない |
| ヘルスチェックのStripe API呼び出しコスト | `balance.retrieve()` は無料API。`STRIPE_SECRET_KEY` 未設定時はスキップ |
| 既存ルートのログ置換による副作用 | `console.error` → `logger.error` は互換（内部で `console.error` も呼ぶ）。動作変更なし |
| フィード内部フェッチのタイムアウト | `AbortController` + 5秒で制御。ハングリスクなし |
| `/api/health` の情報露出 | `CRON_SECRET` 認証必須。未認証は `{ status: "ok" }` のみ返却 |
| Preview環境でStripe未設定 | `STRIPE_SECRET_KEY` 未設定時はStripeチェックを `skipped` でスキップ |

## テスト計画

- `health.test.ts`: 各チェック項目の正常・異常ケースをモック検証
- `health.test.ts`: degraded/unhealthy 判定ロジックの検証
- 既存テスト: 全通過確認（ログ置換が動作に影響しないこと）
- ビルド検証: `npm run build` 成功
