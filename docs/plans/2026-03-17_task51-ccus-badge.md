# Task 51: CCUS登録確認バッジ（カード写真/スクショ目視審査）

**日付:** 2026-03-17
**親タスク:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**依存:** Task 47（全サブタスク 47-1〜47-5）
**タグ:** badge, ccus, manual-review, document-upload, concept-c
**ステータス:** 実装完了（2026-03-17）

---

## 背景 / 目的

建設キャリアアップシステム（CCUS）は公開APIを提供していないため、バッジ認証は完全手動審査となる。企業がCCUS技能者カードの写真または事業者登録画面のスクリーンショットをアップロードし、運営スタッフが目視でカード番号・事業者名を確認して承認する。

Task 47 で構築されたバッジ申請・審査基盤（`company_badges`, `badge_applications`, `BadgeFormConfig`, 共通フォーム・Admin審査UI）の上に、CCUS固有の設定・バリデーション・審査ガイダンスを追加する。

### CCUSバッジの特徴

- **確認方法**: カード写真 or 事業者登録画面スクリーンショットの目視審査（API連携なし）
- **badge_type**: `'ccus'`
- **Concept Cカラー**: シアン（bg: `#e8f4f8`, border: `#b0d4e0`, text: `#2d6070`, icon: `#4890a8`）
- **有効期限**: 1年（365日）、年次更新
- **書類**: 審査完了後に即削除（企画書の個人情報保護方針）

## 非ゴール（今回やらないこと）

- CCUS APIとの自動連携（公開APIが存在しない）
- 技能者個人単位のCCUS確認（企業単位のみ）
- CCUSカード番号のOCR/自動読み取り
- Task 47 基盤の変更（基盤はそのまま使う）
- 他バッジタイプ（法人確認、建設業許可、保険、グリーンサイト）の実装

## 関連する過去 plan

| Plan | 関連内容 |
|------|---------|
| [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md) | 親Plan。共通基盤の全体設計 |
| [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md) | DBスキーマ・型定義。`company_badges`, `badge_applications` テーブル |
| [task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md) | 申請API・Admin審査API。`createBadgeApplication`, `approveBadgeApplication` |
| [task47-3_badge-display-expiration.md](./2026-03-16_task47-3_badge-display-expiration.md) | Concept Cバッジ表示。CCUS色定義済み |
| [task47-4_application-admin-ui.md](./2026-03-16_task47-4_application-admin-ui.md) | 共通フォームUI・Admin審査キューUI。`BadgeFormConfig`, `BadgeApplicationForm` |
| [task47-5_search-notification-hooks.md](./2026-03-16_task47-5_search-notification-hooks.md) | 検索フィルター・通知。CCUSフィルター含む |

## 前提条件・制約

### Task 47 基盤（全て完了済みであること）

- `company_badges` テーブル（`badge_type = 'ccus'` 対応済み）
- `badge_applications` テーブル（`badge_type = 'ccus'` 対応済み）
- `badge-documents` ストレージバケット
- `BadgeFormConfig` インターフェース + `BadgeApplicationForm` 共通コンポーネント
- `DocumentUpload` コンポーネント
- `/company/badges/[badgeType]/apply` ページ（BadgeFormConfig を受け取って描画）
- `/admin/badge-applications` 審査キューUI
- `/admin/badge-applications/[id]` 審査詳細UI
- `createBadgeApplication()` / `approveBadgeApplication()` / `rejectBadgeApplication()` サービス関数
- 通知テンプレート（`badge_application_submitted`, `badge_application_approved`, `badge_application_rejected`）
- Concept C バッジ設定（`BADGE_CONFIGS.ccus` に色定義済み）

### 技術制約

- CCUS事業者IDのフォーマットバリデーションは不要（任意入力、照合補助用途のため）
- 書類は最大3枚（カード表面・裏面・事業者登録画面のスクショ等を想定）
- 書類形式: JPEG, PNG, PDF（既存の `ALLOWED_BADGE_DOCUMENT_TYPES` と同じ）
- 書類サイズ: 各最大8MB（既存制限と同じ）

## 設計方針

### 採用案: Task 47 基盤をそのまま活用し、CCUS固有設定のみ追加

Task 47 の共通フォーム基盤は「`BadgeFormConfig` を定義するだけで新しいバッジ申請フォームが動く」設計になっている。CCUS バッジはこの設計を最大限活用し、CCUS 固有の設定定義のみを実装する。

**CCUS BadgeFormConfig:**

```typescript
export const CCUS_BADGE_FORM_CONFIG: BadgeFormConfig = {
  badgeType: 'ccus',
  title: 'CCUS登録確認バッジの申請',
  description:
    '建設キャリアアップシステム（CCUS）に登録済みであることを確認するバッジです。' +
    'CCUS技能者カードの写真、または事業者登録画面のスクリーンショットをアップロードしてください。',
  fields: [
    {
      name: 'ccusBusinessId',
      label: 'CCUS事業者ID',
      type: 'text',
      placeholder: '例: 12345678901234',
      required: false,
      helpText: '事業者IDがわかる場合は入力してください。審査の照合に使用します。入力は任意です。',
    },
    {
      name: 'documentType',
      label: '提出書類の種類',
      type: 'select',
      required: true,
      options: [
        { value: 'card_photo', label: 'CCUS技能者カードの写真' },
        { value: 'registration_screenshot', label: '事業者登録画面のスクリーンショット' },
        { value: 'both', label: '両方' },
      ],
      helpText: 'アップロードする書類の種類を選択してください。',
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 3,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions:
      '以下のいずれかをアップロードしてください（最大3枚）:\n' +
      '• CCUS技能者カードの写真（表面・裏面）\n' +
      '• CCUS事業者登録画面のスクリーンショット\n\n' +
      'カード番号と事業者名が鮮明に読み取れるようにしてください。',
  },
}
```

**CCUS メタデータスキーマ（承認時に `company_badges.metadata` に保存）:**

```typescript
interface CcusBadgeMetadata {
  ccusBusinessId?: string   // フォームで入力された事業者ID（任意）
  documentType: 'card_photo' | 'registration_screenshot' | 'both'
  verificationMethod: 'manual_review'  // 常に手動審査
}
```

**有効期限:** `approveBadgeApplication()` 呼び出し時に `expiresInDays: 365` を指定。

**Admin審査ガイダンス（CCUS固有）:**

```typescript
export const CCUS_REVIEW_GUIDANCE = {
  title: 'CCUS登録確認バッジ — 審査チェックリスト',
  checkpoints: [
    'カード写真またはスクショが鮮明で読み取り可能か',
    'カードまたは画面に表示されている事業者名が申請企業と一致するか',
    'CCUS事業者ID（入力されている場合）がカード/画面の情報と一致するか',
    'カードの有効期限が切れていないか（期限が表示されている場合）',
    '画像の加工・改ざんの形跡がないか',
  ],
}
```

### 見送った案

**案 B: CCUS事業者IDを必須入力にする**
- 見送り理由: CCUSカードの写真があれば事業者IDは画像から読み取れる。ID入力を必須にすると申請のハードルが上がり、ユーザー離脱の原因になる。任意入力で照合の補助にだけ使う方がUXが良い

**案 C: 書類種類ごとにフォームを分ける（カード用フォーム / スクショ用フォーム）**
- 見送り理由: 書類の種類が違っても審査フローは同じ（目視確認）。フォームを分けるメリットがなく、共通フォーム1つで十分

**案 D: CCUS事業者IDのフォーマットバリデーションを入れる**
- 見送り理由: CCUSの事業者ID体系の公式仕様が不明。不正なバリデーションルールでユーザーの正しいIDを弾くリスクがある。バリデーションなしの自由入力とし、審査時に目視で照合する

## 影響範囲

### 新規ファイル

| ファイル | 内容 |
|---------|------|
| `src/lib/badges/form-configs/ccus.ts` | CCUS BadgeFormConfig 定義 + 審査ガイダンス + メタデータ型 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/lib/badges/form-configs/index.ts` | `BadgeTypeConfig` インターフェース定義 + CCUS エントリ登録（フォーム・有効期限・メタデータビルダー・審査ガイダンスを一元管理） |
| `src/app/admin/badge-applications/[id]/page.tsx` | 審査ガイダンス表示（`BADGE_TYPE_CONFIGS[badgeType]?.reviewGuidance` からチェックリスト取得） |
| `src/app/api/admin/badge-applications/[id]/approve/route.ts` | `BADGE_TYPE_CONFIGS` からの `expiresInDays` / `buildMetadata` 取得（レジストリ参照、分岐なし） |

### 変更なし（Task 47 基盤をそのまま利用）

- DB テーブル: `company_badges`, `badge_applications`（変更不要、`badge_type = 'ccus'` は CHECK 制約に含まれる）
- API Routes: `/api/badge-applications`, `/api/admin/badge-applications/*`（変更不要、`badgeType` パラメータで CCUS を受け入れ済み）
- UI コンポーネント: `BadgeApplicationForm`, `DocumentUpload`, `BadgeDisplay`（変更不要）
- ストレージ: `badge-documents` バケット（変更不要）
- 通知: テンプレート（変更不要、`{badgeTypeLabel}` プレースホルダーが CCUS登録 に展開される）
- Concept C 設定: `BADGE_CONFIGS.ccus`（Task 47-3 で定義済み）

## 実装ステップ

### Step 1: CCUS BadgeFormConfig 定義

**ファイル:** `src/lib/badges/form-configs/ccus.ts`（新規）

- `CCUS_BADGE_FORM_CONFIG` 定数（上記設計方針の通り）
- `CcusBadgeMetadata` 型定義
- `CCUS_REVIEW_GUIDANCE` 定数（審査チェックリスト）
- `buildCcusMetadata(formData)` ヘルパー関数（form_data → metadata 変換）

**検証:** 型チェック通過。config の各フィールドが `BadgeFormConfig` インターフェースに適合すること。

**コミットポイント:** Step 1 完了後

### Step 2: フォーム設定レジストリへの登録

**ファイル:** `src/lib/badges/form-configs/index.ts`（変更）

```typescript
import { CCUS_BADGE_FORM_CONFIG } from './ccus'

// BADGE_FORM_CONFIGS マップに追加
export const BADGE_FORM_CONFIGS: Partial<Record<NewBadgeType, BadgeFormConfig>> = {
  // ... 他のバッジタイプ（Task 48-50 で追加）
  ccus: CCUS_BADGE_FORM_CONFIG,
}
```

これにより `/company/badges/ccus/apply` ページが自動的に CCUS フォームを描画する。

**検証:** `/company/badges/ccus/apply` にアクセスして CCUS 申請フォームが表示されること。

**コミットポイント:** Step 2 完了後

### Step 3: Admin 審査ガイダンス表示

**ファイル:** `src/app/admin/badge-applications/[id]/page.tsx`（変更）

- `badgeType === 'ccus'` の場合、審査詳細ページに `CCUS_REVIEW_GUIDANCE` のチェックリストを表示
- チェックリストは審査アクション（承認/差し戻しボタン）の上部に配置
- 汎用的な仕組み: `REVIEW_GUIDANCE` レジストリを作り、`badgeType` で引く形にする（他バッジタイプでも再利用可能）

```typescript
// 審査ガイダンスレジストリ（汎用）
import { CCUS_REVIEW_GUIDANCE } from '@/lib/badges/form-configs/ccus'

const REVIEW_GUIDANCE: Partial<Record<NewBadgeType, ReviewGuidance>> = {
  ccus: CCUS_REVIEW_GUIDANCE,
}
```

**検証:** CCUS 申請の審査詳細ページでチェックリストが表示されること。

**コミットポイント:** Step 3 完了後

### Step 4: バッジタイプ別承認設定レジストリ + CCUS 登録

**ファイル:** `src/lib/badges/form-configs/index.ts`（変更）

approve API がバッジタイプごとの `if/switch` 分岐で肥大化しないよう、フォーム設定レジストリに承認時パラメータも含める。

```typescript
export interface BadgeTypeConfig {
  formConfig: BadgeFormConfig
  expiresInDays: number | null      // null = 無期限
  buildMetadata?: (formData: Record<string, unknown>) => Record<string, unknown>
  reviewGuidance?: ReviewGuidance
}

export const BADGE_TYPE_CONFIGS: Partial<Record<NewBadgeType, BadgeTypeConfig>> = {
  ccus: {
    formConfig: CCUS_BADGE_FORM_CONFIG,
    expiresInDays: 365,
    buildMetadata: buildCcusMetadata,
    reviewGuidance: CCUS_REVIEW_GUIDANCE,
  },
  // ... 他バッジタイプは Task 48-50, 52 で追加
}
```

**ファイル:** `src/app/api/admin/badge-applications/[id]/approve/route.ts`（変更）

```typescript
// approve API 内（レジストリから設定を取得、分岐なし）
const typeConfig = BADGE_TYPE_CONFIGS[application.badge_type]
const expiresInDays = typeConfig?.expiresInDays ?? undefined
const metadata = typeConfig?.buildMetadata?.(application.form_data) ?? undefined
```

この設計により、後続タスク（Task 48-50, 52）は `BADGE_TYPE_CONFIGS` にエントリを追加するだけで承認時パラメータが自動適用される。approve API 自体の変更は不要。

**検証:** CCUS 承認後、`company_badges` レコードに `expires_at`（365日後）と `metadata`（ccusBusinessId, documentType, verificationMethod）が正しく設定されること。未登録の badgeType では `expiresInDays` / `metadata` が undefined（デフォルト動作）となること。

**コミットポイント:** Step 4 完了後

### Step 5: テスト

**テスト対象:**

1. **ユニットテスト:**
   - `CCUS_BADGE_FORM_CONFIG` が `BadgeFormConfig` 型に適合すること
   - `buildCcusMetadata()` の変換ロジック（ccusBusinessId あり/なし、各 documentType）
   - `CCUS_REVIEW_GUIDANCE` のチェックポイントが空でないこと

2. **統合テスト:**
   - CCUS 申請フロー: POST `/api/badge-applications` に `badgeType: 'ccus'`, フォームデータ, 書類 → 正常応答 + `badge_applications` INSERT + `company_badges` status='pending'
   - CCUS 承認フロー: POST `/api/admin/badge-applications/[id]/approve` → `company_badges` status='verified', expires_at = NOW() + 365日, metadata に CcusBadgeMetadata
   - CCUS 差し戻しフロー: POST `/api/admin/badge-applications/[id]/reject` → rejection_reason 記録, 書類削除
   - CCUS 再申請: 差し戻し後に再度申請が可能なこと
   - 書類削除確認: 承認/差し戻し後に `badge-documents` バケットから書類が削除されていること

3. **手動検証:**
   - `/company/badges/ccus/apply` ページで CCUS フォームが正しく表示されること
   - CCUS事業者ID（任意）の入力・非入力の両方で申請が通ること
   - 書類アップロード（JPEG, PNG, PDF）が動作すること
   - Admin 審査詳細ページで CCUS チェックリストが表示されること
   - Concept C シアン色でバッジが表示されること

**コミットポイント:** Step 5 完了後 `feat(task51): add CCUS badge form config, review guidance, and tests`

---

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| Task 47 基盤が未完了の場合 | 高 | Task 47 の全サブタスク完了を前提条件として明示。未完了の場合は着手しない |
| CCUS事業者IDの体系変更 | 低 | バリデーションなしの自由入力としているため、体系変更の影響を受けない |
| 書類のアップロード失敗 | 低 | Task 47 の `DocumentUpload` コンポーネントでエラーハンドリング済み |
| CCUS事業者IDが不正確（typo等） | 低 | 任意入力かつ照合補助用途のため、不正確でも審査は書類ベースで問題なし |

### ロールバック

- CCUS 固有ファイルの追加のみで既存コードへの破壊的変更なし
- `git revert` で CCUS 関連コミットを取り消すだけで元に戻る
- DB テーブルへの変更なし（Task 47 の CHECK 制約に `'ccus'` は含まれている）

## テスト計画

上記 Step 5 を参照。

## 未決事項

1. **CCUS事業者IDの桁数制限**: 現時点で公式な桁数仕様が不明。テキスト入力のまま制限を設けない。将来CCUSの仕様が判明した場合にバリデーション追加を検討
2. **カード写真の撮影ガイダンス**: アップロード指示文で「鮮明に読み取れるようにしてください」と記載。撮影のコツ（反射を避ける、水平に撮る等）を将来追加する余地あり
3. **年次更新の通知タイミング**: Task 47-3 の cron で期限30日前通知が送られる。CCUS固有の更新手続き案内（「カードを更新して再アップロードしてください」等）の文言は通知テンプレートのカスタマイズで対応可能（今回は汎用テンプレートで対応）

---

## 実装レビュー（2026-03-17）

### 実装結果

Plan の設計方針に沿って実装完了。以下のファイル構成に適応：

- Plan では `src/lib/badges/form-configs/ccus.ts`（ディレクトリ構成）としていたが、実際のコードベースは `src/lib/badges/ccus-config.ts`（フラットファイル構成）。既存パターンに合わせて実装。
- `BadgeTypeConfig` レジストリを `form-configs.ts` に追加。approve API がレジストリから expiresInDays / buildMetadata をフォールバック取得する設計。

### 変更ファイル

| ファイル | 種類 | 内容 |
|---------|------|------|
| `src/lib/badges/ccus-config.ts` | 新規 | CCUS フォーム設定、メタデータ型、審査ガイダンス、差し戻しプリセット、buildCcusMetadata |
| `src/lib/badges/ccus-config.test.ts` | 新規 | CCUS 設定の単体テスト（15テスト） |
| `src/components/admin/badges/CcusReview.tsx` | 新規 | CCUS 審査 UI（チェックリスト、承認/差し戻し） |
| `src/lib/badges/form-configs.ts` | 変更 | CCUS 設定をインポート、BadgeTypeConfig レジストリ追加 |
| `src/app/admin/badge-applications/[id]/page.tsx` | 変更 | CcusReview コンポーネント統合 |
| `src/app/api/admin/badge-applications/[id]/approve/route.ts` | 変更 | BADGE_TYPE_CONFIGS レジストリ参照追加 |

### 検証結果

- 型チェック: 変更ファイルでエラーなし
- テスト: 91/91 全通過（CCUS 15テスト含む）
- lint: クリーン
- diff 確認: スコープ内、デバッグコードなし
