# タスク31-2: 紹介機能 フロントエンド（UI・LINE共有・管理画面）

**親Plan**: docs/plans/2026-03-14_referral-feature.md

## 背景/目的

紹介機能のフロントエンドを実装する。登録フローでの紹介コード連携、企業管理画面での「LINEで紹介する」ボタン・紹介統計表示、紹介件数管理画面を含む。

## 非ゴール

- バックエンドAPI実装（サブPlan 1 で実施済み前提）
- 紹介コードの再生成UI（既存の招待コード再生成で兼用）

## 前提条件・依存

- サブPlan 1（バックエンド）が完了していること
- `POST /api/companies` が `referralCode` パラメータを受け付けること
- `GET /api/companies/[id]/referrals` が紹介一覧を返すこと
- CompanyResponse に `referralCode`, `referralCount`, `referralBadge` が含まれること（既存）
- BadgeDisplay コンポーネントが紹介バッジを表示可能（既存）
- LINE共有URLスキーム: `https://line.me/R/share?text=`

## 設計方針

### 1. 登録フローでの紹介コード連携

- `src/app/(auth)/auth/register/page.tsx`: サーバーコンポーネントで `searchParams` から `ref` を取得し、`CompanySetupFlow` に prop として渡す
  - Next.js App Router の `searchParams` は `Promise<{ [key: string]: string | string[] | undefined }>` 型（await で取得）
- `src/components/auth/CompanySetupFlow.tsx`: `referralCode` prop を受け取り、`NewCompanyForm` に渡す
- `src/components/auth/NewCompanyForm.tsx`: `referralCode` prop を `POST /api/companies` のリクエストボディに含める
- localStorage は使わない（サーバーコンポーネントで searchParams を直接取得し prop で渡すため、ページ遷移で失われない）

### 2. `ref` と `invite` の同時指定ルール

- `?invite=` が存在する場合: 招待フロー優先。`ref` は無視
- `?ref=` のみの場合: 紹介コードとして `NewCompanyForm` に渡す
- どちらもない場合: 通常フロー

### 3. ReferralSection コンポーネント

`src/components/company/ReferralSection.tsx`:
- admin のみ表示
- 紹介コード表示
- 「LINEで紹介する」ボタン（緑色、LINEブランドカラー #06C755）
  - クリック時: `window.open()` で LINE 共有 URL を開く
  - 共有テキスト: `建設業マッチング「エンジン」に登録しませんか？\n${appUrl}/auth/register?ref=${referralCode}`
  - テキストは `encodeURIComponent()` でエンコード
- 紹介統計: 紹介件数 + 現在のバッジ表示
- 「紹介一覧を見る」リンク → `/company/referrals`

### 4. 紹介件数管理画面

`src/app/company/referrals/page.tsx`:
- admin のみアクセス可（非admin はリダイレクト）
- `GET /api/companies/[id]/referrals` から紹介一覧を取得
- テーブル表示:
  - 紹介先企業名
  - 登録日（created_at）
  - ステータス（仮登録 / 本登録）— ステータスに応じた色分けバッジ
- 紹介件数サマリー（全体 / 本登録済み）
- 空状態: 「まだ紹介実績はありません」

### 5. CompanyProfile への統合

`src/components/company/CompanyProfile.tsx`:
- 反社チェックセクションの下に `ReferralSection` を追加
- admin のみ表示

## 実装ステップ

### Step 1: 登録フロー修正（?ref= パラメータ対応）
- `src/app/(auth)/auth/register/page.tsx` で `searchParams` から `ref` と `invite` を取得
- `invite` がある場合は既存フロー、`ref` のみの場合は `CompanySetupFlow` に `referralCode` を渡す
- `CompanySetupFlow` に `referralCode` prop を追加
- `NewCompanyForm` に `referralCode` prop を追加、API リクエストボディに含める
- **コミットポイント**

### Step 2: ReferralSection コンポーネント作成
- `src/components/company/ReferralSection.tsx` を新規作成
- LINE 共有ボタン（`encodeURIComponent` でテキストエンコード）、紹介統計、紹介一覧リンクを含む
- `src/components/company/CompanyProfile.tsx` に統合（admin のみ表示）
- **コミットポイント**

### Step 3: 紹介件数管理画面作成
- `src/app/company/referrals/page.tsx` を新規作成
- admin 権限チェック + 紹介一覧テーブル + サマリー + 空状態表示
- **コミットポイント**

### Step 4: テスト・動作確認
- 登録フローで `?ref=CODE` が正しく API に渡されることの確認
- `?invite=` と `?ref=` 同時指定で invite 優先の確認
- ReferralSection の表示確認（admin / member の出し分け）
- LINE 共有 URL の正しさ検証（`encodeURIComponent` の動作確認）
- 紹介管理画面のデータ表示確認
- lint + type-check 通過
- **コミットポイント**

## テスト計画

| テスト | 種類 | 確認内容 |
|--------|------|----------|
| NewCompanyForm referralCode 送信 | 単体 | API リクエストボディに referralCode が含まれる |
| NewCompanyForm referralCode なし | 単体 | referralCode が undefined/省略される |
| ref + invite 同時指定 | 単体 | invite 優先、ref 無視 |
| ReferralSection admin 表示 | 単体 | admin ロールで LINE 共有ボタン・統計が表示される |
| ReferralSection member 非表示 | 単体 | member ロールで非表示 |
| LINE 共有 URL 形式 | 単体 | `https://line.me/R/share?text=` + エンコード済みメッセージ |
| 紹介管理画面 空状態 | 単体 | 紹介なし時に適切なメッセージ表示 |
| 紹介管理画面 データ表示 | 結合 | API レスポンスが正しくテーブルに表示される |

## リスク

- LINE 共有 URL の文字数制限: メッセージを簡潔に保つ（URL + 1行メッセージ）
- searchParams の型: Next.js App Router では `searchParams` は `Promise` 型。`await` で取得する

## codex-delegate レビュー指摘と対応

| 指摘 | 対応 |
|------|------|
| searchParams の取得方式が不正確 | Promise 型であることを明記、await で取得する方針に修正 |
| ref と invite 同時指定ルール | invite 優先ルールをセクション2として追加 |
| 登録フロー途中で ref が失われるケース | サーバーコンポーネントから prop で渡すため、クライアント遷移では失われない設計を明記 |
