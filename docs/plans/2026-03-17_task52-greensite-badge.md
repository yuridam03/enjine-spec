# Task 52: グリーンサイト登録確認バッジ（登録証PDF/スクショ目視審査）

**日付:** 2026-03-17
**親タスク:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**依存:** Task 47（全サブタスク 47-1〜47-5）
**タグ:** badge, greensite, manual-review, document-upload, concept-c
**ステータス:** Plan作成済（セルフレビュー修正済）

---

## 背景/目的

グリーンサイト（MCデータプラス社の建設業向けクラウドサービス）への登録を確認するバッジ機能を実装する。
グリーンサイトには公開APIがないため、企業が登録証PDFまたは登録画面のスクリーンショットをアップロードし、運営スタッフが目視で審査（企業名・登録番号の照合）するワークフローとなる。

Concept Cカラー: グリーン濃（bg: `#ebf5eb`, border: `#b8d8b8`, text: `#2d5a2d`, icon: `#4a8a4a`）
※ カラーは `src/lib/badges/config.ts` の `BADGE_CONFIGS` に Task 47-3 で定義済み。本タスクでは触らない。

## 非ゴール（今回やらないこと）

- グリーンサイトAPIとの自動連携（公開APIが存在しない）
- 書類のOCR・自動読み取り（目視審査のみ）
- 課金・決済フロー（バッジ申請は無料）
- Task 47 バッジ基盤の実装（本タスクの前提条件として別途実装済みであること）
- 他バッジタイプ（法人確認、建設業許可、保険、CCUS）の実装

## 関連する過去plan

| Plan | 関連内容 |
|------|---------|
| [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md) | 親Plan。共通基盤の全体設計 |
| [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md) | DBスキーマ・型定義。`company_badges`, `badge_applications` テーブル |
| [task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md) | 申請API・Admin審査API。`createBadgeApplication`, `approveBadgeApplication` |
| [task47-3_badge-display-expiration.md](./2026-03-16_task47-3_badge-display-expiration.md) | Concept Cバッジ表示。greensite色定義済み |
| [task47-4_application-admin-ui.md](./2026-03-16_task47-4_application-admin-ui.md) | 共通フォームUI・Admin審査キューUI。`BadgeFormConfig`, `BadgeApplicationForm` |
| [task47-5_search-notification-hooks.md](./2026-03-16_task47-5_search-notification-hooks.md) | 検索フィルター・通知。greensiteフィルター含む |

## 前提条件・制約

### Task 47 基盤（全て完了済みであること）

- `company_badges` テーブル（`badge_type = 'greensite'` 対応済み）
- `badge_applications` テーブル（`badge_type = 'greensite'` 対応済み）
- `badge-documents` ストレージバケット
- `BadgeFormConfig` インターフェース + `BadgeApplicationForm` 共通コンポーネント
- `DocumentUpload` コンポーネント
- `/company/badges/[badgeType]/apply` ページ（BadgeFormConfig を受け取って描画）
- `/admin/badge-applications` 審査キューUI
- `/admin/badge-applications/[id]` 審査詳細UI
- `createBadgeApplication()` / `approveBadgeApplication()` / `rejectBadgeApplication()` サービス関数
- 通知テンプレート（`badge_application_submitted`, `badge_application_approved`, `badge_application_rejected`）
- Concept C バッジ設定（`BADGE_CONFIGS.greensite` に色定義済み）

### 技術制約

- グリーンサイト企業コードのフォーマットバリデーションは緩め（任意入力、照合補助用途のため）
- 書類は最大3枚（登録証PDF・登録画面スクショ等を想定）
- 書類形式: JPEG, PNG, PDF（既存の `ALLOWED_BADGE_DOCUMENT_TYPES` と同じ）
- 書類サイズ: 各最大8MB（既存制限と同じ）
- 書類は審査完了後に即削除（企画書の個人情報保護方針）

## 設計方針

### 採用案: Task 47 基盤をそのまま活用し、greensite 固有設定のみ追加

Task 47 の共通フォーム基盤は「`BadgeFormConfig` を定義するだけで新しいバッジ申請フォームが動く」設計になっている。グリーンサイトバッジはこの設計を最大限活用し、greensite 固有の設定定義のみを実装する。

**Greensite BadgeFormConfig:**

```typescript
export const GREENSITE_BADGE_FORM_CONFIG: BadgeFormConfig = {
  badgeType: 'greensite',
  title: 'グリーンサイト登録確認バッジの申請',
  description:
    'グリーンサイト（MCデータプラス）への登録を確認するバッジです。' +
    '登録証PDFまたは登録画面のスクリーンショットをアップロードしてください。',
  fields: [
    {
      name: 'greensiteCompanyCode',
      label: 'グリーンサイト企業コード',
      type: 'text',
      required: false,
      placeholder: '例: 1234567',
      helpText: '照合補助用です。不明な場合は空欄で構いません。',
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 3,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions:
      'グリーンサイトの登録証PDF、または登録画面のスクリーンショットをアップロードしてください（最大3枚）。\n' +
      '企業名と登録番号が確認できるものをお願いします。',
  },
}
```

**注意:** `BadgeFormConfig` に `color`, `expiresInDays`, `validation` プロパティは含めない。
- カラーは `src/lib/badges/config.ts` の `BADGE_CONFIGS` で管理（Task 47-3 で定義済み）
- `expiresInDays` と `buildMetadata` は `BadgeTypeConfig` レジストリで管理（下記参照）
- フィールドバリデーションは `validateGreensiteFormData` 関数で実装（`BadgeFormField` に `validation` プロパティは存在しない）

**Greensite メタデータスキーマ（承認時に `company_badges.metadata` に保存）:**

```typescript
interface GreensiteMetadata {
  greensiteCompanyCode?: string  // 任意入力の企業コード
  verificationMethod: 'manual_review'  // 常に手動審査
}
```

**有効期限:** `approveBadgeApplication()` 呼び出し時に `expiresInDays: 365` を指定。

**Admin審査ガイダンス（greensite固有）:**

```typescript
export const GREENSITE_REVIEW_GUIDANCE: ReviewGuidance = {
  title: 'グリーンサイト登録確認バッジ — 審査チェックリスト',
  checkpoints: [
    '登録証PDFまたはスクリーンショットが鮮明で読み取り可能か',
    '書類に表示されている企業名が申請企業と一致するか',
    'グリーンサイト企業コード（入力されている場合）が書類の情報と一致するか',
    '登録証の有効期限が切れていないか（期限が表示されている場合）',
    '画像の加工・改ざんの形跡がないか',
  ],
}
```

### 見送った案

**案 B: グリーンサイト企業コードを必須入力にする**
- 見送り理由: 企業コードが手元にない利用者もいる。必須にすると申請のハードルが上がり、ユーザー離脱の原因になる。任意入力で照合の補助にだけ使う方がUXが良い

**案 C: 独自のAPI/UI構築**
- 見送り理由: Task 47 基盤と重複する。反社チェック（Task 29）のように独立パターンで作ると保守コストが倍増する

## バリデーションルール

| フィールド | ルール |
|---|---|
| greensiteCompanyCode | 任意。`undefined`・`null`・空文字列・空白のみ文字列は trim 後に「未入力」として扱いスキップ。入力時は `/^[0-9]{1,10}$/` にマッチすること。数値型・配列・オブジェクトが渡された場合はバリデーションエラーとする |
| documents | 必須。1〜3ファイル。JPEG/PNG/PDF。各8MB以下。**検証責務は共通申請APIおよびアップロード基盤（Task 47）に属する。config 側の `validateGreensiteFormData` では検証しない** |
| magic bytes | JPEG(FF D8 FF) / PNG(89 50 4E 47) / PDF(%PDF-) を検証。**共通アップロード基盤の責務。未実装の場合は Task 47 側で対応** |

**注意:** `validateGreensiteFormData` は `greensiteCompanyCode` のフォーム値のみを検証する。空白文字列は trim して未入力扱いとし、パターンチェックをスキップする。document 枚数/形式/サイズ/magic bytes は共通申請APIまたはアップロード基盤の責務として分離する。

## 書類管理（Task 47-2 基盤を利用）

グリーンサイト書類アップロードは Task 47-2 の `document-service.ts` をそのまま利用する:

- **保存先:** Supabase Storage `badge-documents` バケット
- **許可MIME:** JPEG, PNG, PDF（`ALLOWED_BADGE_DOCUMENT_TYPES` で定義済み）
- **サイズ上限:** 1ファイル8MB、最大3ファイル
- **アクセス制御:** Admin のみ signed URL（10分有効）で閲覧可能（`getDocumentSignedUrls()`）
- **ライフサイクル:** 承認/差し戻し時に自動削除（`deleteBadgeDocuments()`）
- **孤児クリーンアップ:** 30日超未処理の申請書類は cron で削除（`cleanupOrphanDocuments()`）
- **再申請時:** 旧申請の書類は reject 時に削除済み。新申請で新たにアップロードする

## 重複・再申請ルール

- **同一 company の pending バッジ**: 既存 `pending` バッジがある場合は申請不可（先に差し戻しまたは取り下げが必要）
- **同一 company の verified バッジ**: 既存 `verified` バッジがある場合は「更新申請」として受付可能（承認時に既存バッジの metadata と expires_at を上書き）
- **差し戻し後の再申請**: reject 時に書類削除済み。新しい `badge_application` を作成し、新たに書類をアップロードする

## 影響範囲

### 新規ファイル

| ファイル | 内容 |
|---------|------|
| `src/lib/badges/form-configs/greensite.ts` | Greensite BadgeFormConfig 定義 + バリデーション関数 + 審査ガイダンス + メタデータビルダー |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/lib/badges/form-configs/index.ts` | `BADGE_TYPE_CONFIGS` に greensite エントリ登録（フォーム・有効期限・メタデータビルダー・審査ガイダンスを一元管理） |
| `src/app/admin/badge-applications/[id]/page.tsx` | 審査ガイダンス表示（`BADGE_TYPE_CONFIGS[badgeType]?.reviewGuidance` からチェックリスト取得。Task 51 で汎用ロジック導入済みの場合は変更不要） |

### 変更なし（Task 47 基盤をそのまま利用）

- DB テーブル: `company_badges`, `badge_applications`（変更不要、`badge_type = 'greensite'` は CHECK 制約に含まれる）
- API Routes: `/api/badge-applications`, `/api/admin/badge-applications/*`（変更不要、`badgeType` パラメータで greensite を受け入れ済み）
- Approve API: `BADGE_TYPE_CONFIGS` レジストリから `expiresInDays` / `buildMetadata` を取得（Task 51 で導入済みの汎用パターン）
- UI コンポーネント: `BadgeApplicationForm`, `DocumentUpload`, `BadgeDisplay`（変更不要）
- ストレージ: `badge-documents` バケット（変更不要）
- 通知: テンプレート（変更不要、`{badgeTypeLabel}` プレースホルダーが グリーンサイト登録 に展開される）
- Concept C 設定: `BADGE_CONFIGS.greensite`（Task 47-3 で定義済み）

## 実装ステップ

### Step 0: Task 47 基盤の実装確認（着手前ゲート）

実装開始前に、以下がコード上で動作することを確認する:
- `badge_type = 'greensite'` が `company_badges` / `badge_applications` の CHECK 制約に含まれること
- `POST /api/badge-applications` で `badgeType='greensite'` が受け入れられること
- `BADGE_TYPE_LABELS` に `greensite: 'グリーンサイト登録'` が含まれること
- `BADGE_CONFIGS.greensite` にカラー定義があること
- `BadgeFormConfig` 型定義が存在すること
- `BadgeTypeConfig` インターフェース + `BADGE_TYPE_CONFIGS` レジストリが存在すること（Task 51 で導入）

**検証:** `grep -r "greensite" src/lib/badges/` で関連コードを確認。

**コミットポイント:** なし（確認のみ）

### Step 1: Greensite BadgeFormConfig 定義 + メタデータビルダー

**ファイル:** `src/lib/badges/form-configs/greensite.ts`（新規）

- `GREENSITE_BADGE_FORM_CONFIG` 定数（上記設計方針の通り）
- `GreensiteMetadata` 型定義
- `GREENSITE_REVIEW_GUIDANCE` 定数（審査チェックリスト）
- `validateGreensiteFormData(formData: Record<string, unknown>)` バリデーション関数
  - greensiteCompanyCode: 未入力（undefined/null/空文字/空白のみ）はスキップ。入力時は `/^[0-9]{1,10}$/` にマッチすること
  - 数値型・配列・オブジェクトが渡された場合はバリデーションエラー
- `buildGreensiteMetadata(formData: Record<string, unknown>)` ヘルパー関数（form_data → metadata 変換）

**検証:** 型チェック通過。config の各フィールドが `BadgeFormConfig` インターフェースに適合すること。

**コミットポイント:** Step 1 完了後

### Step 2: フォーム設定レジストリへの登録

**ファイル:** `src/lib/badges/form-configs/index.ts`（変更）

```typescript
import { GREENSITE_BADGE_FORM_CONFIG, buildGreensiteMetadata, GREENSITE_REVIEW_GUIDANCE } from './greensite'

// BADGE_TYPE_CONFIGS に追加
export const BADGE_TYPE_CONFIGS: Partial<Record<NewBadgeType, BadgeTypeConfig>> = {
  // ... 他のバッジタイプ（Task 48-51 で追加済み）
  greensite: {
    formConfig: GREENSITE_BADGE_FORM_CONFIG,
    expiresInDays: 365,
    buildMetadata: buildGreensiteMetadata,
    reviewGuidance: GREENSITE_REVIEW_GUIDANCE,
  },
}
```

これにより `/company/badges/greensite/apply` ページが自動的に greensite フォームを描画し、approve API が `BADGE_TYPE_CONFIGS` から `expiresInDays` / `buildMetadata` を自動取得する。

**検証:** `/company/badges/greensite/apply` にアクセスして greensite 申請フォームが表示されること。

**コミットポイント:** Step 2 完了後

### Step 3: Admin 審査ガイダンス表示

**ファイル:** `src/app/admin/badge-applications/[id]/page.tsx`（変更）

- `BADGE_TYPE_CONFIGS[badgeType]?.reviewGuidance` からチェックリストを取得して表示
- Task 51 で導入済みの汎用レジストリパターンを利用（`badgeType === 'greensite'` の分岐は不要）
- チェックリストは審査アクション（承認/差し戻しボタン）の上部に配置

**注意:** Task 51 で審査ガイダンスの汎用表示ロジックが既に実装済みであれば、Step 2 の `BADGE_TYPE_CONFIGS` 登録のみで自動表示される。その場合、本 Step は検証のみ。

**検証:** greensite 申請の審査詳細ページでチェックリストが表示されること。

**コミットポイント:** Step 3 完了後（変更がある場合のみ）

### Step 4: テスト

**テスト対象:**

1. **ユニットテスト:**
   - `GREENSITE_BADGE_FORM_CONFIG` が `BadgeFormConfig` 型に適合すること
   - `validateGreensiteFormData()`:
     - 有効な企業コード（数字のみ、1-10桁）→ 成功
     - 無効な企業コード（英字混入、11桁以上）→ エラー
     - 未入力（undefined / null / 空文字 / 空白のみ）→ 成功（任意フィールド）
     - 数値型・配列・オブジェクト型が渡された場合 → エラー
   - `buildGreensiteMetadata()`:
     - 企業コードあり → metadata に greensiteCompanyCode が含まれる
     - 企業コードなし → metadata に greensiteCompanyCode が含まれない
     - verificationMethod が 'manual_review' であること
   - `GREENSITE_REVIEW_GUIDANCE` のチェックポイントが空でないこと

2. **統合テスト:**
   - greensite 申請フロー: POST `/api/badge-applications` に `badgeType: 'greensite'`, フォームデータ, 書類 → 正常応答 + `badge_applications` INSERT + `company_badges` status='pending'
   - greensite 承認フロー: POST `/api/admin/badge-applications/[id]/approve` → `company_badges` status='verified', expires_at = NOW() + 365日, metadata に GreensiteMetadata
   - greensite 差し戻しフロー: POST `/api/admin/badge-applications/[id]/reject` → rejection_reason 記録, 書類削除
   - greensite 再申請: 差し戻し後に再度申請が可能なこと
   - 書類削除確認: 承認/差し戻し後に `badge-documents` バケットから書類が削除されていること
   - 重複申請防止: 同一 company に pending バッジがある状態で再申請 → 拒否
   - `BADGE_TYPE_CONFIGS['greensite']` で取得できることの確認

3. **手動検証:**
   - `/company/badges/greensite/apply` ページで greensite フォームが正しく表示されること
   - グリーンサイト企業コード（任意）の入力・非入力の両方で申請が通ること
   - 書類アップロード（JPEG, PNG, PDF）が動作すること
   - Admin 審査詳細ページで greensite チェックリストが表示されること
   - Concept C グリーン濃色でバッジが表示されること

**コミットポイント:** Step 4 完了後 `feat(task52): add greensite badge form config, review guidance, and tests`

---

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| Task 47 基盤が未完了の場合 | 高 | Task 47 の全サブタスク完了を前提条件として明示。未完了の場合は着手しない |
| BadgeFormConfig のインターフェースが変更される | 中 | Task 47 plan のインターフェースに準拠。変更時は追従 |
| 企業コードの桁数が想定と異なる | 低 | バリデーションなしの自由入力としているため（任意入力かつパターンは緩め）、影響小 |
| 書類のアップロード失敗 | 低 | Task 47 の `DocumentUpload` コンポーネントでエラーハンドリング済み |
| Task 51 の BADGE_TYPE_CONFIGS パターンが変更された場合 | 中 | 実装着手時に Task 51 の実装を確認し、パターンに合わせる |

### ロールバック

- greensite 固有ファイルの追加のみで既存コードへの破壊的変更なし
- `git revert` で greensite 関連コミットを取り消すだけで元に戻る
- DB テーブルへの変更なし（Task 47 の CHECK 制約に `'greensite'` は含まれている）

## テスト計画

上記 Step 4 を参照。

## エッジケース

| ケース | 対応 |
|--------|------|
| 同一 company に pending バッジ + 再申請 | 共通申請 API でブロック（先に差し戻しまたは取り下げが必要） |
| 差し戻し後の再申請 | 旧書類は reject 時に削除済み。新しい `badge_application` を作成 |
| ファイルサイズ超過（8MB超） | 共通 `DocumentUpload` コンポーネントでクライアント側チェック + 共通申請 API でサーバー側チェック |
| 不正拡張子（.exe → .pdf にリネーム等） | magic bytes 検証は共通アップロード基盤の責務。未実装の場合は Task 47 で対応 |
| MIME type 偽装 | サーバー側で `acceptedTypes` に含まれない MIME を拒否（共通基盤の責務） |
| 企業コードに全角数字入力 | `validateGreensiteFormData` は `/^[0-9]{1,10}$/` で判定するため全角は弾かれる。将来的に全角→半角正規化を検討 |
| 書類0枚で申請送信 | 共通申請 API で `documentUpload.enabled && documents.length === 0` をチェック |
| verified バッジ保持中の更新申請 | 「更新申請」として受付可能。承認時に既存バッジの metadata と expires_at を上書き |

## 未決事項

1. **企業コードのフォーマット**: グリーンサイトの企業コードが実際に数字のみ・最大10桁かは要確認。実運用時にバリデーションパターンの調整が必要になる可能性あり
2. **Task 47 基盤の実装順序**: 本タスクは Task 47 の 5 サブタスクすべてが完了していることが前提。部分的に実装されている場合、どこまで本タスクを進められるか要判断
3. **年次更新の通知タイミング**: Task 47-3 の cron で期限30日前通知が送られる。greensite 固有の更新手続き案内（「登録証を再アップロードしてください」等）の文言は通知テンプレートのカスタマイズで対応可能（今回は汎用テンプレートで対応）

## レビュー履歴

### 2026-03-17 セルフレビュー（codex-delegate 未使用）

**レビュー観点:** Task 47基盤との整合性、実装ステップの漏れ・矛盾、テスト計画の網羅性、エッジケース考慮、他バッジPlan（48〜51）との設計一貫性

**検出した問題と修正内容:**

| # | 問題 | 修正内容 |
|---|------|---------|
| 1 | `BadgeFormConfig` に `color`, `expiresInDays`, `validation` プロパティが含まれていたが、Task 47-4 の `BadgeFormConfig` インターフェースにはこれらのプロパティが存在しない | config から `color`, `expiresInDays`, `validation` を削除。カラーは `config.ts` の `BADGE_CONFIGS` で管理、`expiresInDays` は `BadgeTypeConfig` で管理、バリデーションは専用関数で実装 |
| 2 | config 変数名が `GREENSITE_BADGE_CONFIG` だったが、Task 51 では `CCUS_BADGE_FORM_CONFIG` のように `_FORM_` を含む命名 | `GREENSITE_BADGE_FORM_CONFIG` にリネーム |
| 3 | `label` プロパティを使用していたが、`BadgeFormConfig` の正しいプロパティ名は `title` | `label` → `title` に修正 |
| 4 | ディレクトリが `src/lib/badges/configs/` だったが、Task 51 では `src/lib/badges/form-configs/` | `form-configs/` に統一 |
| 5 | `BADGE_CONFIGS` マップへの登録と記載していたが、`BADGE_CONFIGS` はディスプレイ用カラー設定（`config.ts`）であり、フォーム設定用の `BADGE_TYPE_CONFIGS` レジストリ（Task 51 導入）への登録が正しい | `BADGE_TYPE_CONFIGS` レジストリパターンに修正。`formConfig`, `expiresInDays`, `buildMetadata`, `reviewGuidance` を一元管理 |
| 6 | Plan ヘッダーに日付・タグ・ステータス・依存が記載されていなかった（Tasks 48-51 には全てある） | ヘッダーにメタデータを追加 |
| 7 | Step 0（Task 47 依存確認）が欠落していた（Tasks 48-51 には全てある） | Step 0 を追加。`BadgeTypeConfig` / `BADGE_TYPE_CONFIGS` の存在確認も含む |
| 8 | Admin 審査ガイダンス（レビューチェックリスト）が欠落していた（Tasks 49-51 には全てある） | `GREENSITE_REVIEW_GUIDANCE` を追加。Step 3 で審査詳細画面への表示を定義 |
| 9 | `GreensiteMetadata` に `verifiedBy` と `applicationId` があったが、これらは `badge_applications.reviewer_admin_id` と `badge_applications.id` で既に記録されており metadata に重複 | `verifiedBy` と `applicationId` を削除。`verificationMethod: 'manual_review'` のみ保持（Task 51 の CCUS パターンに合わせる） |
| 10 | テスト計画が不十分（重複申請防止・差し戻し後再申請・書類削除確認テストが欠落） | 統合テストに重複申請防止・差し戻し後再申請・書類削除確認を追加 |
| 11 | エッジケースの考慮が不足（ファイルサイズ超過、不正拡張子、MIME偽装、全角数字入力、書類0枚、更新申請） | 「エッジケース」セクションを新規追加 |
| 12 | 書類管理セクションが欠落（Task 47-2 基盤の利用方法が明記されていなかった） | 「書類管理」セクションを追加。保存先・アクセス制御・ライフサイクル・再申請時の扱いを明記 |
| 13 | 重複・再申請ルールが欠落 | 「重複・再申請ルール」セクションを追加 |
| 14 | `service.ts` への直接変更（`badgeType === 'greensite'` の分岐追加）を記載していたが、Task 51 の `BADGE_TYPE_CONFIGS` レジストリパターンを使えば approve API 側の変更は不要 | service.ts の変更を影響範囲から削除。`BADGE_TYPE_CONFIGS` レジストリで自動対応 |
| 15 | 関連 plan に Task 47-3（Concept C バッジ表示）と Task 47-5（検索フィルター・通知）が欠落 | 関連 plan テーブルに追加 |
