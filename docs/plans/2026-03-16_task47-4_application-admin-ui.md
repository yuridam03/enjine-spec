# Task 47-4: 申請フォーム UI + Admin 審査キュー UI

**日付:** 2026-03-16
**親Plan:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**依存:** [task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md), [task47-3_badge-display-expiration.md](./2026-03-16_task47-3_badge-display-expiration.md)
**タグ:** badge, ui, form, admin, upload
**ステータス:** 未着手

---

## 背景 / 目的

企業ユーザー向けのバッジ申請フォーム（共通コンポーネント + 書類アップロード）と、運営スタッフ向けの審査キュー画面（書類確認 + 承認/差し戻し）を構築する。

## 前提条件・依存

- Sub1（DB + 型）, Sub2（API）, Sub3（Badge表示）が完了していること
- Task 45 のデザインシステムに準拠
- 既存 Admin ページ構造（AdminSidebar, AdminJWT）を踏襲
- ドキュメントアップロードは multipart/form-data

---

## 実装ステップ

### Step 1: ドキュメントアップロードコンポーネント

**ファイル:** `src/components/badges/DocumentUpload.tsx`（新規）

```typescript
interface DocumentUploadProps {
  maxFiles: number                     // 最大ファイル数（デフォルト5）
  acceptedTypes: string[]              // MIME types
  instructions: string                 // 案内文（企画書の記載例に基づく）
  files: File[]                        // 現在選択中のファイル
  onFilesChange: (files: File[]) => void
  disabled?: boolean
}
```

機能:
- ドラッグ&ドロップエリア + クリックでファイル選択
- ファイル名・サイズ・サムネイル（画像の場合）プレビュー
- 個別ファイル削除ボタン
- ファイルサイズ（8MB）・形式バリデーション（クライアントサイド）
- ファイル数上限チェック
- エラーメッセージ表示

デザイン:
- 破線ボーダーのドロップエリア（ドラッグ中はハイライト）
- ファイルリスト（アイコン + ファイル名 + サイズ + 削除ボタン）
- レスポンシブ対応（モバイルではタップで選択）

**検証:** コンポーネントテスト。

**コミットポイント:** Step 1 完了後

### Step 2: 共通バッジ申請フォームコンポーネント

**ファイル:** `src/components/badges/BadgeApplicationForm.tsx`（新規）

```typescript
interface BadgeFormField {
  name: string
  label: string
  type: 'text' | 'textarea' | 'select'
  placeholder?: string
  required?: boolean
  options?: { value: string; label: string }[]  // select 用
  helpText?: string
}

interface BadgeFormConfig {
  badgeType: NewBadgeType
  title: string                // 「CCUS登録バッジの申請」等
  description: string          // 説明文
  fields: BadgeFormField[]     // 動的フォームフィールド
  documentUpload: {
    enabled: boolean
    maxFiles: number
    acceptedTypes: string[]
    instructions: string       // 企画書の申請フォーム案内文
  }
}

interface BadgeApplicationFormProps {
  config: BadgeFormConfig
  existingApplication?: BadgeApplication  // 差し戻し後の再申請時
  onSubmitSuccess?: () => void
}
```

処理フロー:
1. フォーム入力（動的フィールド）
2. ドキュメントアップロード（DocumentUpload コンポーネント）
3. 送信ボタンクリック → FormData 構築 → POST /api/badge-applications
4. 成功 → 成功メッセージ + onSubmitSuccess コールバック
5. エラー → エラーメッセージ表示

**注意:** 各バッジタイプ（Task 48〜52）は `BadgeFormConfig` を定義するだけで、このフォームを再利用できる。

**検証:** フォーム送信テスト。

**コミットポイント:** Step 2 完了後

### Step 3: 企業バッジ申請ページ

**ファイル:** `src/app/company/badges/page.tsx`（新規）

```
/company/badges — バッジ一覧・申請ページ
  認証: getCurrentUser() + phone_verified + admin ロール + active 企業
```

レイアウト:
1. **バッジ一覧セクション**: 全7種のバッジ状態を表示（CompanyBadgeSection）
2. **申請可能バッジ**: status='none' or 'expired' のバッジに「申請する」ボタン
3. **審査中バッジ**: status='pending' のバッジに「審査中です」表示
4. **申請履歴セクション**: GET /api/badge-applications で自社の申請一覧
   - 各申請のステータス（submitted/under_review/approved/rejected）
   - 差し戻し理由の表示（rejected の場合）
   - 「再申請する」ボタン（rejected の場合）

**ファイル:** `src/app/company/badges/[badgeType]/apply/page.tsx`（新規）

```
/company/badges/[badgeType]/apply — 個別バッジ申請フォーム
  認証: getCurrentUser() + phone_verified + admin ロール + active 企業
  パラメータ: badgeType（corporate, construction_license, insurance, ccus, greensite）
```

処理:
1. `badgeType` パラメータのバリデーション
2. 対応する `BadgeFormConfig` を取得（各バッジの config は定数で定義）
3. 既存の差し戻し申請があれば `existingApplication` として渡す
4. `BadgeApplicationForm` をレンダリング

**注意:** Task 47 では共通インフラのデモ用にシンプルな config を用意する。各バッジタイプの本格的な config は Task 48〜52 で定義する。

**検証:** ページ遷移テスト。

**コミットポイント:** Step 3 完了後

### Step 4: Admin バッジ審査キューページ

**ファイル:** `src/app/admin/badge-applications/page.tsx`（新規）

```
/admin/badge-applications — バッジ申請審査キュー
  認証: getCurrentAdmin()
```

レイアウト:
1. **タブ切替**: 未審査（submitted）/ 審査中（under_review）/ 承認済み（approved）/ 差し戻し（rejected）
2. **フィルター**: バッジタイプ選択、企業名検索
3. **申請一覧テーブル**:
   | 企業名 | バッジタイプ | 申請者 | 申請日時 | ステータス | アクション |
   - ステータスごとのバッジ色分け（Concept C カラー使用）
4. **ページネーション**: offset-based
5. **統計カード（上部）**: 未審査件数 / 今日の処理件数

**パターン:** 既存の `/admin/antisocial-checks` ページと同じ構造を踏襲。

**検証:** 管理者認証、タブ切替、フィルター動作のテスト。

**コミットポイント:** Step 4 完了後

### Step 5: Admin バッジ申請詳細ページ

**ファイル:** `src/app/admin/badge-applications/[id]/page.tsx`（新規）

```
/admin/badge-applications/[id] — 申請詳細・審査ページ
  認証: getCurrentAdmin()
```

レイアウト:
1. **申請情報**: 企業名、バッジタイプ、申請者、申請日時
2. **フォームデータ表示**: form_data JSONB のキー・バリュー表示
3. **提出書類**: GET /api/admin/badge-applications/[id]/documents で Signed URL 取得
   - 画像: インライン表示（拡大可能）
   - PDF: iframe or リンク表示
4. **審査アクション**:
   - 「承認する」ボタン → 確認ダイアログ → POST .../approve
   - 「差し戻す」ボタン → 差し戻し理由入力ダイアログ → POST .../reject
   - メモ入力欄（adminNotes）
5. **審査履歴**: 同一企業×同一バッジタイプの過去申請一覧

**書類閲覧の UX:**
- 画像は拡大表示（モーダル or lightbox）
- Signed URL は有効期限10分。期限切れは「再読み込み」ボタンで取得
- 書類が削除済み（承認/差し戻し後）の場合は「削除済み」表示

**検証:** 承認/差し戻しの全フロー手動テスト。

**コミットポイント:** Step 5 完了後

### Step 6: Admin サイドバー + ダッシュボード統合

**ファイル:** `src/components/admin/AdminSidebar.tsx`（変更）

```typescript
// ナビゲーション項目追加
{
  label: 'バッジ審査',
  href: '/admin/badge-applications',
  icon: ShieldCheckIcon,  // or BadgeCheckIcon
}
```

**ファイル:** `src/app/admin/page.tsx`（変更）

ダッシュボードに統計カード追加:
- 未審査バッジ申請数
- 今月の承認数
- 今月の差し戻し数

```typescript
// ダッシュボード統計取得
const { count: pendingBadgeApplications } = await supabase
  .from('badge_applications')
  .select('*', { count: 'exact', head: true })
  .in('status', ['submitted', 'under_review'])
```

**ファイル:** `src/app/company/page.tsx` または企業ダッシュボード（変更）

企業ダッシュボードにバッジステータスサマリーを追加:
- 取得済みバッジ数
- 審査中バッジ数
- 「バッジ管理」リンク（→ /company/badges）

**検証:** サイドバーリンク動作。ダッシュボード統計の正確性。

**コミットポイント:** Step 6 完了後 `feat(task47-4): add badge application form and admin review queue UI`

---

## テスト計画

### コンポーネントテスト
- `DocumentUpload`: ファイル選択、プレビュー、削除、バリデーション
- `BadgeApplicationForm`: フォーム送信、バリデーションエラー表示
- Admin 審査キュー: タブ切替、フィルター

### 統合テスト
- 申請フォーム → API → DB 保存の E2E
- 管理者承認フロー（詳細ページ → 承認ボタン → 成功）
- 管理者差し戻しフロー（理由入力 → 差し戻し → 企業側表示）

### 手動検証
- モバイル表示の確認（申請フォーム、Admin ページ）
- ドラッグ&ドロップの動作確認
- 書類の拡大表示、PDF 表示
