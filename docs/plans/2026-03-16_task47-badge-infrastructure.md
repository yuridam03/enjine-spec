# Task 47: バッジ申請・審査基盤（共通フォーム・審査ワークフロー・書類アップロード・通知）

**日付:** 2026-03-16
**タグ:** badge, review-workflow, document-upload, admin, notification, concept-c
**ステータス:** Plan作成済（codexレビュー済・指摘修正済）

---

## 背景 / 目的

企画書「建設円陣バッジ認証システム商品企画書（改訂版）」に基づき、バッジ認証の共通基盤を構築する。

現行システムでは本人確認（Stripe Identity, Task 28）と反社チェック（Stripe + 手動審査, Task 29）の2種類のバッジが実装済み。企画書では以下の7種類のバッジを統一的に扱うバッジ認証システムが定義されている：

| # | バッジ | 確認方法 | 実装状態 |
|---|--------|---------|---------|
| 1 | 本人確認済 | Stripe Identity（免許証） | Task 28 実装済み |
| 2 | 法人確認済 | 国税庁 法人番号API（自動） | **Task 48 で実装** |
| 3 | 建設業許可 | 国交省 CEIC（自動） | **Task 49 で実装** |
| 4 | 保険加入 | 厚労省DB（法人:自動）/ 証明書（一人親方:手動） | **Task 50 で実装** |
| 5 | CCUS登録 | カード写真 / スクショ提出（手動） | **Task 51 で実装** |
| 6 | グリーンサイト | 登録証PDF / スクショ提出（手動） | **Task 52 で実装** |
| 7 | 反社チェック済 | 帝国DB Jチェック（半自動） | Task 29 実装済み |

本タスク（Task 47）は **後続タスク 48〜52 が依存する共通基盤** を構築する。個別バッジの検証ロジック（API連携・独自バリデーション等）は各後続タスクで実装する。

### 企画書の核心コンセプト

- **バッジ取得 ＝ 発注者の検索結果に表示される権利**
- 認証済みフィルター（デフォルトON）でバッジなし企業は除外
- Concept C「カラータグ型」デザイン（7種 × カラーコード）
- 期限切れバッジはグレーアウト表示、1ヶ月後にフィルター除外
- 書類は確認完了後すぐに削除（個人情報リスク最小化）
- 書類1件確認済みで課金スタート（課金基盤は別タスク、フックポイントのみ設計）

## 非ゴール（今回やらないこと）

- 個別バッジの検証ロジック（法人番号API, CEIC, 厚労省DB等）→ Task 48〜52
- Stripe課金・サブスクリプション管理（書類1件確認済みで課金スタート）→ 別タスク
- 有料プラン管理（個人プラン ¥3,980 / 法人プラン ¥9,800）→ 別タスク
- 既存の本人確認・反社チェックの company_badges テーブルへのデータ移行（統一ビューで吸収）
- eKYC 自動化（将来フェーズ）
- プロフィール閲覧数レポート（企画書 Section 8）
- バッジ自動更新（Stripe定期課金と連動、別タスク）
- 紹介バッジのConcept Cデザイン適用（別途検討、現行のまま）

## 関連する過去 plan

| Plan | 関連内容 |
|------|---------|
| [task28-stripe-identity.md](./2026-03-14_task28-stripe-identity.md) | Stripe Identity 本人確認。`companies.identity_verification_status` カラム |
| [task29-antisocial-check.md](./2026-03-14_task29-antisocial-check.md) | 反社チェック。`anti_social_checks` テーブル、Stripe Checkout + 手動審査フロー |
| [task22-in-app-notification.md](./2026-03-13_task22-in-app-notification.md) | 通知基盤。`createNotification` / `createNotificationsForCompany` パターン |
| [task23-line-notification.md](./2026-03-13_task23-line-notification.md) | LINE通知。`sendLineNotificationsForCompany` パターン |
| [task25-company-approval.md](./2026-03-13_task25-company-approval.md) | 企業承認フロー。Admin API パターン、楽観的ロック |
| [task45-3_common-component-branding.md](./2026-03-16_task45-3_common-component-branding.md) | UIブランディング。デザインシステム |

## 前提条件・制約

### 既存実装

- **BadgeDisplay.tsx**: 本人確認済・NO反社・紹介バッジの3種を表示（Tailwindユーティリティ、丸型ピル）
- **companies テーブル**: `identity_verification_status`, `anti_social_check_status`, `anti_social_check_expires_at` カラム
- **anti_social_checks テーブル**: 反社チェック申請・決済・審査の監査証跡
- **SearchFilters.tsx**: `identityVerified`, `antiSocialChecked`, `hasReferralBadge` フィルター
- **search_companies_and_users RPC**: `p_identity_verified`, `p_anti_social_checked` パラメータ
- **通知基盤**: `createNotification`, `createNotificationsForCompany`, `sendLineNotificationsForCompany`
- **ストレージ基盤**: `companies`, `job-postings`, `messages` バケット
- **Prefix ID**: `nanoid` ベース（3-4文字prefix + `_` + 22文字random）

### 技術制約

- Next.js App Router + TypeScript + Tailwind CSS
- Supabase（PostgreSQL + Storage + Realtime）
- Admin認証: `getCurrentAdmin()` + AdminJWT
- ユーザー認証: `getCurrentUser()` + JWT + `phone_verified` チェック
- DB操作: `createAdminClient()`（service_role）で RLS バイパス
- Admin ルート: `/admin/*` + サイドバーナビゲーション

### 既存バッジとの共存戦略

本人確認（identity）と反社チェック（antisocial）は既存の `companies` テーブルカラムで管理されており、独自のAPIフロー（Stripe Identity / Stripe Checkout + 手動審査）を持つ。

**方針**: 既存カラムはそのまま維持し、新しい `company_badges` テーブルは新規バッジタイプ（corporate, construction_license, insurance, ccus, greensite）のみを格納する。統一バッジビューサービスが両ソースを読み取り、7種統合のレスポンスを返す。

```
統一バッジビュー:
  identity    → companies.identity_verification_status（既存）
  antisocial  → companies.anti_social_check_status + expires_at（既存）
  corporate   → company_badges WHERE badge_type='corporate'（新規）
  construction_license → company_badges WHERE badge_type='construction_license'（新規）
  insurance   → company_badges WHERE badge_type='insurance'（新規）
  ccus        → company_badges WHERE badge_type='ccus'（新規）
  greensite   → company_badges WHERE badge_type='greensite'（新規）
```

将来的に全てを `company_badges` に統合する際は、マイグレーションで既存データを移行し、統一ビューサービスの読み取り元を切り替えるだけで対応可能。

## 設計方針

### 採用案: 共通テーブル + 柔軟なフォーム + 統一ビュー

**DB設計:**

```sql
-- 企業ごとのバッジ現在状態（1企業×1バッジタイプ = 1行）
company_badges (
  id TEXT PK,                              -- cbdg_ prefix
  company_id TEXT FK → companies,
  badge_type TEXT NOT NULL,                -- 'corporate'|'construction_license'|'insurance'|'ccus'|'greensite'
  status TEXT DEFAULT 'none',              -- 'none'|'pending'|'verified'|'expired'
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',             -- バッジタイプ固有データ（法人番号、許可番号等）
  UNIQUE(company_id, badge_type)
)

-- バッジ申請（1申請 = 1行、再申請は新規行）
badge_applications (
  id TEXT PK,                              -- bapp_ prefix
  company_id TEXT FK → companies,
  badge_type TEXT NOT NULL,
  status TEXT DEFAULT 'submitted',         -- 'submitted'|'under_review'|'approved'|'rejected'
  applicant_user_id TEXT FK → users,
  form_data JSONB DEFAULT '{}',            -- タイプ固有入力データ
  document_urls TEXT[] DEFAULT '{}',       -- ストレージパス
  reviewer_admin_id TEXT FK → admin_users,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  admin_notes TEXT,
  created_at, updated_at
)
```

**フォーム設計:**

共通フォームコンポーネントは `badge_type` に応じたフィールド定義を受け取る。

```typescript
interface BadgeFormConfig {
  badgeType: BadgeType
  label: string
  description: string
  fields: BadgeFormField[]        // テキスト入力フィールド（法人番号、許可番号等）
  documentUpload: {
    enabled: boolean
    maxFiles: number
    acceptedTypes: string[]       // 'image/jpeg', 'image/png', 'application/pdf'
    instructions: string          // 「CCUSカード写真をアップロードしてください」等
  }
}
```

各バッジタイプ（Task 48〜52）がこの `BadgeFormConfig` を定義し、共通フォームに渡す。

**審査ワークフロー:**

```
[企業管理者] → 申請フォーム入力 + 書類アップロード
    → POST /api/badge-applications
    → badge_applications INSERT (status='submitted')
    → company_badges UPSERT (status='pending')
    → 管理者通知（in-app）

[運営スタッフ] → /admin/badge-applications で確認
    → 書類確認 + 外部システムチェック
    → 承認 or 差し戻し

承認: POST /api/admin/badge-applications/[id]/approve
    → badge_applications.status = 'approved'
    → company_badges.status = 'verified', verified_at = NOW()
    → 書類即削除（Storage から remove）
    → 企業通知（in-app + LINE）
    → [課金フックポイント] onBadgeApproved(companyId, badgeType)

差し戻し: POST /api/admin/badge-applications/[id]/reject
    → badge_applications.status = 'rejected', rejection_reason 記録
    → company_badges.status = 'none'
    → 書類即削除
    → 企業通知（差し戻し理由付き）
```

**Concept C バッジデザイン（企画書 Section 9）:**

| バッジ | カラー | 背景色 | ボーダー色 |
|--------|--------|--------|-----------|
| 本人確認済 | ブルー | #e8f0f8 | #bed0e8 |
| 法人確認済 | グリーン | #e6f3ec | #b4d9c2 |
| 建設業許可 | アンバー | #f5f0e8 | #ddd0b0 |
| 保険加入 | パープル | #f0eaf8 | #cfc0e0 |
| CCUS登録 | シアン | #e8f4f8 | #b0d4e0 |
| グリーンサイト | グリーン（濃） | #ebf5eb | #b8d8b8 |
| 反社チェック済 | レッド | #fdeaea | #f0c0c0 |

仕様: 角丸タグ型（border-radius: 20px）、左端カラー丸チェックアイコン、font-size 11px、flex-wrap + gap 6px、期限切れはグレーアウト + 「!」アイコン

### 見送った案

**案 B: 既存カラムへの追加（companies テーブルに各バッジのカラムを追加）**
- 見送り理由: 5種追加で10+カラム増。申請履歴・審査証跡が残らない。拡張性が低い

**案 C: 既存 identity/antisocial も company_badges に移行**
- 見送り理由: Stripe Identity/Checkout の独自フロー（Webhook連携）を壊すリスク。移行コストが高く、基盤タスクとしては過剰。統一ビューで吸収する方が安全

**案 D: バッジタイプごとに個別テーブル**
- 見送り理由: テーブル数が爆発。共通の審査ワークフロー・UIが作れない。JSONB metadata で十分な柔軟性がある

## 影響範囲

### 新規テーブル
- `company_badges` — 企業バッジ現在状態
- `badge_applications` — バッジ申請・審査履歴

### 新規ストレージバケット
- `badge-documents` — 申請書類（確認後即削除）

### 新規ファイル（概要、詳細はサブPlan参照）
- マイグレーション × 3（テーブル2 + バケット1）
- API Routes × 6（申請CRUD + 管理者CRUD）
- サービス関数 × 3（申請サービス + 統一バッジビュー + ドキュメント管理）
- UIコンポーネント × 6（BadgeDisplay改修 + フォーム + 管理画面）
- Cron × 1（バッジ期限管理）

### 変更ファイル
- `src/types/domain.ts` — BadgeType, CompanyBadge, BadgeApplication 等
- `src/lib/id.ts` — `cbdg`, `bapp` prefix 追加
- `src/lib/supabase/storage.ts` — `badge-documents` バケット追加
- `src/components/search/BadgeDisplay.tsx` — Concept C 全面改修
- `src/components/search/SearchFilters.tsx` — 新バッジフィルター追加
- `src/components/admin/AdminSidebar.tsx` — バッジ審査メニュー追加
- `src/app/admin/page.tsx` — バッジ審査統計カード追加
- `src/lib/notifications/templates.ts` — バッジ関連テンプレート追加
- `src/lib/notifications/line-templates.ts` — LINE通知テンプレート追加
- `supabase/migrations/*_search_companies_rpc.sql` — 新バッジ対応
- `tailwind.config.ts` — バッジカラーパレット追加

## サブタスク分割

推定ステップ数: 30、推定変更ファイル数: 30+ → **分割必須**

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 1 | [docs/plans/2026-03-16_task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md) | DB スキーマ + 型定義 + ストレージ + ID prefix | 未着手 |
| 2 | [docs/plans/2026-03-16_task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md) | バッジ申請 API + Admin 審査 API + ドキュメント管理 | 未着手 |
| 3 | [docs/plans/2026-03-16_task47-3_badge-display-expiration.md](./2026-03-16_task47-3_badge-display-expiration.md) | Concept C バッジ表示 + 期限管理 Cron | 未着手 |
| 4 | [docs/plans/2026-03-16_task47-4_application-admin-ui.md](./2026-03-16_task47-4_application-admin-ui.md) | 申請フォーム UI + Admin 審査キュー UI | 未着手 |
| 5 | [docs/plans/2026-03-16_task47-5_search-notification-hooks.md](./2026-03-16_task47-5_search-notification-hooks.md) | 検索フィルター統合 + 通知 + 課金フックポイント | 未着手 |

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| 既存バッジ（identity/antisocial）との統一ビュー不整合 | 高 | 統一ビューサービスでテスト。既存カラム読み取りのみ、書き込みなし |
| BadgeDisplay の Concept C 改修で既存UIが崩れる | 中 | 既存のprops互換を維持。新propsはoptional追加。段階的に移行 |
| 書類削除タイミングの競合（管理者が閲覧中に削除） | 中 | 承認/差し戻しAPI内でのみ削除。UIは都度Storage URLを取得 |
| company_badges と既存カラムの二重管理 | 中 | 統一ビューサービスが唯一の読み取りインターフェース。直接テーブル参照を禁止 |
| 大量申請によるStorage容量増 | 低 | 審査完了時に即削除。未審査書類のTTL cron（30日超経過で自動削除）も設計 |
| 検索RPCの性能劣化（JOIN増加） | 低 | company_badges にインデックス。badge_type + status の複合インデックス |

### ロールバック

- DB: `DROP TABLE IF EXISTS badge_applications, company_badges CASCADE;`
- Storage: `badge-documents` バケット削除
- コード: サブタスクごとに独立コミット → `git revert` 可能
- 既存テーブル（companies, anti_social_checks）への変更なし → 安全

## テスト計画

各サブPlanに詳細を記載。概要:

### ユニットテスト
- 統一バッジビューサービス（legacy + new の統合）
- バッジステータス遷移ロジック
- Concept C BadgeDisplay（7種表示、期限切れグレーアウト）
- フォームバリデーション

### 統合テスト
- 申請→審査→承認→バッジ表示の E2E フロー
- 申請→差し戻し→再申請フロー
- ドキュメントアップロード→確認→削除
- 検索フィルターでの新バッジ絞り込み

### 手動検証
- Concept C バッジデザインの視覚確認（7種 × 正常/期限切れ）
- 管理画面での審査操作
- 通知送信（in-app + LINE）

## 未決事項

1. **バッジ有効期限のデフォルト値**: 企画書では「保険・CCUS等は年1回更新」。デフォルト1年（365日）で実装し、`metadata.custom_expires_days` で個別設定可能にするか → 各バッジタイプで決定
2. **自動バッジ（API確認型）の company_badges 更新**: 法人確認・建設業許可は API で即時確認可能。badge_applications を経由せず直接 company_badges を更新するか → Task 48/49 で決定。基盤としては両パターンをサポート
3. **既存の本人確認・反社チェックバッジの Concept C 移行タイミング**: BadgeDisplay 改修で一括対応するが、既存フローは変更しない

### 解決済み

4. ~~認証済みフィルターのデフォルトON~~ → **デフォルト OFF** に決定。定数1箇所の変更で ON に切り替え可能（Sub5 Step 3 参照）
5. ~~書類の一時アクセス~~ → **Signed URL（有効期限10分）** に決定（Sub2 Step 5 参照）
6. ~~`under_review` ステータスの遷移~~ → Task 47 では使用しない。submitted → approved/rejected の直接遷移。将来拡張用に CHECK 制約に含めておく（Sub2 Step 1 参照）
7. ~~ダークモード色~~ → Task 45 で削除済みのため含めない（Sub3 Step 1 参照）
