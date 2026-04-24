# Stripe式 Prefix ID 変更

## 背景 / 目的

現在すべてのテーブルで `UUID PRIMARY KEY DEFAULT gen_random_uuid()` を使用しているが、以下の問題がある：

1. **ルーティング slug 競合**: Next.js の動的ルート `[id]` に渡される値が UUID だけでは、どのエンティティのIDか判別できない。将来的に `/companies/[id]` と `/projects/[id]` が同じ UUID パターンで競合する可能性がある
2. **運用時の識別性**: ログ・デバッグ・DBクエリ結果で UUID を見ても、どのテーブルのレコードか即座に判断できない
3. **Stripe連携との親和性**: 本プロジェクトは Stripe Identity / Stripe Payment を使用しており、Stripe の `cus_xxx`, `pi_xxx` 形式と統一するとデバッグ効率が向上する

**Naoki 承認済み**（design.md からの逸脱許可）。
タスク 1〜14 実装済み、タスク 15 以降に進む前の今が変更コスト最小。

## 非ゴール

- 既存の `referral_code`（企業招待コード）は prefix ID とは別体系のため変更しない
- `line_user_id`（LINE プラットフォームが発行する外部ID）は変更しない
- `reference_number`（求人掲載の自動採番）は変更しない
- 認証トークン・セッション管理の変更は行わない（JWT payload の `user_id`, `company_id` フィールド名は維持し、値が prefix ID になるだけ）

## 関連する過去 plan

- `2026-03-12_phase1-foundation.md` — DB スキーマ初期設計（UUID 前提で設計）
- `2026-03-12_line-login.md` — JWT に user_id / company_id を含む設計
- lessons.md「並列ACP実行でルーティング規約が崩壊」 — slug 競合問題の根本原因

## 前提条件・制約

- 本番データなし（開発環境のみ、seed データのみ）
- `supabase db reset` で全マイグレーション再適用可能
- 既存マイグレーション 23 本（000〜313）
- タスク 1〜14 実装済み（API ルート、RLS、RPC、テスト、シードデータすべて影響範囲）
- `database.ts` は `supabase gen types typescript` で自動生成

## 設計方針

### 採用案: DB レイヤー TEXT + DB 関数による ID 生成

**ID フォーマット**: `{prefix}_{base62_22chars}`

- prefix: テーブルごとに固定（3〜4 文字）
- separator: `_`（アンダースコア）
- random part: 22 文字の base62（a-zA-Z0-9）= 62^22 ≈ 2.7 × 10^39 の空間
- 合計長: 26〜27 文字

**例**: `cmp_7Ks9mRtXvL2nQpW4jH6bYa`, `usr_3Fp8qNwZ1kM5xTgD9cE0Rb`

**Prefix 一覧**:

| テーブル | Prefix | 例 |
|---------|--------|-----|
| companies | `cmp` | `cmp_7Ks9mRtXvL2nQpW4jH6bYa` |
| users | `usr` | `usr_3Fp8qNwZ1kM5xTgD9cE0Rb` |
| construction_records | `crec` | `crec_5Hj2pLmN8wQ4rTgV1xYb0a` |
| user_availability | `uavl` | `uavl_9Kd4sRtX6vL1nQpW3jH8Ya` |
| projects | `prj` | `prj_2Gn7qMwZ0kP5xTfD8cE1Sb` |
| applications | `apl` | `apl_4Fi6pLmN3wR9rUgV7xYc2b` |
| chat_rooms | `chrm` | `chrm_8Jc1sQtW5vK0nPpX2jG7Za` |
| messages | `msg` | `msg_6Hb3rNwY4kM8xSfE1cD0Tb` |
| notifications | `ntf` | `ntf_0La5qPvX9wJ2mRgU6kF4Yc` |
| reviews | `rev` | `rev_1Kb4rOwZ3kN7xTfD5cE2Sb` |
| job_postings | `jpst` | `jpst_7Mc6sQvY8wL1nPgW4jH0Za` |
| referrals | `rfrl` | `rfrl_3Nd2tRwX5kM9xUfE7cD1Tb` |
| sms_verification_codes | `sms` | `sms_9Pe8uSxZ1wN4mQgV6kF3Yc` |

**ID 生成方式**:

1. **PostgreSQL 関数** `generate_prefixed_id(prefix TEXT)` — DB の DEFAULT 値として使用
2. **TypeScript ユーティリティ** `generatePrefixedId(prefix: string)` — アプリ側で ID を事前生成する場合に使用（nanoid ライブラリ利用）

**DB 関数実装**:
```sql
CREATE OR REPLACE FUNCTION generate_prefixed_id(prefix TEXT)
RETURNS TEXT AS $$
DECLARE
  chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  result TEXT := prefix || '_';
  i INT;
BEGIN
  FOR i IN 1..22 LOOP
    result := result || substr(chars, floor(random() * 62)::int + 1, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql VOLATILE;
```

**TypeScript ユーティリティ**:
```typescript
// src/lib/id.ts
import { nanoid, customAlphabet } from 'nanoid'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const generateRandom = customAlphabet(alphabet, 22)

export const ID_PREFIXES = {
  company: 'cmp',
  user: 'usr',
  constructionRecord: 'crec',
  userAvailability: 'uavl',
  project: 'prj',
  application: 'apl',
  chatRoom: 'chrm',
  message: 'msg',
  notification: 'ntf',
  review: 'rev',
  jobPosting: 'jpst',
  referral: 'rfrl',
  smsVerificationCode: 'sms',
} as const

type IdPrefix = typeof ID_PREFIXES[keyof typeof ID_PREFIXES]

export function generatePrefixedId(prefix: IdPrefix): string {
  return `${prefix}_${generateRandom()}`
}

// Validation: check if an ID matches a specific prefix
const PREFIXED_ID_REGEX = /^[a-z]{3,4}_[A-Za-z0-9]{22}$/
export function isValidPrefixedId(value: string, expectedPrefix?: string): boolean {
  if (!PREFIXED_ID_REGEX.test(value)) return false
  if (expectedPrefix && !value.startsWith(expectedPrefix + '_')) return false
  return true
}

// Extract prefix from an ID
export function getIdPrefix(id: string): string | null {
  const match = id.match(/^([a-z]{3,4})_/)
  return match ? match[1] : null
}
```

### 見送った案

**案 B: UUID をそのまま維持し、アプリ層でのみ prefix を付与**
- DB は UUID のまま、API レスポンスで `cmp_{uuid}` を返し、リクエスト時に strip する
- 見送り理由: DB クエリ・ログでの識別性が得られない。変換レイヤーが増えてバグの温床になる

**案 C: CUID2 / ULID への移行**
- UUID の代わりに CUID2 や ULID を使う
- 見送り理由: prefix がないため識別性の問題は解決しない。Stripe 形式の方が運用面で優れる

**案 D: 新テーブル（タスク15以降）のみ prefix ID にする**
- 既存テーブルは UUID のまま、新テーブルのみ prefix ID
- 見送り理由: ID 体系の混在は将来のバグの温床。今が全体変更のコスト最小タイミング

## 影響範囲

### データベース（最大影響）

| カテゴリ | 件数 | 詳細 |
|---------|------|------|
| PRIMARY KEY 列 | 13 | 全テーブルの `id` 列を `UUID` → `TEXT` に変更 |
| FOREIGN KEY 列 | 15 | `company_id`, `user_id`, `project_id`, `chat_room_id` 等 |
| UUID[] 配列列 | 4 | `assigned_user_ids`, `company_ids`, `participant_user_ids`, `read_by_user_ids` |
| RPC 関数 | 8 | パラメータ型・戻り値型を `UUID` → `TEXT` に変更 |
| RLS ヘルパー関数 | 2 | `requesting_user_id()`, `requesting_user_company_id()` の戻り値型 |
| RLS ポリシー | 全体 | UUID 型キャストの修正（暗黙的型変換に依存している箇所） |
| ストレージポリシー | 3 バケット | パスに使う ID が TEXT になるだけ（影響軽微） |
| インデックス | 13 | 型変更に伴い自動的に再構築される |

### アプリケーションコード

| カテゴリ | 件数 | 詳細 |
|---------|------|------|
| database.ts | 1 | `supabase gen types` で自動再生成（手動変更不要） |
| UUID バリデーション関数 | 2 | `src/lib/users/helpers.ts`, `src/lib/companies/members.ts` の `isValidUUID()` → `isValidPrefixedId()` |
| API ルートファイル | 13+ | パラメータバリデーションの変更 |
| Helper/Response 型 | 4 | UserResponse, CompanyResponse 等（`id: string` のため型自体は変更不要、バリデーションのみ） |
| JWT ペイロード | 1 | `src/lib/auth/jwt.ts` — 型は `string` のまま、値が prefix ID になる |
| ミドルウェア | 1 | `src/middleware.ts` — UUID チェック箇所の修正 |
| Seed データ | 1 | `supabase/seed.sql` — 全ハードコード UUID を prefix ID に変更 |
| テストファイル | 3+ | ハードコード UUID を prefix ID に変更 |
| ID ユーティリティ | 1 | 新規作成 `src/lib/id.ts` |
| nanoid 依存 | 1 | `package.json` に追加 |

### 変更しないもの

- `line_user_id` — LINE プラットフォームの外部 ID
- `referral_code` — 招待コード（別体系）
- `reference_number` — 求人掲載番号（別体系）
- `stripe_identity_session_id` — Stripe の外部 ID
- JWT payload のフィールド名（`user_id`, `company_id`）
- API ルートの URL パス構造（`/api/companies/[id]` 等）
- ルートパラメータの slug 名（`[id]`, `[userId]`, `[photoId]`）

## 実装ステップ

### Step 0: 変更対象の網羅的洗い出し（実装前に必ず実施）

実装着手前に以下のコマンドで UUID 使用箇所を全数把握し、変更対象リストを確定する。

```bash
# マイグレーション/SQL 内の UUID 型参照
rg -n "UUID" supabase/

# アプリコード内の UUID バリデーション・参照
rg -n "isValidUUID|UUID_REGEX|uuid" src/ --type ts

# テストコード内のハードコード UUID
rg -n "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}" src/ supabase/seed.sql
```

洗い出し結果に漏れがあれば、以降のステップの対象ファイルリストに追加する。

### Step 1: ID 生成基盤の作成 ★コミットポイント

1. `npm install nanoid` — nanoid ライブラリ追加
2. `src/lib/id.ts` を新規作成（prefix 定数、生成関数、バリデーション関数）
3. `src/lib/id.test.ts` を新規作成（ユニットテスト）

### Step 2: マイグレーションファイルの修正 ★コミットポイント

既存マイグレーション 13 本（テーブル作成）を直接修正する。
本番データがないため、`supabase db reset` での全再適用が前提。

修正対象と内容：

**2-1. `20260312000000_create_updated_at_function.sql` に `generate_prefixed_id()` を追加**

既存の `set_updated_at()` トリガー関数と同じファイルに、ID 生成関数を追加する。
（ファイル名を `20260312000000_create_helper_functions.sql` にリネームしてもよい）

```sql
-- 既存の set_updated_at() の後に追加
CREATE OR REPLACE FUNCTION generate_prefixed_id(prefix TEXT)
RETURNS TEXT AS $$
...
$$ LANGUAGE plpgsql VOLATILE;
```

**2-2. テーブル作成マイグレーション（13 ファイル）**

各ファイルで以下を変更:
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()` → `id TEXT PRIMARY KEY DEFAULT generate_prefixed_id('prefix')`
- FK 列の型を `UUID` → `TEXT` に変更
- `UUID[]` 配列列を `TEXT[]` に変更
- CHECK 制約の追加: `CHECK (id ~ '^prefix_[A-Za-z0-9]{22}$')`

| ファイル | 変更内容 |
|---------|---------|
| `000001_create_companies.sql` | `id TEXT DEFAULT generate_prefixed_id('cmp')` |
| `000002_create_users.sql` | `id TEXT DEFAULT generate_prefixed_id('usr')`, `company_id TEXT` |
| `000003_create_construction_records.sql` | `id TEXT DEFAULT generate_prefixed_id('crec')`, `user_id TEXT` |
| `000004_create_user_availability.sql` | `id TEXT DEFAULT generate_prefixed_id('uavl')`, `user_id TEXT` |
| `000005_create_projects.sql` | `id TEXT DEFAULT generate_prefixed_id('prj')`, `company_id TEXT`, `created_by_user_id TEXT` |
| `000006_create_applications.sql` | `id TEXT DEFAULT generate_prefixed_id('apl')`, `project_id TEXT`, `applicant_company_id TEXT`, `assigned_user_ids TEXT[]` |
| `000007_create_chat_rooms.sql` | `id TEXT DEFAULT generate_prefixed_id('chrm')`, `project_id TEXT`, `company_ids TEXT[]`, `participant_user_ids TEXT[]` |
| `000008_create_messages.sql` | `id TEXT DEFAULT generate_prefixed_id('msg')`, `chat_room_id TEXT`, `sender_user_id TEXT`, `read_by_user_ids TEXT[]` |
| `000009_create_notifications.sql` | `id TEXT DEFAULT generate_prefixed_id('ntf')`, `user_id TEXT` |
| `000010_create_reviews.sql` | `id TEXT DEFAULT generate_prefixed_id('rev')`, `project_id TEXT`, `reviewer_company_id TEXT`, `target_company_id TEXT` |
| `000011_create_job_postings.sql` | `id TEXT DEFAULT generate_prefixed_id('jpst')`, `company_id TEXT` |
| `000012_create_referrals.sql` | `id TEXT DEFAULT generate_prefixed_id('rfrl')`, `referrer_company_id TEXT`, `referred_company_id TEXT` |
| `000013_create_sms_verification_codes.sql` | `id TEXT DEFAULT generate_prefixed_id('sms')` |

**2-3. インデックスマイグレーション (`20260312000014_create_indexes.sql`)**
- 型変更に伴う修正は不要（カラム名は同じ、型が TEXT になるだけ）

**2-4. RLS ポリシーマイグレーション (`20260312000015_create_rls_policies.sql`)**

変更箇所:
- L11: `RETURNS UUID` → `RETURNS TEXT`（`requesting_user_id()` の戻り値型）
- L15: `::UUID` キャスト削除（JWT クレームは TEXT のまま返す）
- L21: `RETURNS UUID` → `RETURNS TEXT`（`requesting_user_company_id()` の戻り値型）
- RLS ポリシー本体: `requesting_user_id()` と `requesting_user_company_id()` の戻り値が TEXT になるため、TEXT 同士の比較となり追加修正は不要（元々カラム側も TEXT に変更済み）

注: 本プロジェクトは **Supabase Auth (`auth.uid()`) を使用していない**。カスタム JWT + `request.jwt.claims` から ID を抽出する方式のため、`auth.uid()` との型不整合は発生しない。

**2-5. ストレージポリシーマイグレーション (`20260312000016_create_storage_buckets.sql`)**

変更箇所:
- L32: `requesting_user_company_id()::text` → `requesting_user_company_id()` （既に TEXT を返すためキャスト不要。冗長な `::text` は残しても無害だが削除が望ましい）
- L39, L42, L49: 同上
- L65, L77, L84, L95: `job_postings.id::text` → `job_postings.id`（既に TEXT）
- L107, L118, L130, L137, L146: `chat_rooms.id::text` → `chat_rooms.id`（既に TEXT）
- `requesting_user_id()` を使う箇所（L108, L119, L131, L138, L147）: UUID[] → TEXT[] 変更に伴い `= ANY(participant_user_ids)` は TEXT 同士の比較となり、そのまま動作する

**2-6. RPC 関数マイグレーション**

| ファイル | 関数 | 変更内容 |
|---------|------|---------|
| `20260312100001_create_upsert_line_user_function.sql` | `upsert_line_user()` | 戻り値がテーブル行のため、テーブル定義変更に自動追従。明示的な `::UUID` キャストがあれば削除 |
| `20260313100000_create_company_rpc.sql` | `create_company_and_assign_admin()` | `p_user_id UUID` → `p_user_id TEXT`、関数内の UUID キャスト削除 |
| `20260313200000_company_photo_rpc.sql` | `append_company_photo()`, `remove_company_photo()` | パラメータ `p_company_id UUID` → `p_company_id TEXT` 等、UUID 型引数を TEXT に変更 |
| `20260313300000_create_invitation_rpc.sql` | `join_company_by_invite_code()` | `p_user_id UUID` → `p_user_id TEXT`、戻り値 `company_id UUID` → `company_id TEXT` |
| `20260313300001_create_member_management_rpc.sql` | `change_member_role()`, `remove_company_member()` | 全パラメータ `UUID` → `TEXT`（`p_company_id`, `p_target_user_id`, `p_requesting_user_id`） |

### Step 3: Seed データの更新 ★コミットポイント

`supabase/seed.sql` のハードコード UUID を prefix ID に置換:

```sql
-- Before
'11111111-1111-1111-1111-111111111111'  -- 山田建設
-- After
'cmp_SEED000000000000000001'  -- 山田建設（テスト用固定ID）
```

seed 用の固定 ID 命名規則:
- `{prefix}_SEED{連番:18桁0パディング}` — random part が正確に 22 文字になるよう調整
  - `SEED` (4文字) + 18桁の0パディング連番 = 22文字
- 例: `cmp_SEED000000000000000001`, `usr_SEED000000000000000001`

**CHECK 制約との整合性検証**: seed ID が `^prefix_[A-Za-z0-9]{22}$` に一致することを確認する。
`SEED000000000000000001` = `S` + `E` + `E` + `D` + 18桁 = 22文字 ✓

### Step 4: アプリケーションコードの修正 ★コミットポイント

**4-0. 変更対象の確認（実装前に実施）**

```bash
# UUID バリデーション使用箇所を全数抽出
rg -n "isValidUUID|UUID_REGEX" src/ --type ts
```

出力結果に基づき、以下の対象ファイルリストを更新する。

**4-1. バリデーション関数の置換**

`src/lib/users/helpers.ts`:
- `isValidUUID()` 関数を削除（`src/lib/id.ts` の `isValidPrefixedId()` に統合）
- `UUID_REGEX` 定数を削除
- `isValidUUID` を import している全ファイルで import 先を `@/lib/id` に変更

`src/lib/companies/members.ts`:
- 同様に `isValidUUID()` を削除
- 重複定義の UUID_REGEX を削除
- `import { isValidPrefixedId } from '@/lib/id'` に変更

**4-2. API ルートのバリデーション更新**

全 API ルートファイルで:
- `import { isValidUUID } from '@/lib/users/helpers'` → `import { isValidPrefixedId } from '@/lib/id'`
- `isValidUUID(id)` → `isValidPrefixedId(id)` （prefix チェックはオプショナル）
- エラーメッセージの更新: `'Invalid UUID format'` → `'Invalid ID format'`

対象ファイル（現時点の全量、Step 0 の洗い出し結果で追加の可能性あり）:
- `src/app/api/users/[id]/route.ts`
- `src/app/api/users/[userId]/construction-records/route.ts`
- `src/app/api/users/[userId]/construction-records/[id]/route.ts`
- `src/app/api/companies/[id]/route.ts`
- `src/app/api/companies/[id]/invite/route.ts`
- `src/app/api/companies/[id]/invite/regenerate/route.ts`
- `src/app/api/companies/[id]/logo/route.ts`
- `src/app/api/companies/[id]/members/route.ts`
- `src/app/api/companies/[id]/members/[userId]/route.ts`
- `src/app/api/companies/[id]/photos/route.ts`
- `src/app/api/companies/[id]/photos/[photoId]/route.ts`
- `src/app/api/companies/[id]/receiving-interest/route.ts`

**4-3. ミドルウェアの更新**

`src/middleware.ts`:
- `checkPhoneVerifiedInDb(userId: string)` — userId が prefix ID (`usr_xxx`) になるだけで、`.eq('id', userId)` のクエリは変更不要（DB 側も TEXT になるため）
- JWT payload の `user_id`, `company_id` フィールドは prefix ID 値を格納するようになるが、フィールド名・型 (`string`) は変更なし
- `x-user-id`, `x-company-id` ヘッダーの値が prefix ID になる（参照側の API ルートも対応済み）
- **実質的なコード変更は不要**だが、動作確認は必須

**4-4. database.ts の再生成**

```bash
supabase db reset
supabase gen types typescript --local > src/types/database.ts
```

### Step 5: テストコードの修正 ★コミットポイント

**5-0. ハードコード UUID の全数検索**

```bash
rg -n "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}" src/__tests__/
```

**5-1. テストデータの更新**

- ハードコード UUID をすべて prefix ID に置換
- 対象ファイル:
  - `src/__tests__/integration/construction-records/crud.test.ts`
    - `TEST_USER_ID: '550e8400-...'` → `'usr_SEED000000000000000001'`
    - `TEST_COMPANY_ID: '770e8400-...'` → `'cmp_SEED000000000000000001'`
    - `RECORD_ID: '990e8400-...'` → `'crec_SEED000000000000000001'`
  - `src/__tests__/unit/users/helpers.test.ts`
    - `isValidUUID` テストを `isValidPrefixedId` テストに変更
    - テストケース: 有効な prefix ID、無効な形式、prefix マッチング

**5-2. 新規テスト**

- `src/lib/id.test.ts` のテストケース確認・追加

### Step 6: 動作検証 ★コミットポイント

1. `supabase db reset` で DB 再構築（マイグレーション全適用 + seed 投入）
2. `supabase gen types typescript --local > src/types/database.ts` で型再生成
3. seed データが prefix ID で正しく投入されていることを DB 直接確認:
   ```bash
   # CHECK 制約違反がないことを確認（seed 投入成功 = CHECK 通過）
   psql -c "SELECT id FROM companies LIMIT 3;"
   psql -c "SELECT id FROM users LIMIT 3;"
   ```
4. `npm run type-check` で型エラーゼロ確認
5. `npm run lint` で lint エラーゼロ確認
6. `npm test` で全テスト通過確認
7. `npm run dev` で起動 → 主要 API エンドポイントの動作確認
8. UUID 残存チェック（最終確認）:
   ```bash
   # マイグレーション内に gen_random_uuid() が残っていないこと
   rg "gen_random_uuid" supabase/migrations/
   # アプリコード内に UUID バリデーションが残っていないこと
   rg "isValidUUID|UUID_REGEX" src/ --type ts
   ```

### Step 7: セルフレビュー・codex-delegate レビュー ★最終コミット

1. `git diff` で全変更を通読
2. デバッグコード・ハードコード UUID の残存チェック
3. `codex-delegate --role code-reviewer --full-auto` でコードレビュー
4. 指摘修正 → 再テスト

## リスクとロールバック

### リスク

| リスク | 影響度 | 対策 |
|-------|--------|------|
| マイグレーション修正漏れ | 高 | Step 6 で `supabase db reset` が成功すれば全修正完了を保証 |
| FK 型不整合 | 高 | PostgreSQL が FK 作成時に型チェックするため、不整合があれば即座にエラー |
| RLS ポリシーの型キャスト漏れ | 中 | RLS テストで検証。`::UUID` キャストが残っていると実行時エラー |
| UUID[] 配列の型変更漏れ | 中 | `grep -r 'UUID\[\]'` で残存チェック |
| ID 衝突（確率論的） | 極低 | 62^22 ≈ 10^39 空間。Birthday Problem で 10^19 レコードまで安全 |
| `random()` の暗号学的安全性 | 低 | PostgreSQL の `random()` は PRNG だが、ID の推測困難性が要件でないため許容。必要なら `gen_random_bytes` に変更可能 |

### ロールバック

- **開発環境**: `git revert` + `supabase db reset` で即座に元の UUID 体系に戻せる
- **本番環境**: 本番データなしのため、ロールバック不要
- **部分ロールバック**: 不可（ID 体系は all-or-nothing で変更する必要がある）

## テスト計画

### 単体テスト
- [ ] `generatePrefixedId()` が正しい形式の ID を生成する
- [ ] `isValidPrefixedId()` が正しい形式を受理し、不正形式を拒否する
- [ ] `isValidPrefixedId(id, prefix)` が prefix マッチングを正しく行う
- [ ] `getIdPrefix()` が prefix を正しく抽出する
- [ ] 各 prefix 定数が正しい値を持つ

### 結合テスト（DB）
- [ ] 各テーブルへの INSERT で prefix ID が自動生成される
- [ ] FK 制約が prefix ID で正しく機能する
- [ ] RLS ポリシーが prefix ID で正しく機能する
- [ ] RPC 関数が prefix ID パラメータで正しく動作する
- [ ] UUID[] だった配列カラムが TEXT[] で正しく動作する

### API テスト
- [ ] 全 API エンドポイントが prefix ID を受け付ける
- [ ] 無効な ID 形式で 400 エラーが返る
- [ ] seed データの prefix ID でのログイン・CRUD 操作が成功する

## 未決事項

1. **`random()` vs `gen_random_bytes()`**: DB 関数の乱数生成に暗号学的安全な `gen_random_bytes` を使うべきか。現時点では `random()` で十分と判断しているが、セキュリティレビューで変更の可能性あり
2. **engine/apps/admin/ の UUID ユーティリティ**: `engine/apps/admin/src/libs/uuid.ts` に `generateCustomLengthUUID()` が存在する。admin アプリとの整合性確認が必要
3. **prefix ID の型安全性**: TypeScript で `CompanyId`, `UserId` 等のブランド型を導入すべきか。現時点では `string` のまま、バリデーション関数で prefix チェックする方針。将来的な型安全性強化は別タスクで検討
4. **ID 長の最終決定**: 22 文字の random part が適切か。Stripe は 14〜26 文字程度で可変長。固定長の方がバリデーションが簡潔だが、将来の拡張性も考慮が必要

## codex-delegate レビュー結果

**Verdict: NEEDS WORK** → 以下の指摘を反映済み:

| 指摘 | 対応 |
|------|------|
| UUID 使用箇所の網羅検索ステップ不足 | Step 0（変更対象の網羅的洗い出し）を新設。`rg` コマンドで UUID/isValidUUID/ハードコード UUID を全数検索 |
| `src/middleware.ts` の更新手順不足 | Step 4-3 にミドルウェアの影響分析を追加。実質コード変更不要だが動作確認必須と明記 |
| seed ID が CHECK 制約を満たさない可能性 | seed ID フォーマットを修正: `SEED` + 18桁 = 22文字。CHECK 制約 `^prefix_[A-Za-z0-9]{22}$` と整合 |
| Step 2.1 のファイル名・配置が不明確 | 既存 `20260312000000_create_updated_at_function.sql` への追記と明記 |
| Step 2.6 の対象ファイルが不明確 | ファイルパス・関数名・変更内容をテーブル形式で明示 |
| Step 4.2 の「今後追加されるルート」が実行不能 | 削除。Step 0 の洗い出し結果での追加可能性のみ言及 |
| `auth.uid()` との型不整合リスク | 本プロジェクトは Supabase Auth 未使用（カスタム JWT）のため該当せず。Step 2-4 に明記 |
| `gen_random_uuid()` 残存リスク | Step 6 の最終検証に `rg "gen_random_uuid"` チェックを追加 |
