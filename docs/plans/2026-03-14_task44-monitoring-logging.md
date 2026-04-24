# Task 44: 監視・ログ設定

## 背景/目的

本番運用に向け、エラー検知・外部API障害アラート・XMLフィード正常性監視を導入する。
現状は全エラーが `console.error` のみでVercel標準ログに流れており、
構造化ログ・集約・アラートの仕組みが一切ない。

design.md の Error Handling に「外部API障害時のステータスをpendingに保持し**運営に通知**」と定義されているが、
この「運営通知」部分が未実装。監視基盤がその前提となる。

## 非ゴール

- APM（Application Performance Monitoring）のフル導入（レイテンシ計測、トレース等）
- ユーザー行動分析（GA、Mixpanel等）
- ログの長期保存・分析基盤（BigQuery等）
- Uptime Robot等の外部死活監視サービス導入
- Slack/Discord等へのアラート通知連携（Phase 5以降で検討）

## 関連する過去plan

- `2026-03-14_kyujinbox-xml-feed.md` — 求人ボックスXMLフィード（エラー時に500 + error XML返却）
- `2026-03-14_stanby-xml-feed.md` — スタンバイXMLフィード（同上）
- `2026-03-14_task28-stripe-identity.md` — Stripe Identity連携（webhook署名検証、リトライ）
- `2026-03-14_task29-antisocial-check.md` — 反社チェック（cron、期限管理）
- `2026-03-12_phase1-foundation.md` — 基盤設計（認証、Supabase）

## 前提条件・制約

- デプロイ先: Vercel（Serverless Functions / Edge Runtime）
- Vercel標準ログは保持期間が短い（Hobbyプラン: 1時間、Proプラン: 3日）
- Next.js 16.x（App Router）
- 外部API: Stripe、LINE Messaging、Twilio、Supabase
- Cronジョブ: Vercel Cron（2本: receiving-interest-decay、antisocial-check-expiry）
- XMLフィード: 2本（kyujinbox.xml、stanby.xml）
- prefix ID移行済み（docs/plans/2026-03-13_stripe-prefix-id.md参照）

## 設計方針

### 採用案: Sentry + 構造化ログラッパー + ヘルスチェックエンドポイント

**理由:**
1. **Sentry** — Next.js公式サポート（`@sentry/nextjs`）があり、セットアップが最小限。
   エラー集約・アラート・ソースマップ対応が組み込み。Vercelとの統合も良好。
   無料プラン（5K errors/月）でMVP運用に十分。
2. **構造化ログラッパー** — `console.error` を直接置換せず、薄いラッパー関数で
   Sentryへの送信 + contextの付与を統一する。既存コードの変更を最小限に抑える。
3. **ヘルスチェック** — XMLフィード・DB・外部APIの疎通確認用エンドポイント。
   Vercel Cronで定期実行し、異常時にSentryアラートを発火。

### 見送った案

| 案 | 見送り理由 |
|---|---|
| Vercel Logs のみ | 保持期間が短すぎる。アラート機能なし。構造化なし |
| Datadog / New Relic | Serverless環境での課金が高額。MVPには過剰 |
| 自前ログ基盤（CloudWatch等） | Vercelから直接送信する仕組みが複雑。運用コスト大 |
| Pino + ログドレイン | 構造化ログとしては優秀だが、アラート・エラートラッキングは別途必要 |

## 影響範囲

### 新規作成ファイル
- `sentry.client.config.ts` — クライアント側Sentry初期化
- `sentry.server.config.ts` — サーバー側Sentry初期化
- `sentry.edge.config.ts` — Edge Runtime用Sentry初期化
- `src/instrumentation.ts` — Next.js instrumentation hook
- `src/lib/monitoring/logger.ts` — 構造化ログラッパー
- `src/lib/monitoring/index.ts` — エクスポート
- `src/app/api/health/route.ts` — ヘルスチェックエンドポイント
- `src/lib/monitoring/feed-health.ts` — フィード検証ロジック（既存cronに統合）
- `src/__tests__/unit/monitoring/logger.test.ts` — ログラッパーテスト
- `src/__tests__/unit/monitoring/health.test.ts` — ヘルスチェックテスト

### 変更ファイル
- `next.config.ts` — Sentry webpack plugin統合（`withSentryConfig`）
- `.env.example` — `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` 追加
- `package.json` — `@sentry/nextjs` 追加
- 既存APIルート（段階的にログラッパー適用、Phase 1ではクリティカルパスのみ）:
  - `src/app/api/webhooks/stripe/route.ts`
  - `src/app/api/cron/receiving-interest-decay/route.ts`
  - `src/app/api/cron/antisocial-check-expiry/route.ts`
  - `src/app/feed/kyujinbox.xml/route.ts`
  - `src/app/feed/stanby.xml/route.ts`

## サブタスク分割

実装ステップ数: 8、推定変更ファイル数: 15+ → **分割必須**

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 44-1 | `2026-03-14_task44-monitoring-logging-1_sentry-setup.md` | Sentry SDK導入 + 基本設定 + 構造化ログラッパー | 未着手 |
| 44-2 | `2026-03-14_task44-monitoring-logging-2_health-alerts.md` | ヘルスチェック + フィード監視cron + 既存ルートへのログ適用 | 未着手 |

## リスクとロールバック

| リスク | 対策 |
|---|---|
| Sentry SDK がビルドサイズを増大させる | `@sentry/nextjs` はtree-shakable。クライアントバンドルへの影響をビルド後に確認 |
| Sentry無料プランの制限（5K errors/月） | 初期はサンプリングレート設定で抑制。必要に応じてPro移行 |
| Sentry DSN漏洩 | `NEXT_PUBLIC_SENTRY_DSN` はクライアントに露出するが、Sentryの仕様上問題なし（送信専用） |
| 既存コードの `console.error` 置換漏れ | Phase 1ではクリティカルパスのみ。残りは段階的に移行 |
| Edge RuntimeでのSentry互換性 | `sentry.edge.config.ts` で個別設定。`@sentry/nextjs` はEdge対応済み |

## テスト計画

- ログラッパー: ユニットテスト（Sentry captureException/captureMessage のモック検証）
- ヘルスチェック: ユニットテスト（DB/フィード疎通のモック検証）
- Sentry統合: dev環境でのテストイベント送信 → Sentryダッシュボード確認（手動）
- ビルド検証: `npm run build` 成功確認 + バンドルサイズ比較
- 既存テスト: 全テスト通過確認（Sentryラッパーが既存ロジックに影響しないこと）

## 未決事項

- Sentry組織・プロジェクト名の決定（ユーザー確認待ち）
- アラート通知先（メール以外にSlack/Discord連携するか → Phase 5以降で判断）
- Sentryのサンプリングレート（初期値: errors 1.0、traces 0.1 を提案）
- Vercel Pro プランへの移行タイミング（ログ保持期間 + Cron上限に影響）

## codex-delegate レビュー指摘と対応（2026-03-14）

| 指摘 | 対応 |
|---|---|
| Vercel Cron上限の解決手順がない | 44-2にCron上限対策ステップを追加。方針: 既存cronに統合（既存の `antisocial-check-expiry` 末尾でフィード検証を実行）。Pro移行不要 |
| 内部fetch用ベースURL決定が抜けている | `NEXT_PUBLIC_APP_URL`（既存）を使用。44-2の前提条件に明記 |
| Sentryソースマップ用環境変数の手順がない | Vercel Sentry統合を使用（自動設定）。44-1の設計方針に明記 |
| Sentry未初期化判定方法が不明確 | `Sentry.getClient()` で判定。44-1のログラッパー設計に明記 |
| healthy/degraded/unhealthy判定基準が曖昧 | DB NG → unhealthy、Stripe/Feed NG → degraded。44-2に判定表を追加 |
| フィード件数0の扱いが未定義 | 公開求人0件は warning（error ではない）。staging/初期は正常扱い |
| タイムアウト設計がない | 全外部呼び出しに `AbortController` + 5秒タイムアウト。44-2に追記 |
| Preview環境でのStripe挙動が未定義 | `STRIPE_SECRET_KEY` 未設定時はスキップ（`degraded` ではなく `skipped`）|
| `/api/health` の情報露出リスク | `CRON_SECRET` または内部呼び出しのみ許可。詳細レスポンスは認証時のみ返却 |
| `instrumentationHook` の Next.js設定 | Next.js 16.x では `instrumentation.ts` が自動認識。追加設定不要（確認ステップを44-1に追加）|
| Sentryタグ/extra付与設計がない | `Sentry.withScope` で `service`/`action` を `setTag` に設定。44-1に追記 |
