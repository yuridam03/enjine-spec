# Task 49: 建設業許可確認バッジ（国交省 MLIT 照合）

**日付:** 2026-03-17
**親タスク:** 49. 建設業許可確認バッジ
**タグ:** badge, construction-license, mlit, ceic, verification, concept-c
**ステータス:** Plan作成済（codex-delegate レビュー反映済）

---

## 背景 / 目的

企画書「建設円陣バッジ認証システム商品企画書（改訂版）」に基づき、建設業許可番号を照合して `construction_license` バッジを付与する機能を実装する。

Task 47 で構築されるバッジ基盤（`company_badges`, `badge_applications`, `BadgeFormConfig`）に依存し、`badge_type = 'construction_license'` として実装する。Concept C カラーはアンバー（背景 `#f5f0e8` / ボーダー `#ddd0b0`）。

### CEIC API 調査結果

**公式APIは存在しない。** 当初想定していた CEIC（`ceic.e-bisc.go.jp`）は建設業許可の照合APIを公開していない。関連する国交省システムは以下の通り：

| システム | URL | 内容 |
|----------|-----|------|
| MLIT 建設業者検索 | `etsuran2.mlit.go.jp/TAKKEN/` | 全国の許可業者を検索（Webフォーム、API無し） |
| JCIP 電子閲覧 | `prod-internet.jcip.mlit.go.jp/Client/` | 電子申請書類の閲覧（JCIP経由の申請のみ） |
| CIIC 経審結果公表 | `www7.ciic.or.jp/` | 経営事項審査結果の公開 |

いずれもプログラマティックなアクセス手段（REST/SOAP API）を提供しておらず、JCIP は利用規約で大規模アクセスを禁止している。

### 採用する照合方式

**「構造化入力 + フォーマット検証 + 手動審査」のハイブリッド方式**を採用する。

1. 企業ユーザーが許可番号を構造化フォームで入力（許可権者・種別・年度・番号）
2. フォーマットバリデーション（正規表現 + 大臣知事コード照合）
3. 管理者が MLIT 検索システム（`etsuran2.mlit.go.jp`）で手動照合
4. 照合成功 → `company_badges.status = 'verified'`、metadata に許可情報を保存
5. 許可有効期限（5年）を `expires_at` に設定

将来的に MLIT が API を公開した場合、Step 3 を自動化に置き換え可能な設計とする。

## 非ゴール（今回やらないこと）

- MLIT 検索システムのWebスクレイピング（利用規約リスク、データ更新遅延1ヶ月）
- 経営事項審査（経審）スコアの取得・表示
- 許可番号の自動更新（更新通知のみ実装、再申請は手動）
- 他バッジタイプ（corporate, insurance, ccus, greensite）の実装
- バッジ基盤そのものの構築（Task 47 の責務）

## 関連する過去 plan

| Plan | 関連内容 |
|------|---------|
| [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md) | 親Plan。company_badges/badge_applications テーブル、BadgeFormConfig、審査ワークフロー |
| [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md) | DB スキーマ。CompanyBadge, BadgeApplication 型定義、cbdg/bapp prefix |
| [task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md) | API 設計。申請POST、管理者承認/差し戻し、統一バッジビューサービス |
| [task47-3_badge-display-expiration.md](./2026-03-16_task47-3_badge-display-expiration.md) | Concept C バッジ表示、期限管理 Cron |
| [task47-4_application-admin-ui.md](./2026-03-16_task47-4_application-admin-ui.md) | 申請フォーム UI、Admin 審査キュー UI |

## 前提条件・制約

### Task 47 への依存（全サブタスク完了が前提）

- `company_badges` テーブル（`badge_type = 'construction_license'` を格納）
- `badge_applications` テーブル（申請・審査履歴）
- `badge-documents` ストレージバケット
- `BadgeFormConfig` インターフェース + 共通フォームコンポーネント
- 統一バッジビューサービス（`getCompanyBadges()`）
- Admin 審査 API（承認/差し戻し）
- 通知テンプレート（badge_application_submitted / approved / rejected）

### 建設業許可番号の仕様

- **許可権者**: 国土交通大臣（コード 00）または 47 都道府県知事（コード 01〜47）
- **種別**: 一般（般）または 特定（特）
- **年度**: 令和の2桁（例: 05 = 令和5年）
- **番号**: 6桁の連番（更新しても不変）
- **表示形式**: `東京都知事許可（般－05）第123456号`
- **有効期間**: 許可日から5年間
- **更新**: 期限30〜90日前に申請。未更新で失効（救済措置なし）

### 29種の許可業種

土木一式、建築一式、大工、左官、とび・土工・コンクリート、石、屋根、電気、管、タイル・れんが・ブロック、鋼構造物、鉄筋、舗装、しゅんせつ、板金、ガラス、塗装、防水、内装仕上、機械器具設置、熱絶縁、電気通信、造園、さく井、建具、水道施設、消防施設、清掃施設、解体

### 申請データと承認確定データの分離

申請時の入力データ（`ConstructionLicenseApplicationData`）と承認後の確定データ（`ConstructionLicenseMetadata`）は責務を明確に分離する。

- **申請データ**: `badge_applications.application_data` に JSON 格納。企業ユーザーが入力した生データ
- **確定データ**: `company_badges.metadata` に格納。管理者が MLIT 照合後に確定・補正した正式データ

申請データの項目がそのまま確定データに昇格するのではなく、管理者が検証・補正した上で確定データを構成する。

### 重複・再申請ルール

- **同一 company の再申請**: 既存 `pending` バッジがある場合は申請不可（先に差し戻しまたは取り下げが必要）。既存 `verified` バッジがある場合は「更新申請」として受付可能（新しい `badge_application` を作成し、承認時に既存バッジの metadata と expires_at を上書き）
- **別 company に同一許可番号**: 申請自体はブロックしない。管理者の審査時に同一番号の既存バッジを警告表示し、審査判断に委ねる

## 設計方針

### 採用案: 構造化入力 + フォーマット検証 + 手動審査 + 自動化フックポイント

**理由:**
- 公式APIが存在しないため、完全自動化は不可能
- 構造化入力により管理者の手動照合を効率化（コピペで MLIT 検索可能）
- フォーマット検証で明らかに不正な入力を事前に弾く
- 将来のAPI公開時に自動照合に切り替え可能な設計

**フロー:**

```
[企業管理者]
  → 建設業許可番号を構造化フォームで入力
    - 許可権者（大臣/知事 + 都道府県）
      ※ UI: まず「大臣/知事」を選択。知事の場合のみ都道府県セレクト表示
      ※ 保存時: authority_code（'00'-'47'）を正本として格納
    - 種別（一般/特定）
    - 年度（許可番号表記上の令和年号2桁。有効期限計算には使わない）
    - 番号（6桁数字。全角→半角自動変換、先頭ゼロ埋め）
    - 許可業種（29種から1つ以上選択。カテゴリグループ表示）
  → 許可証画像の任意アップロード（JPEG/PNG/PDF、最大1ファイル、8MB。管理者の照合補助用）
  → フォーマットバリデーション（authority_code整合性、番号桁数、業種1つ以上）
  → 重複チェック（同一 company に pending バッジがないか）
  → POST /api/badge-applications (badgeType='construction_license')
  → badge_applications INSERT (status='submitted', application_data=ConstructionLicenseApplicationData)
  → company_badges UPSERT (status='pending')
  → 管理者通知

[運営スタッフ]
  → /admin/badge-applications で確認
  → 照合支援UIで申請情報を確認
  → MLIT検索システムで手動照合（検索トップへの外部リンク + 検索条件コピーボタン）
  → 照合結果を確認（許可業種・有効期限・企業名の一致）
  → 承認時: 管理者が以下を確定入力
    - verified_company_name（MLIT上の商号。申請企業名のプリフィル付き）
    - licensed_types（MLIT確認済みの業種。申請値のプリフィル付き、管理者が補正可能）
    - expires_at（許可満了日。日付ピッカーで入力。年度からの自動算出はしない）
    - 審査メモ（任意。照合根拠の記録用）
  → 承認 or 差し戻し

承認時:
  → company_badges.status = 'verified'
  → company_badges.metadata = {
      authority_code: '13',
      authority_name: '東京都知事',
      license_category: 'general',  // 'general' | 'special'
      license_year: '05',
      license_number: '123456',
      license_display: '東京都知事許可（般－05）第123456号',  // server側で formatLicenseDisplay() で生成
      licensed_types: ['土木一式', '建築一式', '大工'],  // 管理者確定値
      verified_company_name: '株式会社○○建設'  // 管理者確定値
    }
  → company_badges.expires_at = 管理者が入力した許可満了日
  → badge_applications.reviewed_by = 承認者ユーザーID（Task47 の既存フィールド）
  → badge_applications.review_note = 審査メモ
  → 通知送信

差し戻し時:
  → company_badges.status = 'none'
  → badge_applications.status = 'rejected'
  → badge_applications.rejection_reason = プリセットまたは自由入力
  → 企業ユーザーは全項目を再編集して再申請可能
```

**照合支援UI（Admin側）:**

管理者が MLIT 検索を効率的に行えるよう、申請詳細画面に以下を表示：
- 申請された許可番号（表示形式）: コピーボタン付き
- 企業名（companies テーブルから）
- MLIT 検索トップへの外部リンク（`https://etsuran2.mlit.go.jp/TAKKEN/kensetuKensaku.do`）+ 検索条件コピーボタン（企業名・許可番号をクリップボードにコピー）
- 照合チェックリスト（許可番号一致 / 企業名一致 / 許可業種一致 / 有効期限内）
- 同一許可番号で他社が登録済みの場合の警告表示
- 許可証画像プレビュー（アップロードされている場合）

### 見送った案

**案 A: MLIT Webスクレイピングによる全自動照合**
- 見送り理由: JCIP利用規約で大規模アクセス禁止。MLIT検索もAPI非公開。スクレイピングは法的リスク・HTML構造変更時の保守コストが高い。データ更新が1ヶ月遅延する

**案 B: 第三者DB（kensetu-mirai.com等）のAPI利用**
- 見送り理由: 非公式サービス。データの正確性・鮮度・継続性が不明。ベータ版。利用規約不明

**案 C: 許可証PDFアップロードのみ（構造化入力なし）**
- 見送り理由: OCR精度の問題。管理者の手動読み取り負荷が高い。検索・フィルタリングに使えるメタデータが取れない

## 影響範囲

### 新規ファイル

| ファイル | 概要 |
|----------|------|
| `src/lib/badges/construction-license.ts` | 許可番号バリデーション、入力正規化、フォーマット変換、業種カテゴリ、BadgeFormConfig定義 |
| `src/components/badges/ConstructionLicenseForm.tsx` | 構造化入力フォーム（許可権者・種別・年度・番号・業種選択） |
| `src/components/admin/badges/ConstructionLicenseReview.tsx` | 管理者向け照合支援UI（MLIT検索リンク、チェックリスト） |
| `src/__tests__/unit/badges/construction-license.test.ts` | バリデーション・フォーマット変換のユニットテスト |

### 変更ファイル

| ファイル | 変更内容 |
|----------|---------|
| `src/lib/badges/helpers.ts` | 建設業許可バッジの `BADGE_TYPE_LABELS` エントリが Task47 で追加済みであることの確認のみ |
| `src/types/domain.ts` | `ConstructionLicenseApplicationData` + `ConstructionLicenseMetadata` インターフェース追加 |
| `src/components/badges/BadgeApplicationForm.tsx`（Task47） | `construction_license` の BadgeFormConfig 登録 |
| `src/components/admin/badges/BadgeReviewDetail.tsx`（Task47） | `construction_license` 固有の審査UIレンダリング |

### 変更なしのファイル

- DBスキーマ: `company_badges` / `badge_applications` は Task 47 で作成済み。`construction_license` は既に `badge_type` CHECK制約に含まれる
- API Routes: Task 47 の共通 API（`POST /api/badge-applications`, `POST /api/admin/badge-applications/[id]/approve`）をそのまま使用
- 通知テンプレート: Task 47 の共通テンプレートを使用

## 実装ステップ

### Step 0: Task 47 依存実装の確認

**内容:**
- 以下が全て揃っていることを確認。1つでも欠けていれば本タスクをブロック扱いにする
  - `company_badges` テーブル（`construction_license` が `badge_type` CHECK制約に含まれること）
  - `badge_applications` テーブル（`reviewed_by`, `review_note` フィールドの有無も確認）
  - `badge-documents` ストレージバケット
  - `BadgeFormConfig` インターフェース
  - `BadgeApplicationForm` コンポーネント（拡張ポイントの確認）
  - `BadgeReviewDetail` コンポーネント（拡張ポイントの確認）
  - Admin 審査 API（approve/reject エンドポイント）
  - 通知テンプレート

**コミットポイント:** なし（確認のみ）

### Step 1: 型定義 + 許可番号バリデーション + 定数定義

**ファイル:**
- `src/lib/badges/construction-license.ts`（新規）
- `src/types/domain.ts`（変更）
- `src/__tests__/unit/badges/construction-license.test.ts`（新規）

**内容:**

```typescript
// src/types/domain.ts に追加

// 申請時のフォーム入力データ（badge_applications.application_data に格納）
export interface ConstructionLicenseApplicationData {
  authorityCode: string       // '00'-'47'（正本。UIでは大臣/知事選択→知事の場合に都道府県選択で決定）
  licenseCategory: 'general' | 'special'  // 一般 / 特定
  licenseYear: string         // 許可番号表記上の令和年号2桁（有効期限計算には使わない）
  licenseNumber: string       // 6桁数字（全角→半角変換済み、先頭ゼロ埋め済み）
  licensedTypes: string[]     // CONSTRUCTION_LICENSE_TYPES から1つ以上選択
}

// 承認後の確定データ（company_badges.metadata に格納）
// 管理者が MLIT 照合後に確定・補正した正式データ
export interface ConstructionLicenseMetadata {
  authorityCode: string
  authorityName: string
  licenseCategory: 'general' | 'special'
  licenseYear: string
  licenseNumber: string
  licenseDisplay: string      // server側で formatLicenseDisplay() により生成
  licensedTypes: string[]     // 管理者が確定した業種リスト（申請値から補正可能）
  verifiedCompanyName: string // 管理者が確定した商号（MLIT上の正式名称）
}
```

```typescript
// src/lib/badges/construction-license.ts

// 大臣知事コード（00: 大臣, 01-47: 各都道府県知事）
export const AUTHORITY_CODES: Record<string, string> = {
  '00': '国土交通大臣',
  '01': '北海道知事',
  '02': '青森県知事',
  // ... 全47都道府県
  '47': '沖縄県知事',
}

// 29種の許可業種（コード内で共通管理。label/value 同一）
export const CONSTRUCTION_LICENSE_TYPES = [
  '土木一式', '建築一式', '大工', '左官',
  'とび・土工・コンクリート', '石', '屋根', '電気',
  '管', 'タイル・れんが・ブロック', '鋼構造物', '鉄筋',
  '舗装', 'しゅんせつ', '板金', 'ガラス',
  '塗装', '防水', '内装仕上', '機械器具設置',
  '熱絶縁', '電気通信', '造園', 'さく井',
  '建具', '水道施設', '消防施設', '清掃施設', '解体',
] as const

// 業種カテゴリ（UIのグループ表示用）
export const LICENSE_TYPE_CATEGORIES: Record<string, string[]> = {
  '建築系': ['建築一式', '大工', '左官', ...],
  '土木系': ['土木一式', 'とび・土工・コンクリート', ...],
  '設備系': ['電気', '管', '機械器具設置', ...],
  'その他': ['解体', 'さく井', ...],
}

// バリデーション
export function validateConstructionLicenseInput(
  input: ConstructionLicenseApplicationData
): { valid: boolean; errors: string[] }
// エラーケース:
// - authorityCode が AUTHORITY_CODES に存在しない
// - licenseNumber が半角数字6桁でない
// - licenseYear が半角数字2桁でない、または未来年（現在の令和年+1以降）
// - licensedTypes が空、CONSTRUCTION_LICENSE_TYPES 外の値を含む、重複を含む
// - 全角数字・ハイフン混入は事前に正規化するため、正規化後の値で検証

// 入力正規化（全角→半角変換、前後空白除去）
export function normalizeConstructionLicenseInput(
  input: ConstructionLicenseApplicationData
): ConstructionLicenseApplicationData

// 表示形式に変換（server側で生成し metadata.licenseDisplay に保存）
export function formatLicenseDisplay(input: ConstructionLicenseApplicationData): string
// → '東京都知事許可（般－05）第123456号'

// BadgeFormConfig 定義
export const constructionLicenseBadgeConfig: BadgeFormConfig
```

**テスト:**
- `validateConstructionLicenseInput`: 正常系6パターン（大臣/知事 × 般/特 × 有効年度）、異常系8パターン（不正コード、桁数不足/超過、空業種、不正年度、全角数字、重複業種、AUTHORITY_CODES外値、未来年度）
- `normalizeConstructionLicenseInput`: 全角→半角変換、先頭ゼロ埋め、空白除去
- `formatLicenseDisplay`: 大臣許可/知事許可 × 般/特 の全パターン
- `AUTHORITY_CODES`: 全48コード（00 + 01-47）の存在確認
- `CONSTRUCTION_LICENSE_TYPES`: 29業種の存在確認

**コミットポイント:** Step 1 完了後

### Step 2: 構造化入力フォームコンポーネント

**ファイル:**
- `src/components/badges/ConstructionLicenseForm.tsx`（新規）

**内容:**
- Task 47 の `BadgeApplicationForm` に `construction_license` の `BadgeFormConfig` を登録
- 構造化入力UI:
  - 許可権者: まず「大臣/知事」ラジオ → 知事の場合のみ都道府県セレクト表示。`authority_code` を正本として保存
  - 種別ラジオ（一般/特定）
  - 年度入力（令和、2桁数字。全角自動変換）
  - 番号入力（6桁数字、全角自動変換、先頭ゼロ自動埋め）
  - 許可業種マルチセレクト（`LICENSE_TYPE_CATEGORIES` でグループ表示、検索フィルター付き、1つ以上必須）
- 必須/任意の明示:
  - 必須: 許可権者、種別、年度、番号、許可業種（1つ以上）
  - 任意: 許可証画像
- リアルタイムプレビュー: 入力中に `東京都知事許可（般－05）第123456号` 形式で表示
- クライアントサイドバリデーション（`normalizeConstructionLicenseInput` → `validateConstructionLicenseInput` の順）
- 重複チェック: 同一 company に `pending` 状態のバッジがある場合はフォーム送信をブロックし案内表示
- 許可証画像の任意アップロード（JPEG/PNG/PDF、最大1ファイル、8MB以下。管理者の照合補助用）
- 送信時に `normalizeConstructionLicenseInput` で正規化 → `application_data` として `ConstructionLicenseApplicationData` を JSON 化

**コミットポイント:** Step 2 完了後

### Step 3: 管理者向け照合支援 UI

**ファイル:**
- `src/components/admin/badges/ConstructionLicenseReview.tsx`（新規）

**内容:**
- Task 47 の `BadgeReviewDetail` に `construction_license` 固有のレンダリングを追加
- 申請情報表示:
  - 許可番号（表示形式）: コピーボタン付き
  - 許可業種一覧
  - 申請企業名（companies テーブルから）
  - 許可証画像プレビュー（アップロードされている場合）
- MLIT 照合支援:
  - MLIT 検索トップへの外部リンクボタン（`https://etsuran2.mlit.go.jp/TAKKEN/kensetuKensaku.do`）
  - 検索条件コピーボタン（企業名・許可番号をクリップボードにコピー）
  - ※ MLIT は deep link 非対応のため検索トップへのリンクのみ
- 同一許可番号の他社バッジ警告: 同じ `license_number` で他社が `verified` の場合に警告バナー表示
- 照合チェックリスト（管理者が手動でチェック）:
  - [ ] 許可番号が MLIT 検索結果と一致
  - [ ] 企業名が一致（または商号変更の確認）
  - [ ] 許可業種が一致
  - [ ] 許可が有効期限内
- 承認時の確定入力:
  - `verified_company_name`（MLIT上の商号。申請企業名をプリフィル、管理者が補正可能）
  - `licensed_types`（MLIT確認済みの業種。申請値をプリフィル、管理者が補正可能）
  - `expires_at`（許可満了日。日付ピッカーで入力。年度からの自動算出はしない）
  - 審査メモ（任意。照合根拠の記録用 → `badge_applications.review_note` に保存）
- 差し戻し理由のプリセット + 自由入力:
  - 「許可番号が見つかりません」
  - 「企業名が一致しません」
  - 「許可が失効しています」
  - 「許可証画像の提出が必要です」
  - 自由入力テキスト

**コミットポイント:** Step 3 完了後

### Step 4: BadgeFormConfig 登録 + 統合テスト

**ファイル:**
- `src/components/badges/BadgeApplicationForm.tsx`（変更 — Task47のファイル）
- `src/components/admin/badges/BadgeReviewDetail.tsx`（変更 — Task47のファイル）
- `src/__tests__/integration/badges/construction-license.test.ts`（新規）

**内容:**
- `BadgeApplicationForm` に `construction_license` の config を追加（フォーム切り替えロジック）
- `BadgeReviewDetail` に `construction_license` の審査UI切り替えを追加
- 統合テスト:
  - 建設業許可バッジ申請 → `application_data` に `ConstructionLicenseApplicationData` が正しく格納される
  - 管理者承認 → `metadata` に `ConstructionLicenseMetadata` が正しく保存、`expires_at` が管理者入力値で設定される
  - 管理者承認 → `badge_applications.reviewed_by` に承認者ID、`review_note` に審査メモが保存される
  - 差し戻し → `rejection_reason` が記録、`company_badges` が `none` に戻る
  - 差し戻し後の再申請 → 全項目再編集可能、新しい `badge_application` が作成される
  - フォーマット不正の入力 → バリデーションエラーで 400 返却
  - 既存 `pending` バッジがある状態での重複申請 → ブロックされる
  - 既存 `verified` バッジがある状態での更新申請 → 受付可能、承認時に上書き

**コミットポイント:** Step 4 完了後 `feat(task49): add construction license badge verification with structured input and admin review`

---

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| Task 47 未完了で着手不可 | 高 | Task 47 の全サブタスク完了を前提条件として明示。47 未完了なら着手しない |
| MLIT 検索システムのUI変更でリンク切れ | 低 | リンクURLを定数化。管理者に「リンクが開けない場合は直接 etsuran2.mlit.go.jp にアクセス」の案内を表示 |
| 許可番号フォーマットの例外ケース（旧建設省許可等） | 低 | 初期実装は現行フォーマット（令和）のみ。旧フォーマットは手動審査でカバー。利用状況を見て拡張 |
| 管理者の手動照合が運用ボトルネックに | 中 | 照合支援UIで効率化。将来のAPI公開時に自動化可能な設計。当面は承認の所要時間をモニタリング |
| 許可業種29種のマルチセレクトがUX上重い | 低 | カテゴリ分類（建築系/土木系/設備系/その他）でグループ化。検索フィルター付き |

### ロールバック

- 新規ファイル4つ + 変更ファイル4つの小規模変更
- Task 47 の共通基盤には破壊的変更なし
- `git revert` で安全にロールバック可能

## テスト計画

### ユニットテスト
- `validateConstructionLicenseInput`: 正常系6パターン（大臣/知事 × 般/特 × 有効年度）、異常系10パターン（不正コード、桁数不足/超過、空業種、不正年度、全角数字混入、ハイフン混入、重複業種、未来年度、29種外の値）
- `normalizeConstructionLicenseInput`: 全角→半角変換、先頭ゼロ埋め、空白除去
- `formatLicenseDisplay`: 大臣許可/知事許可 × 般/特 の全パターン
- `AUTHORITY_CODES`: 全48コード（00 + 01-47）の存在確認
- `CONSTRUCTION_LICENSE_TYPES`: 29業種の存在確認

### 統合テスト
| テスト | 検証内容 |
|--------|---------|
| 建設業許可バッジ申請（正常系） | `application_data` に `ConstructionLicenseApplicationData` が正しく格納される |
| フォーマット不正の申請 | バリデーションエラーで 400 返却 |
| 管理者承認 | `metadata` に `ConstructionLicenseMetadata` が保存、`expires_at` が管理者入力値で設定、`reviewed_by` と `review_note` が記録される |
| 管理者差し戻し | `rejection_reason` が記録、`company_badges` が `none` に戻る |
| 差し戻し後の再申請 | 全項目再編集可能、新しい `badge_application` が作成される |
| 重複申請ブロック | 同一 company に `pending` バッジがある場合に申請が拒否される |
| 更新申請 | 既存 `verified` バッジがある場合に申請が受付可能、承認時に上書きされる |
| 他社同一番号警告 | 同じ `license_number` で他社が登録済みの場合に管理者画面に警告表示される |

### 手動検証
- 構造化入力フォームの操作感（許可権者選択→種別→年度→番号→業種）
- 大臣選択時に都道府県セレクトが非表示になること
- 全角数字入力時の自動半角変換
- リアルタイムプレビューの表示
- 業種のカテゴリグループ表示と検索フィルター
- 管理者画面での照合支援UI（MLIT リンク、検索条件コピー、チェックリスト）
- 管理者の確定入力（商号・業種・満了日）のプリフィルと補正
- Concept C アンバーカラーでのバッジ表示（`#f5f0e8` / `#ddd0b0`）

## エッジケース

| ケース | 対応 |
|--------|------|
| `authority_code='00'` + 都道府県選択あり | UI で大臣選択時は都道府県セレクトを非表示にし、`authority_code='00'` を強制 |
| `authority_code='01'-'47'` + 都道府県未選択 | バリデーションエラー |
| 年度に全角数字・ハイフン混入 | `normalizeConstructionLicenseInput` で全角→半角変換。変換後にバリデーション |
| 番号が6桁未満 | 先頭ゼロ埋めで正規化（例: `1234` → `001234`）。変換後が6桁でなければエラー |
| MLIT上の商号と companies テーブルの名称が不一致 | 管理者が `verified_company_name` で正式商号を手入力。法人格表記差・旧社名は照合チェックリストで対応 |
| 許可更新済みで番号同一・年号のみ変化 | 更新申請として受付。管理者が新しい年号と満了日で metadata を上書き |
| 一般/特定を同一業種で同時保有 | 1社1バッジ制約のため、代表的な1件を登録。metadata に記録 |
| 許可証画像なしで審査不能 | 差し戻し理由プリセット「許可証画像の提出が必要です」で対応 |

## 未決事項

1. **有効期限の確定方法**: `expires_at` は年度からの自動算出を行わず、管理者が MLIT で確認した許可満了日を日付ピッカーで直接入力する方式に確定。`calculateLicenseExpiry` 関数は削除し、管理者入力に一本化する
2. **複数許可の取り扱い**: 1社が大臣許可と知事許可を同時に持つケース、または一般と特定の両方を持つケースがある。初期実装では1社1バッジ（`UNIQUE(company_id, badge_type)`）のため、代表的な1件（最も広範な許可）を登録する。将来的に複数許可対応が必要になった場合は別タスクで対応
3. **MLIT が将来 API を公開した場合の移行パス**: バリデーション関数と metadata 構造は自動照合でもそのまま使える設計。API 公開時は照合ロジックを追加するだけで移行可能（スタブ関数の事前用意は不要、YAGNI）
4. **監査記録**: 承認者IDは `badge_applications.reviewed_by`（Task47 既存フィールド）で記録。審査メモは `badge_applications.review_note` で記録。Task47 側にこのフィールドがない場合は本タスクで追加を検討する
