# タスク31-1: 紹介機能 バックエンド（API・ロジック・テスト）

**親Plan**: docs/plans/2026-03-14_referral-feature.md

## 背景/目的

紹介機能のバックエンドを実装する。企業作成時の紹介記録、承認時のカウント・バッジ更新、紹介一覧API、通知テンプレートを含む。

## 非ゴール

- フロントエンド UI（サブPlan 2 で実施）
- DB マイグレーション（referrals テーブル・companies カラムは既存）

## 前提条件・依存

- referrals テーブル: `rfrl_` prefix ID, service_role 専用（RLSポリシーなし）
- companies テーブル: referral_code (UNIQUE), referral_count (INT DEFAULT 0), referral_badge (TEXT NULL)
- 企業作成RPC: `create_company_and_assign_admin()`
- 企業承認API: `POST /api/admin/companies/[id]/approve`
- prefix ID生成: `generatePrefixedId('rfrl')` (`src/lib/id.ts`)
- 既存の招待コード正規化: `normalizeInviteCode()` (`src/lib/companies/members.ts`)

## 設計方針

### 1. 紹介記録（企業作成API修正）

`POST /api/companies` に `referralCode` (optional) パラメータを追加:
- referralCode が渡された場合、`normalizeInviteCode()` で正規化（trim・大文字小文字正規化）
- companies テーブルから referrer を検索
- referrer が存在し、作成企業と異なる場合、referrals テーブルにレコード作成
- referrer が存在しない/自社参照/重複の場合はエラーにせず無視して正常に企業作成を完了（紹介は「おまけ」であり、登録を阻害してはならない）
- **`recordReferral()` は `await` で確実に実行する**（fire-and-forget にしない。DB insert 1回で軽量かつ、紹介記録は確実に残す必要がある）

### 2. カウント・バッジ更新（承認API修正）

`POST /api/admin/companies/[id]/approve` に追加ロジック:
- 承認対象企業の referred_company_id で referrals を検索
- referral レコードが存在すれば、referrer_company_id の企業に対して:
  - **原子的 UPDATE で count+1 と badge を同時更新**:
    ```sql
    UPDATE companies
    SET referral_count = referral_count + 1,
        referral_badge = CASE
          WHEN referral_count + 1 >= 30 THEN 'gold'
          WHEN referral_count + 1 >= 10 THEN 'silver'
          WHEN referral_count + 1 >= 3 THEN 'bronze'
          ELSE NULL
        END,
        updated_at = NOW()
    WHERE id = :referrer_company_id
    RETURNING referral_count, referral_badge
    ```
- **二重カウント防止**: 承認APIは既に楽観的ロック（`eq('status', 'provisional')`）で二重実行を防止している。provisional → active は1回のみ成功するため、カウントも1回のみ加算される
- 紹介元企業の全ユーザーにアプリ内通知 + LINE通知（fire-and-forget、既存の `createNotificationsForCompany()` と `sendLineNotificationsForCompany()` を再利用）
- 紹介元企業が suspended の場合: カウントは更新するが通知は送信しない

### 3. 紹介一覧API（新規）

`GET /api/companies/[id]/referrals`:
- 認証: ログインユーザーが対象企業の admin であること（`requireCompanyAdminFromDb()` を使用）
- referrals テーブルから referrer_company_id = id のレコードを取得
- referred_company_id で companies を JOIN し、企業名・ステータス・登録日を返却
- ソート: created_at DESC

### 4. 紹介ビジネスロジック（新規ヘルパー）

`src/lib/companies/referral-service.ts`:
- `recordReferral(referralCode: string, newCompanyId: string)`: 紹介記録作成。正規化 → referrer検索 → insert。失敗時は silent（throw しない）
- `processReferralOnApproval(approvedCompanyId: string)`: 承認時の原子的カウント・バッジ更新 + 通知送信
- `calculateReferralBadge(count: number): ReferralBadge | null`: バッジ閾値判定（純粋関数）
- `getReferralList(companyId: string)`: 紹介一覧取得

### 5. 通知テンプレート

- NotificationType に `'referral_success'` を追加
- LINE テンプレート: `【紹介実績】紹介した企業「${companyName}」が本登録されました。`
- アプリ内通知: 既存の `createNotificationsForCompany()` で紹介元企業の全ユーザーに送信

### 6. `ref` と `invite` の同時指定ルール

フロントエンドで `?ref=` と `?invite=` が同時に存在する場合:
- `invite` を優先（既存企業への参加が意図されている）
- `ref` は無視する
- この優先ルールはフロントエンド（サブPlan 2）で実装するが、バックエンドAPIも `referralCode` が渡されても問題なく動作する設計とする

## 実装ステップ

### Step 1: 紹介ビジネスロジック作成
- `src/lib/companies/referral-service.ts` を作成
- `calculateReferralBadge()`, `recordReferral()`, `processReferralOnApproval()`, `getReferralList()` を実装
- `recordReferral()` は referralCode を `normalizeInviteCode()` で正規化してから検索
- **コミットポイント**

### Step 2: 企業作成API修正
- `src/app/api/companies/route.ts` に `referralCode` パラメータ処理を追加
- `src/lib/companies/validation.ts` に referralCode のオプショナルバリデーション追加（string, max 20文字）
- 企業作成成功後に `await recordReferral()` で紹介記録を確実に作成（失敗時は silent）
- **コミットポイント**

### Step 3: 企業承認API修正
- `src/app/api/admin/companies/[id]/approve/route.ts` に `processReferralOnApproval()` 呼び出しを追加
- 承認成功後、fire-and-forget で実行（承認自体の成功を阻害しない）
- `src/types/domain.ts` に `'referral_success'` 通知タイプ追加
- `src/lib/notifications/line-templates.ts` に紹介成功テンプレート追加
- **コミットポイント**

### Step 4: 紹介一覧API作成
- `src/app/api/companies/[id]/referrals/route.ts` を作成
- `requireCompanyAdminFromDb()` で admin 権限チェック → `getReferralList()` → レスポンス
- **コミットポイント**

### Step 5: テスト作成
- `src/__tests__/unit/companies/referral-service.test.ts`:
  - `calculateReferralBadge()` の閾値テスト
- `src/__tests__/integration/companies/referral.test.ts`:
  - 紹介コード付き企業作成 → referrals レコード確認
  - 不正コードで企業作成 → 正常完了（referral なし）
  - 空白・大文字混在コードの正規化確認
  - 企業承認 → referral_count 増加・バッジ更新（原子性確認）
  - 紹介なし企業承認 → カウント変化なし
  - 紹介一覧API のアクセス制御（admin/member/他社）
- **コミットポイント**

## テスト計画

| テスト | 種類 | 確認内容 |
|--------|------|----------|
| calculateReferralBadge | 単体 | 0→null, 2→null, 3→bronze, 9→bronze, 10→silver, 29→silver, 30→gold |
| recordReferral 正常 | 結合 | referrals テーブルにレコード作成 |
| recordReferral 不正コード | 結合 | エラーにならず無視 |
| recordReferral 重複 | 結合 | UNIQUE制約で無視（エラーにしない） |
| recordReferral 正規化 | 結合 | 前後空白・大文字小文字が正しく処理される |
| processReferralOnApproval | 結合 | count+1, badge 更新（原子的） |
| processReferralOnApproval 紹介元suspended | 結合 | カウント更新、通知なし |
| 紹介一覧API admin | 結合 | 正常取得 |
| 紹介一覧API 非admin | 結合 | 403 |

## リスク

- **承認APIの二重実行**: 既存の楽観的ロック（`eq('status', 'provisional')`）で防止済み。2回目の承認は失敗するため、カウントも1回のみ
- **referrals テーブルの UNIQUE(referred_company_id)**: 同一企業への二重紹介記録を DB レベルで防止
- **紹介元企業の削除/無効化**: カウントは更新するが通知は送信しない（suspended チェック）
- **recordReferral の失敗**: silent fail で企業作成自体は成功させる。ログは残す

## codex-delegate レビュー指摘と対応

| 指摘 | 対応 |
|------|------|
| 二重カウント防止手順がない | 既存の楽観的ロック（status=provisional）で防止済みであることを明記 |
| 原子的なcount+badge更新がない | 単一UPDATEのCASE式で原子的に更新する方針を明記 |
| recordReferral の fire-and-forget リスク | await に変更。失敗時は silent |
| ref と invite の同時指定ルール | invite 優先のルールを追加 |
| referralCode の正規化 | 既存の normalizeInviteCode() を再利用 |
| 通知ユーティリティの再利用方針 | 既存の createNotificationsForCompany / sendLineNotificationsForCompany を明記 |
