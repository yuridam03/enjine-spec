# Task 50: 保険加入確認バッジ（厚労省DB検索 + 一人親方証明書目視）

**日付:** 2026-03-17
**親Plan:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**依存:** Task 47 全サブタスク（47-1〜47-5）
**タグ:** badge, insurance, mhlw, nenkin, 社会保険, 労働保険, 一人親方, concept-c
**ステータス:** Plan作成済（codex-delegate plan-reviewer レビュー反映済）

---

## 背景 / 目的

企画書「建設円陣バッジ認証システム商品企画書（改訂版）」に基づき、保険加入確認バッジ（badge_type = `'insurance'`）を実装する。

建設業では社会保険（厚生年金・健康保険）および労働保険（労災・雇用）の加入が法的に義務付けられており、元請けが下請けの保険加入状況を確認することが建設業法で求められている。本バッジは、企業・一人親方の保険加入状況を確認し、信頼性を担保する。

### 確認対象

| 対象 | 保険種別 | 確認方法 | 検証URL |
|------|---------|---------|---------|
| 法人 | 厚生年金保険・健康保険 | 日本年金機構「適用事業所検索」で照合 | https://www2.nenkin.go.jp/do/search_section/ |
| 法人 | 労働保険（労災・雇用） | 厚労省「労働保険適用事業場検索」で照合 | https://chosyu-web.mhlw.go.jp/LIC_D/ |
| 一人親方 | 労災保険（特別加入） | 加入証明書の目視審査 | — |

### Concept C カラー（パープル）

| 要素 | 色 |
|------|-----|
| 背景 | `#f0eaf8` |
| ボーダー | `#cfc0e0` |
| テキスト | `#5a3d80` |
| アイコン | `#7b58a8` |

## 非ゴール（今回やらないこと）

- 厚労省/年金機構サイトのスクレイピングによる完全自動照合（公開APIなし、ToS違反リスク）
- 一人親方の特別加入団体DBとの連携（団体ごとに異なり統一APIなし）
- 保険料納付状況の確認（適用事業所検索では確認不可）
- 健康保険組合（協会けんぽ以外）の個別照合
- Task 47 基盤の実装（別タスク）

## 関連する過去 plan

| Plan | 関連内容 |
|------|---------|
| [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md) | バッジ基盤（company_badges, badge_applications, BadgeFormConfig） |
| [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md) | DBスキーマ・型定義。insurance は CHECK 制約に含まれる |
| [task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md) | 申請API・審査API。本タスクはこれらを再利用する |
| [task47-3_badge-display-expiration.md](./2026-03-16_task47-3_badge-display-expiration.md) | Concept C バッジ表示。insurance のカラー定義済み |
| [task47-4_application-admin-ui.md](./2026-03-16_task47-4_application-admin-ui.md) | BadgeFormConfig・BadgeApplicationForm の共通コンポーネント |
| [task47-5_search-notification-hooks.md](./2026-03-16_task47-5_search-notification-hooks.md) | 検索フィルター・通知テンプレート |

## 前提条件・制約

### 技術的前提

- Task 47 全サブタスク（47-1〜47-5）が実装済みであること
- `company_badges` テーブルに `badge_type = 'insurance'` の行を格納可能
- `badge_applications` テーブルに `badge_type = 'insurance'` の申請を格納可能
- `BadgeFormConfig` インターフェースが実装済み
- `BadgeApplicationForm` 共通コンポーネントが実装済み
- Admin 審査キュー（`/admin/badge-applications`）が実装済み

### 外部システム制約

**公開APIは存在しない。** 日本年金機構「適用事業所検索」および厚労省「労働保険適用事業場検索」はいずれもWebフォームのみ提供。プログラム連携用のREST API/データダウンロードは公開されていない。

- **適用事業所検索（年金機構）**: 事業所名称・所在地・法人番号で検索可能。検索結果に事業所整理記号・名称・所在地・適用年月日等が表示される
- **労働保険適用事業場検索（厚労省）**: 事業主名・法人番号（13桁）で検索可能。検索結果に事業主名・所在地・労働保険加入状況が表示される
- **一人親方**: 特別加入団体が発行する「労災保険加入証明書」で確認。団体ごとにフォーマットが異なる。証明書には労災保険番号・氏名・加入期間が記載される

## 設計方針

### 採用案: Admin補助型照合（Semi-automated verification）

公開APIが存在しないため、**管理者が政府サイトで手動照合する**方式を採用する。ただし、管理者の作業効率を最大化するために以下を実装する:

**法人の場合:**
1. 企業ユーザーが申請フォームに法人番号・事業所情報を入力
2. 管理者の審査画面に**政府検索サイトへの直接リンク**を生成表示（法人番号をパラメータ付与可能な場合はプリセット）
3. 管理者が政府サイトで検索し、適用事業所であることを確認
4. 確認結果を元に承認/差し戻し
5. metadata に確認結果（事業所整理記号、適用年月日、保険種別）を記録

**一人親方の場合:**
1. 一人親方が証明書（画像/PDF）をアップロード + 基本情報を入力
2. 管理者が証明書を目視確認
3. 証明書の記載事項（保険番号、加入期間、特別加入団体名）を確認
4. 承認/差し戻し
5. metadata に確認結果を記録

**将来のAPI対応:**
- 政府がAPIを公開した場合、`InsuranceVerificationService` の `verifyByApi()` メソッドを実装するだけで切り替え可能な設計にする
- 現時点では `verifyByApi()` は `null`（未対応）を返し、常に手動照合フローに遷移

### 見送った案

**案 B: Webスクレイピングによる自動照合**
- 見送り理由:
  1. nenkin.go.jp / mhlw.go.jp の利用規約でスクレイピングが禁止されている可能性が高い
  2. DOM構造の変更で容易に壊れる（保守コスト高）
  3. レート制限・IP制限のリスク
  4. 法的リスク（不正アクセス防止法の抵触可能性）

**案 C: ユーザー自己申告のみ（書類不要）**
- 見送り理由: 虚偽申告を防止できない。建設業法の趣旨に反する

**案 D: 法人も書類アップロードのみ**
- 見送り理由: 政府検索での照合が可能な法人に対して書類を求めるのは過剰。管理者が政府サイトで確認する方が効率的かつ信頼性が高い

## 影響範囲

### 新規ファイル

| ファイル | 概要 |
|---------|------|
| `src/lib/badges/configs/insurance.ts` | 保険バッジの BadgeFormConfig 定義（法人用・一人親方用） |
| `src/lib/badges/insurance-service.ts` | 保険バッジ固有のロジック（照合リンク生成、metadata スキーマ） |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/lib/badges/configs/index.ts` | insurance config のエクスポート追加 |
| `src/app/company/badges/[badgeType]/apply/page.tsx` | insurance 申請時の2パス分岐（法人/一人親方）UI |
| `src/app/admin/badge-applications/[id]/page.tsx` | insurance 審査時の政府検索リンク・照合ガイダンス表示 |

### 変更なし（Task 47 基盤をそのまま利用）

- DB スキーマ（company_badges, badge_applications）— insurance は CHECK 制約に含まれ済み
- 申請 API（POST /api/badge-applications）— badgeType='insurance' で呼ぶだけ
- 審査 API（approve/reject）— そのまま利用
- 通知テンプレート — badgeTypeLabel='保険加入' で展開されるだけ
- 検索フィルター — insurance は badgeTypes[] に含まれるだけ
- Concept C バッジ表示 — config.ts に insurance の色定義済み
- 期限管理 Cron — expires_at 設定で自動管理

## 書類管理（Task 47-2 基盤を利用）

一人親方の証明書アップロードは Task 47-2 の `document-service.ts` をそのまま利用する:

- **保存先:** Supabase Storage `badge-documents` バケット
- **許可MIME:** JPEG, PNG, PDF（`ALLOWED_BADGE_DOCUMENT_TYPES` で定義済み）
- **サイズ上限:** 1ファイル8MB、最大3ファイル
- **アクセス制御:** Admin のみ signed URL（10分有効）で閲覧可能（`getDocumentSignedUrls()`）
- **ライフサイクル:** 承認/差し戻し時に自動削除（`deleteBadgeDocuments()`）
- **孤児クリーンアップ:** 30日超未処理の申請書類は cron で削除（`cleanupOrphanDocuments()`）
- **再申請時:** 旧申請の書類は reject 時に削除済み。新申請で新たにアップロードする

## 入力値バリデーション

| フィールド | ルール | 実装箇所 |
|-----------|--------|---------|
| corporateNumber | 13桁数字 + チェックディジット検証 | `insurance-service.ts` に `validateCorporateNumber()` を追加。Task 48 の NTA バリデーションを参照・共通化可能 |
| laborInsuranceNumber | `XX-X-XX-XXXXXX-XXX` 形式（ハイフン区切り数字） | 入力時は自由入力、表示時に正規化 |
| insuranceNumber（一人親方） | 非空文字列（団体ごとにフォーマットが異なるため厳密な形式検証は不可） | required チェックのみ |
| coveragePeriod（一人親方） | 自由テキスト入力（団体証明書の記載をそのまま転記） | required チェック。Admin が目視で有効期間を確認 |

## Admin 承認時の必須入力・運用ルール

### 法人の承認時

| 入力項目 | 必須 | 説明 |
|---------|------|------|
| verifiedInsuranceTypes | ✅ | 確認した保険種別（pension/health/workers_comp/employment から1つ以上） |
| pensionApplicationDate | 任意 | 年金機構検索で確認した適用年月日 |
| adminNotes | 任意 | 審査メモ（照合結果の補足） |

### 一人親方の承認時

| 入力項目 | 必須 | 説明 |
|---------|------|------|
| verifiedInsuranceTypes | ✅ | `['workers_comp']` 固定 |
| coveragePeriodStart | ✅ | 証明書から読み取った保険期間開始日 |
| coveragePeriodEnd | ✅ | 証明書から読み取った保険期間終了日（`expires_at` 算出に使用） |
| adminNotes | 任意 | 審査メモ |

### expires_at 算出ルール

- **法人:** `INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS`（365日）固定。年次再確認を想定
- **一人親方:** `coveragePeriodEnd` をパースし、その日を `expires_at` に設定。`insurance-service.ts` に `calculateExpiresInDays(coveragePeriodEnd: string): number` を追加

### 政府検索サイト照合時のエッジケース対応

| ケース | Admin の対応 |
|--------|-------------|
| 検索結果 0件 | 法人番号・事業所名を変えて再検索。それでも見つからない場合は差し戻し（理由:「適用事業所として確認できませんでした」） |
| 複数事業所がヒット | 申請の事業所名・所在地と一致するものを選択。一致するものがなければ差し戻し |
| 名称が略称/旧称で不一致 | 所在地・法人番号で同一性を判断可能なら承認。adminNotes に不一致の旨を記録 |
| 社保は確認できたが労保が確認できない（またはその逆） | 確認できた保険種別のみを verifiedInsuranceTypes に記録して承認。部分承認を許容する |
| 政府サイトがメンテナンス中 | 差し戻しではなく申請を under_review のまま保留。サイト復旧後に再審査 |
| 一人親方の証明書が不鮮明/期限切れ | 差し戻し（理由:「証明書が読み取れません」/「有効期限が切れています」） |

## 実装ステップ

### Step 0: Task 47 依存確認

実装開始前に、以下がコード上で動作することを確認する:
- `badge_type = 'insurance'` が `company_badges` / `badge_applications` の CHECK 制約に含まれること
- `POST /api/badge-applications` で `badgeType='insurance'` が受け入れられること
- `BADGE_TYPE_LABELS` に `insurance: '保険加入'` が含まれること
- `BADGE_CONFIGS.insurance` にカラー定義があること

**検証:** `grep -r "insurance" src/lib/badges/` で関連コードを確認。

### Step 1: 保険バッジ BadgeFormConfig 定義

**ファイル:** `src/lib/badges/configs/insurance.ts`（新規）

```typescript
import type { BadgeFormConfig } from '@/types/domain'

/**
 * 保険加入バッジ: 法人用フォーム設定
 * 法人は社会保険（厚生年金+健康保険）と労働保険（労災+雇用）の加入が必須
 * Admin が政府検索サイトで照合する
 */
export const INSURANCE_CORPORATE_CONFIG: BadgeFormConfig = {
  badgeType: 'insurance',
  title: '保険加入バッジの申請（法人）',
  description:
    '社会保険（厚生年金保険・健康保険）および労働保険（労災保険・雇用保険）の' +
    '加入状況を確認します。法人番号と事業所情報を入力してください。' +
    '運営が日本年金機構・厚生労働省の検索システムで照合します。',
  fields: [
    {
      name: 'corporateNumber',
      label: '法人番号（13桁）',
      type: 'text',
      placeholder: '1234567890123',
      required: true,
      helpText: '国税庁の法人番号公表サイトで確認できます',
    },
    {
      name: 'businessName',
      label: '事業所名称（適用事業所名）',
      type: 'text',
      placeholder: '株式会社○○ △△事業所',
      required: true,
      helpText: '年金機構の適用事業所検索で使用する事業所名',
    },
    {
      name: 'businessAddress',
      label: '事業所所在地',
      type: 'text',
      placeholder: '東京都千代田区...',
      required: true,
    },
    {
      name: 'pensionNumber',
      label: '厚生年金保険 事業所整理記号・番号',
      type: 'text',
      placeholder: '例: 01-アイウ 123456',
      required: false,
      helpText: '不明な場合は空欄で構いません。年金事務所発行の通知書に記載されています',
    },
    {
      name: 'laborInsuranceNumber',
      label: '労働保険番号',
      type: 'text',
      placeholder: '例: 13-1-01-123456-000',
      required: false,
      helpText: '不明な場合は空欄で構いません。労働保険概算・確定保険料申告書に記載されています',
    },
  ],
  documentUpload: {
    enabled: false,  // 法人は書類不要（政府検索で照合）
    maxFiles: 0,
    acceptedTypes: [],
    instructions: '',
  },
}

/**
 * 保険加入バッジ: 一人親方用フォーム設定
 * 一人親方は労災保険特別加入の証明書をアップロード
 */
export const INSURANCE_SOLE_PROPRIETOR_CONFIG: BadgeFormConfig = {
  badgeType: 'insurance',
  title: '保険加入バッジの申請（一人親方）',
  description:
    '労災保険特別加入の加入状況を確認します。' +
    '特別加入団体が発行する「労災保険加入証明書」をアップロードしてください。',
  fields: [
    {
      name: 'organizationName',
      label: '特別加入団体名',
      type: 'text',
      placeholder: '例: ○○建設組合',
      required: true,
      helpText: '労災保険に特別加入している団体の名称',
    },
    {
      name: 'insuranceNumber',
      label: '労災保険番号',
      type: 'text',
      placeholder: '加入証明書に記載されている番号',
      required: true,
    },
    {
      name: 'coveragePeriod',
      label: '加入期間',
      type: 'text',
      placeholder: '例: 2026年4月1日〜2027年3月31日',
      required: true,
      helpText: '加入証明書に記載されている保険期間',
    },
  ],
  documentUpload: {
    enabled: true,
    maxFiles: 3,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions:
      '特別加入団体が発行する「労災保険加入証明書」をアップロードしてください。\n' +
      '加入証明書には保険番号・氏名・加入期間が記載されている必要があります。\n' +
      '書類は確認完了後に削除されます。',
  },
}
```

**検証:** `npm run type-check` 通過。

**コミットポイント:** Step 1 完了後

### Step 2: 保険バッジ照合サービス

**ファイル:** `src/lib/badges/insurance-service.ts`（新規）

```typescript
/**
 * 保険バッジ固有のビジネスロジック
 * - Admin 向け照合リンク生成
 * - metadata スキーマ定義
 * - 将来の API 対応用インターフェース
 */

/** 保険バッジ metadata の型定義 */
export interface InsuranceMetadata {
  // 共通
  verificationType: 'corporate' | 'sole_proprietor'
  verifiedInsuranceTypes: InsuranceType[]

  // 法人用
  corporateNumber?: string
  businessName?: string
  pensionApplicationDate?: string    // 厚生年金適用年月日
  pensionOfficeSymbol?: string       // 事業所整理記号
  laborInsuranceNumber?: string

  // 一人親方用
  organizationName?: string          // 特別加入団体名
  insuranceNumber?: string           // 労災保険番号
  coveragePeriodStart?: string       // 保険期間開始
  coveragePeriodEnd?: string         // 保険期間終了
}

export type InsuranceType =
  | 'pension'           // 厚生年金保険
  | 'health'            // 健康保険
  | 'workers_comp'      // 労災保険
  | 'employment'        // 雇用保険

/** Admin 用: 政府検索サイトへの照合リンクを生成 */
export function generateVerificationLinks(formData: Record<string, unknown>): VerificationLink[] {
  const links: VerificationLink[] = []

  // 適用事業所検索（年金機構）— 厚生年金・健康保険
  links.push({
    label: '厚生年金・健康保険 適用事業所検索（日本年金機構）',
    url: 'https://www2.nenkin.go.jp/do/search_section/',
    description: `法人番号「${formData.corporateNumber || ''}」または事業所名「${formData.businessName || ''}」で検索してください`,
    targetInsuranceTypes: ['pension', 'health'],
  })

  // 労働保険適用事業場検索（厚労省）— 労災・雇用保険
  links.push({
    label: '労働保険 適用事業場検索（厚生労働省）',
    url: 'https://chosyu-web.mhlw.go.jp/LIC_D/',
    description: `法人番号「${formData.corporateNumber || ''}」で検索してください`,
    targetInsuranceTypes: ['workers_comp', 'employment'],
  })

  return links
}

export interface VerificationLink {
  label: string
  url: string
  description: string
  targetInsuranceTypes: InsuranceType[]
}

/**
 * 将来の API 対応用
 * 政府が API を公開した場合にここを実装する
 * 現時点では常に null を返す（手動照合フローに遷移）
 */
export async function verifyByApi(
  _corporateNumber: string
): Promise<InsuranceApiResult | null> {
  // TODO: 政府 API が公開されたら実装
  return null
}

export interface InsuranceApiResult {
  found: boolean
  insuranceTypes: InsuranceType[]
  applicationDate?: string
  businessName?: string
}

/** バッジ有効期限のデフォルト（日数） */
export const INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS = 365

/**
 * formData から metadata を構築する
 * 承認時に admin が入力した照合結果と合わせて保存する
 */
export function buildInsuranceMetadata(
  formData: Record<string, unknown>,
  verificationType: 'corporate' | 'sole_proprietor',
  verifiedInsuranceTypes: InsuranceType[]
): InsuranceMetadata {
  if (verificationType === 'corporate') {
    return {
      verificationType,
      verifiedInsuranceTypes,
      corporateNumber: formData.corporateNumber as string | undefined,
      businessName: formData.businessName as string | undefined,
      pensionOfficeSymbol: formData.pensionNumber as string | undefined,
      laborInsuranceNumber: formData.laborInsuranceNumber as string | undefined,
    }
  }
  return {
    verificationType,
    verifiedInsuranceTypes,
    organizationName: formData.organizationName as string | undefined,
    insuranceNumber: formData.insuranceNumber as string | undefined,
    coveragePeriodStart: formData.coveragePeriodStart as string | undefined,
    coveragePeriodEnd: formData.coveragePeriodEnd as string | undefined,
  }
}
```

**検証:** ユニットテスト。`generateVerificationLinks` のリンク生成、`buildInsuranceMetadata` の型安全性。

**コミットポイント:** Step 2 完了後

### Step 3: バッジ設定インデックスに insurance 追加

**ファイル:** `src/lib/badges/configs/index.ts`（変更）

```typescript
// 既存の config エクスポートに追加
export {
  INSURANCE_CORPORATE_CONFIG,
  INSURANCE_SOLE_PROPRIETOR_CONFIG,
} from './insurance'

// BADGE_FORM_CONFIGS マップに追加
// insurance は特殊（法人/一人親方で config が異なる）
// → getInsuranceFormConfig(isSoleProprietor: boolean) ヘルパーを追加
export function getInsuranceFormConfig(isSoleProprietor: boolean): BadgeFormConfig {
  return isSoleProprietor
    ? INSURANCE_SOLE_PROPRIETOR_CONFIG
    : INSURANCE_CORPORATE_CONFIG
}
```

**検証:** `npm run type-check` 通過。

**コミットポイント:** Step 3 完了後

### Step 4: 申請ページの法人/一人親方分岐 UI

**ファイル:** `src/app/company/badges/[badgeType]/apply/page.tsx`（変更）

insurance バッジ申請時のみ、フォーム表示前に「法人」と「一人親方」の選択ステップを追加する。

**分岐方式:** 画面内トグル（useState で管理）。URL分岐や企業属性による自動判定は行わない。理由: companies テーブルに法人種別カラムが存在せず、同一企業アカウントで法人/一人親方のどちらでも申請可能にする必要があるため。

```typescript
// badgeType === 'insurance' の場合のみ表示する選択UI
// useState<'select' | 'corporate' | 'sole_proprietor'>('select') で3状態管理
// 選択結果に応じて getInsuranceFormConfig(isSoleProprietor) で config を取得
// 他のバッジタイプは既存の動作に影響なし
// formData に verificationType: 'corporate' | 'sole_proprietor' を自動付与

// UI: 2つのカードボタン（select 状態のとき表示）
// [法人として申請] — 社会保険・労働保険の適用事業所として確認
// [一人親方として申請] — 労災保険特別加入の証明書を提出
// 選択後は [← 戻る] リンクで select 状態に戻れるようにする
```

**検証:** 分岐UIの表示テスト。選択後にフォームが正しく切り替わること。「戻る」で選択画面に戻れること。

**コミットポイント:** Step 4 完了後

### Step 5: Admin 審査画面の保険バッジ固有表示

**ファイル:** `src/app/admin/badge-applications/[id]/page.tsx`（変更）

insurance バッジの申請詳細画面に以下を追加:

```typescript
// badge_type === 'insurance' の場合に表示する追加セクション

// 1. 照合方法の表示
// formData.verificationType に応じて:
//   - corporate: 「法人（政府検索で照合）」ラベル表示
//   - sole_proprietor: 「一人親方（証明書目視）」ラベル表示

// 2. 法人の場合: 政府検索リンクセクション
// generateVerificationLinks(application.formData) で生成したリンクを表示
// 各リンクは新しいタブで開く（target="_blank" rel="noopener noreferrer"）
// リンクの横に検索ガイダンス表示 + 法人番号コピーボタン
// ※ 年金機構・厚労省サイトともに URL パラメータでのプリセット不可（Webフォームのみ）
//   → 法人番号・事業所名をワンクリックでクリップボードにコピーできるボタンを設置

// 3. 一人親方の場合: 証明書プレビューセクション
// GET /api/admin/badge-applications/[id]/documents で signed URL を取得
// 画像はインライン表示、PDF はリンク（新タブで開く）

// 4. 照合チェックリスト（法人用）— UI表示のみ、保存はしない
// □ 厚生年金保険・健康保険に適用事業所として登録されている
// □ 労働保険に適用事業場として登録されている
// □ 事業所名・所在地が申請内容と一致する（略称・旧称の場合は所在地で判断）

// 5. 照合チェックリスト（一人親方用）— UI表示のみ
// □ 加入証明書に記載の保険番号が申請フォームの番号と一致する
// □ 加入期間が有効期限内である
// □ 特別加入団体名が記載されている
// □ 証明書が鮮明で読み取り可能である

// 6. 承認時の metadata 入力フォーム（承認ボタン押下時に送信）
// 法人:
//   - verifiedInsuranceTypes: チェックボックス（厚年/健保/労災/雇用）※1つ以上必須
//   - pensionApplicationDate: 日付入力（任意）
//   - adminNotes: テキストエリア（任意）
// 一人親方:
//   - coveragePeriodStart: 日付入力（必須）
//   - coveragePeriodEnd: 日付入力（必須）→ expires_at 自動算出
//   - adminNotes: テキストエリア（任意）

// 7. 差し戻し理由テンプレート（rejectionReason に使用）
// プルダウンで選択 + 自由記述
// テンプレート例:
//   - 「適用事業所として確認できませんでした」
//   - 「証明書が読み取れません。鮮明な画像を再アップロードしてください」
//   - 「加入証明書の有効期限が切れています」
//   - 「申請内容と証明書の記載が一致しません」
```

**検証:** 法人/一人親方それぞれの表示テスト。リンク・コピーボタン・証明書プレビューが正しく動作すること。承認フォームの必須項目バリデーションが機能すること。

**コミットポイント:** Step 5 完了後

### Step 6: テスト + セルフレビュー

**テスト対象:**

```typescript
// ユニットテスト
// - INSURANCE_CORPORATE_CONFIG: 全フィールドが定義されていること
// - INSURANCE_SOLE_PROPRIETOR_CONFIG: documentUpload.enabled が true であること
// - generateVerificationLinks: 法人番号を含むリンクが2件生成されること
// - buildInsuranceMetadata: corporate/sole_proprietor 両パターンの型安全性
// - getInsuranceFormConfig: 分岐が正しいこと
// - INSURANCE_BADGE_DEFAULT_EXPIRES_DAYS: 365

// 統合テスト
// - POST /api/badge-applications (badgeType='insurance', corporate): 正常系
// - POST /api/badge-applications (badgeType='insurance', sole_proprietor + documents): 正常系
// - Admin approve with insurance metadata: metadata が company_badges に保存されること
```

**セルフレビューループ:** Step 1-5 → lint → type-check → test → diff 読み → codex-delegate code-reviewer

**コミットポイント:** `feat(task50): add insurance badge form configs, verification service, and admin review enhancements`

---

## metadata スキーマ（company_badges.metadata JSONB）

### 法人の場合

```json
{
  "verificationType": "corporate",
  "verifiedInsuranceTypes": ["pension", "health", "workers_comp", "employment"],
  "corporateNumber": "1234567890123",
  "businessName": "株式会社○○",
  "pensionApplicationDate": "2020-04-01",
  "pensionOfficeSymbol": "01-アイウ",
  "laborInsuranceNumber": "13-1-01-123456-000"
}
```

### 一人親方の場合

```json
{
  "verificationType": "sole_proprietor",
  "verifiedInsuranceTypes": ["workers_comp"],
  "organizationName": "○○建設組合",
  "insuranceNumber": "12345678",
  "coveragePeriodStart": "2026-04-01",
  "coveragePeriodEnd": "2027-03-31"
}
```

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| 政府検索サイトのURL/UI変更 | 中 | 照合リンクURLを定数で一元管理。変更時は定数1箇所の修正で対応 |
| 法人番号の入力ミスで照合不一致 | 低 | 管理者が企業情報（社名・住所）と突合できるガイダンスを表示 |
| 一人親方の証明書偽造 | 低 | 証明書の記載事項チェックリストで管理者を支援。疑わしい場合は差し戻し |
| Task 47 基盤の未実装 | 高 | 本タスクの実装開始は Task 47 完了後。依存関係を明確にしたステップ順序 |

### ロールバック

- insurance 固有のファイル削除のみ（`configs/insurance.ts`, `insurance-service.ts`）
- `configs/index.ts` の insurance エクスポート削除
- 申請ページ・Admin ページの insurance 分岐コード削除
- DB スキーマ変更なし → 安全

## テスト計画

### ユニットテスト

| テスト | 検証内容 |
|--------|---------|
| `INSURANCE_CORPORATE_CONFIG` | fields が5件、documentUpload.enabled が false |
| `INSURANCE_SOLE_PROPRIETOR_CONFIG` | fields が3件、documentUpload.enabled が true、maxFiles が3 |
| `generateVerificationLinks` | 2件のリンク生成（年金機構 + 厚労省） |
| `buildInsuranceMetadata('corporate')` | 法人用 metadata が型安全に構築される |
| `buildInsuranceMetadata('sole_proprietor')` | 一人親方用 metadata が型安全に構築される |
| `getInsuranceFormConfig(false)` | CORPORATE_CONFIG を返す |
| `getInsuranceFormConfig(true)` | SOLE_PROPRIETOR_CONFIG を返す |

### 統合テスト

| テスト | 検証内容 |
|--------|---------|
| 法人申請フロー | POST /api/badge-applications → formData に verificationType='corporate' → company_badges.status='pending' |
| 一人親方申請フロー | POST (with documents) → badge-documents にアップロード → formData に verificationType='sole_proprietor' → pending |
| Admin 承認（法人） | approve with verifiedInsuranceTypes → company_badges.status='verified' + expires_at=365日後 + metadata |
| Admin 承認（一人親方） | approve with coveragePeriodEnd → verified + expires_at=coveragePeriodEnd + 書類削除 + metadata |
| Admin 差し戻し | reject → none + 書類削除 + 差し戻し理由 |
| 再申請 | 差し戻し後に再度 POST → 新しい application 作成、旧書類は削除済み |
| validateCorporateNumber | 13桁数字 + チェックディジット正常/異常 |

### 手動検証

- 申請ページで法人/一人親方の選択UIが表示されること
- Admin ページで照合リンクが新しいタブで開くこと
- 照合チェックリストが badge_type='insurance' のときのみ表示されること
- 他のバッジタイプの申請・審査に影響がないこと

## codex-delegate レビュー結果と対応

### レビュー実施: 2026-03-17（plan-reviewer）

**Verdict:** INCOMPLETE → 指摘反映後 PASS相当

**注記:** codex-delegate にはコンテキスト制限でPlanの前半（Step 1途中まで）しか渡らなかった。metadata スキーマ・テスト計画・expires_at ルールは元Plan後半に記載済みだったが、以下の正当な指摘を反映した。

### 反映した指摘

| # | 指摘 | 対応 |
|---|------|------|
| 1 | 証明書アップロードの保存先・アクセス制御・プレビュー方法が未定義 | 「書類管理」セクションを追加。Task 47-2 の document-service.ts をそのまま利用する旨を明記 |
| 2 | 入力値バリデーション/正規化の実装ステップがない | 「入力値バリデーション」セクションを追加。法人番号チェックディジット検証を含む |
| 3 | Admin 承認時の必須入力条件が未定義 | 「Admin 承認時の必須入力・運用ルール」セクションを追加。法人/一人親方別の必須項目を表形式で定義 |
| 4 | expires_at の決定ルールが不明確 | 同セクションに算出ルールを明記（法人:365日、一人親方:coveragePeriodEnd） |
| 5 | 政府サイト照合失敗時の運用が未定義 | エッジケース対応表を追加（0件、複数ヒット、名称不一致、サイト障害等） |
| 6 | 「2パス分岐」のUI方式が曖昧 | Step 4 に画面内トグル（useState 3状態管理）と理由を明記 |
| 7 | 政府検索リンクのプリセット可否が未検証 | Step 5 にプリセット不可と明記。コピーボタン方式に変更 |
| 8 | Step 0（Task 47 依存確認）がない | Step 0 を追加 |
| 9 | 差し戻し理由テンプレートがない | Step 5 に差し戻し理由プルダウンテンプレートを追加 |
| 10 | 再申請時の旧ファイル/metadata の扱い | 書類管理セクションとテスト計画に追記 |

### 反映不要（元Plan後半に記載済み）

- metadata スキーマ定義 → 「metadata スキーマ」セクションで JSON 例付きで定義済み
- テスト計画 → 「テスト計画」セクションにユニット/統合/手動を記載済み
- Config を別定数で持つ設計 → Step 1 で `INSURANCE_CORPORATE_CONFIG` / `INSURANCE_SOLE_PROPRIETOR_CONFIG` として定義済み
- documentUpload 設定 → Step 1 の config で法人:disabled / 一人親方:enabled を明記済み

## 未決事項

1. **複数事業所を持つ法人の扱い**: 初期実装は代表事業所1つの確認で足りるものとする。複数事業所対応は将来検討
2. **法人番号バリデーションの共通化**: Task 48（法人確認バッジ）で NTA API 用に実装する `validateCorporateNumber()` と共通化できる可能性がある。実装時に確認
