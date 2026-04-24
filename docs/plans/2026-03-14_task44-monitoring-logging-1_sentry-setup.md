# Task 44-1: Sentry SDK導入 + 構造化ログラッパー

## 背景/目的

監視基盤の第一段階として、Sentry SDKの導入と構造化ログラッパーを実装する。
これにより、全エラーがSentryに集約され、アラート発火の基盤が整う。

## 非ゴール

- 既存APIルート全体へのログラッパー適用（44-2で実施）
- ヘルスチェックエンドポイント（44-2で実施）
- アラートルール設定（Sentryダッシュボード上で手動設定）

## 関連する過去plan

- `2026-03-14_task44-monitoring-logging.md` — 親Plan

## 前提条件・制約

- `@sentry/nextjs` を使用（Next.js 16.x App Router対応）
- Vercel Serverless + Edge Runtime両対応
- 既存の `console.error` は段階的に置換（本サブタスクでは共存）

## 設計方針

### ログラッパー設計

```typescript
// src/lib/monitoring/logger.ts
interface LogContext {
  service?: string;       // 'stripe' | 'line' | 'twilio' | 'supabase' | 'feed'
  action?: string;        // 'webhook.process' | 'sms.send' | 'feed.generate'
  companyId?: string;
  userId?: string;
  [key: string]: unknown;
}

// 使用例
logger.error('Stripe webhook signature verification failed', {
  service: 'stripe',
  action: 'webhook.verify',
  error: err,
});

logger.warn('Salary format invalid, skipping validation', {
  service: 'feed',
  action: 'stanby.generate',
  jobPostingId: job.id,
});

logger.info('Cron completed', {
  service: 'cron',
  action: 'antisocial-check-expiry',
  notified: 3,
  expired: 1,
});
```

- `logger.error()` → `Sentry.withScope` で `service`/`action` を `setTag` → `Sentry.captureException()` + `console.error()`
- `logger.warn()` → `Sentry.withScope` で `service`/`action` を `setTag` → `Sentry.captureMessage(level: 'warning')` + `console.warn()`
- `logger.info()` → `console.log()` のみ（Sentryには送信しない）
- Sentry未初期化判定: `Sentry.getClient()` が falsy の場合はconsole出力のみにフォールバック
- contextの `companyId`/`userId` 等は `setExtra` で付与（タグは低カーディナリティのみ）

### Sentry設定

- DSN: 環境変数 `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`
- サンプリング: errors 1.0（全エラー）、traces 0.1（パフォーマンス10%）
- 環境: `VERCEL_ENV` に連動（production / preview / development）
- ソースマップ: Vercel Sentry統合を使用（`SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` は統合が自動設定）
- PII除去: `sendDefaultPii: false`
- リリースタグ: `VERCEL_GIT_COMMIT_SHA` を `release` に使用

## 影響範囲

### 新規作成
- `sentry.client.config.ts`
- `sentry.server.config.ts`
- `sentry.edge.config.ts`
- `src/instrumentation.ts`
- `src/lib/monitoring/logger.ts`
- `src/lib/monitoring/index.ts`
- `src/__tests__/unit/monitoring/logger.test.ts`

### 変更
- `next.config.ts` — `withSentryConfig()` ラップ
- `package.json` — `@sentry/nextjs` 追加
- `.env.example` — Sentry DSN追加

## 実装ステップ

1. **`@sentry/nextjs` インストール** ← コミットポイント不要（次ステップと一括）
2. **Sentry設定ファイル作成** — `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `src/instrumentation.ts`。Next.js 16.xで `instrumentation.ts` が自動認識されることを確認 ← コミットポイント
3. **`next.config.ts` に `withSentryConfig` 統合** ← コミットポイント
4. **構造化ログラッパー実装** — `src/lib/monitoring/logger.ts`, `src/lib/monitoring/index.ts`。`Sentry.getClient()` による初期化判定、`Sentry.withScope` + `setTag`/`setExtra` によるコンテキスト付与を含む ← コミットポイント
5. **ログラッパーのユニットテスト** — `src/__tests__/unit/monitoring/logger.test.ts` ← コミットポイント
6. **`.env.example` 更新 + ビルド検証** — `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` 追加。ソースマップはVercel Sentry統合が自動管理 ← コミットポイント（最終）

## リスクとロールバック

- ロールバック: `@sentry/nextjs` 削除 + `withSentryConfig` 解除で完全に元に戻る
- `SENTRY_DSN` が未設定の場合は何も送信しない（graceful degradation）

## テスト計画

- `logger.test.ts`: error/warn/info の各レベルで Sentry API呼び出しをモック検証
- `logger.test.ts`: Sentry未初期化時のフォールバック動作を検証
- `npm run build`: ビルド成功確認
- 既存テスト: 全通過確認
