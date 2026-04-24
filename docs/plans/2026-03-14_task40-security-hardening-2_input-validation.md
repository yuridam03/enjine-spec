# Task 40-2: 入力値バリデーション・サニタイズの全APIチェック

**日付:** 2026-03-14
**タグ:** security, validation, sanitization, zod
**ステータス:** 未着手
**親Plan:** docs/plans/2026-03-14_task40-security-hardening.md

---

## 背景 / 目的

Requirement 12 AC 4（入力値のバリデーションとサニタイズが行われる）を満たすため、全APIルートに入力値バリデーションを適用する。

現状:
- 81 APIルート中、明示的バリデーションがあるのは18ルート（22%）
- 残り63ルートはRLSフォールバックに依存
- カスタムバリデーション関数（validateString, validateOptionalString等）が散在
- ファイルアップロードのバリデーションは適切（magic bytes検証あり）

## 非ゴール

- フロントエンドバリデーションの追加（別タスク）
- 既存のファイルアップロードバリデーションの変更（既に適切）
- GraphQL/tRPCへの移行

## 関連する過去plan

- `2026-03-14_task40-security-hardening.md` — 親Plan

## 前提条件・制約

- 既存のカスタムバリデーション関数が動作中
- prefix ID体系に移行済み（isValidPrefixedId使用）
- RLSが第二防壁として機能している
- zodの導入はpackage.jsonへの追加が必要

## 設計方針

### 採用案: zod スキーマによる段階的統一

1. `zod` を導入し、共通スキーマを `src/lib/validations/` に定義
2. 既存のカスタムバリデーション関数は段階的にzodに置換
3. 全APIルートのPOST/PATCH/PUTハンドラにzodバリデーションを適用
4. GETルートのクエリパラメータにもzodバリデーションを適用

### バリデーション戦略

| ルートカテゴリ | 件数 | 優先度 | 理由 |
|-------------|------|--------|------|
| admin/* | 20 | 高 | 管理操作は影響大。reject理由等の入力検証必要 |
| 認証系 | 6 | 低 | 既にバリデーション済み |
| projects/* | 8 | 中 | 部分的にバリデーション済み |
| companies/* | 12 | 中 | 部分的にバリデーション済み |
| applications/* | 5 | 高 | 承認/拒否操作の入力検証 |
| chat/messages | 5 | 中 | 部分的にバリデーション済み |
| notifications | 4 | 低 | 入力が少ない（read-all等） |
| search | 3 | 中 | クエリパラメータ検証 |
| identity/antisocial | 3 | 高 | Stripe連携、金額関連 |
| webhooks | 2 | 低 | Stripe署名検証済み |
| cron | 2 | 低 | Bearerトークン検証済み |
| job-postings/* | 8 | 中 | 部分的にバリデーション済み |
| reviews | 2 | 中 | 評価値の範囲検証 |
| referrals | 1 | 低 | 入力が少ない |

### 共通zodスキーマ

```typescript
// src/lib/validations/common.ts
import { z } from 'zod'
import { isValidPrefixedId } from '@/lib/id'

// prefix ID バリデーション
export const prefixedId = (prefix: string) =>
  z.string().refine((v) => isValidPrefixedId(v, prefix), {
    message: `Invalid ${prefix} ID format`
  })

// 共通フィールド
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export const sortSchema = z.object({
  sort: z.enum(['created_at', 'updated_at', 'name']).default('created_at'),
  order: z.enum(['asc', 'desc']).default('desc'),
})
```

### FormData/multipartルートの扱い

ファイルアップロード系ルート（`/api/companies/[id]/logo`, `/api/companies/[id]/photos`, `/api/job-postings/[id]/photos`, `/api/chat-rooms/[id]/messages` のファイル添付）は、`FormData` / `multipart/form-data` でリクエストを受ける。

これらのルートでは:
- ファイル部分: 既存の `validateFileMagicBytes()` / `validateFileSize()` / `validateMimeType()` をそのまま使用（zodに置換しない）
- テキストフィールド部分: zodで検証可能な場合は適用。ただし `FormData` からの値取得は `request.formData()` 経由のため、zodの `z.object()` 直接適用ではなく手動で値を取り出してからzodパースする

### GETルートのパスパラメータ検証

全GETルートで動的パスパラメータ（`[id]`, `[userId]` 等）に `isValidPrefixedId()` チェックを適用する。空文字や不正形式で早期400応答。

### サニタイズ方針

- HTMLタグのストリップ: テキストフィールドへのXSS防止
- SQLインジェクション: Supabaseのパラメータ化クエリで対応済み（追加対策不要）
- パストラバーサル: ファイルアップロードはUUIDベースのファイル名で対応済み

## 実装ステップ

### Step 1: zod導入と共通スキーマ作成 ★コミットポイント
- `npm install zod`
- `src/lib/validations/common.ts` — 共通スキーマ（prefixedId, pagination, sort）
- `src/lib/validations/helpers.ts` — zodパースヘルパー（parseBody, parseQuery）
- 単体テスト作成

### Step 2: adminルートのバリデーション追加 ★コミットポイント
- `src/lib/validations/admin.ts` — 管理者操作スキーマ
- 対象20ルート:
  - `/api/admin/companies/[id]/approve` — ボディなし（パスパラメータのみ検証）
  - `/api/admin/companies/[id]/reject` — `{ reason: string }`
  - `/api/admin/companies/[id]/suspend` — `{ reason?: string }`
  - `/api/admin/projects/[id]/approve` — ボディなし
  - `/api/admin/projects/[id]/reject` — `{ reason: string }`
  - `/api/admin/job-postings/[id]/approve` — ボディなし
  - `/api/admin/job-postings/[id]/reject` — `{ reason: string }`
  - `/api/admin/job-postings/[id]/close` — ボディなし
  - `/api/admin/antisocial-checks/[id]/approve` — ボディなし
  - `/api/admin/antisocial-checks/[id]/reject` — `{ reason?: string }`
  - GET系（一覧・詳細）— クエリパラメータ・パスパラメータ検証

### Step 3: applications/identity/antisocialルートのバリデーション追加 ★コミットポイント
- `src/lib/validations/applications.ts`
- `src/lib/validations/identity.ts`
- 対象8ルート

### Step 4: 残りのルートのバリデーション確認・追加 ★コミットポイント
- notifications, reviews, referrals, search, chat等
- バリデーション済みルートの既存関数をzodに置換するかは判断（動作中のものは無理に変えない）
- 未バリデーションルートにzodスキーマを追加

### Step 5: サニタイズユーティリティの確認 ★コミットポイント
- テキスト入力のHTMLタグストリップ関数を確認・追加
- 既存のsanitizeFileName()の確認
- XSS対策の最終チェック（ReactのJSXエスケープに依存している箇所の確認）

### Step 6: テスト・セルフレビュー ★コミットポイント
- zodスキーマの単体テスト
- APIルートの入力バリデーション統合テスト（異常値で400応答確認）
- `npm run verify` 通過確認
- diff読み

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| zodへの移行で既存APIの挙動が変わる | 中 | 既存バリデーションと並行で検証。段階的置換 |
| zod追加によるバンドルサイズ増加 | 低 | サーバーサイドのみで使用のため影響軽微 |
| 過剰なバリデーションで正常リクエストが拒否される | 中 | テストで正常系も検証 |

**ロールバック**: zodスキーマファイルとimport変更をrevert。既存バリデーション関数は削除しないため安全。
