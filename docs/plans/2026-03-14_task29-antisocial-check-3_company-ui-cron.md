# Task 29-3: 企業側UI・バッジ改善・期限管理Cron

**親Plan**: [task29-antisocial-check.md](./2026-03-14_task29-antisocial-check.md)
**日付**: 2026-03-14
**タグ**: antisocial-check, company-ui, cron, badge

---

## 背景・前提

反社チェック機能のユーザー向け UI と期限管理の自動処理を構築する。

### 依存
- **Sub 1, Sub 2 完了が前提**: DB テーブル、Stripe 決済、管理者承認フローが動作していること
- 既存: `CompanyProfile.tsx`（企業プロフィール表示）
- 既存: `BadgeDisplay.tsx`（バッジ表示）
- 既存: Cron パターン（`/api/cron/receiving-interest-decay`）
- 既存: 通知サービス（`createNotificationsForCompany`, `sendLineNotification`）

---

## 実装ステップ

### Step 1: 企業プロフィールに反社チェックセクション追加

**修正ファイル**: `src/components/company/CompanyProfile.tsx`

反社チェックセクションを「受注意欲」セクションの下に追加:

```tsx
{/* 反社チェック */}
<div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
  <h2 className="mb-2 text-sm font-medium text-gray-500">反社チェック</h2>
  {/* ステータス表示 */}
  {company.antiSocialCheckStatus === 'none' && (
    <>
      <p className="text-sm text-gray-600">未実施</p>
      {userRole === 'admin' && company.status === 'active' && (
        <button onClick={handleApply}>反社チェックを申し込む</button>
      )}
    </>
  )}
  {company.antiSocialCheckStatus === 'pending' && (
    <p className="text-sm text-blue-600">審査中</p>
  )}
  {company.antiSocialCheckStatus === 'verified' && (
    <>
      <div className="flex items-center gap-2">
        <span className="inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">NO反社</span>
        <span className="text-sm text-green-600">認証済み</span>
      </div>
      {company.antiSocialCheckExpiresAt && (
        <p className="text-xs text-gray-500 mt-1">
          有効期限: {new Date(company.antiSocialCheckExpiresAt).toLocaleDateString('ja-JP')}
        </p>
      )}
    </>
  )}
  {company.antiSocialCheckStatus === 'failed' && (
    <>
      <p className="text-sm text-red-600">不合格</p>
      {userRole === 'admin' && company.status === 'active' && (
        <button onClick={handleApply}>再申し込み</button>
      )}
    </>
  )}
</div>
```

**申し込みボタンの動作**:
1. `POST /api/antisocial-check/apply` を呼び出し
2. レスポンスの `checkoutUrl` に `window.location.href` でリダイレクト
3. ローディング状態の管理（二重クリック防止）

**注意**: `CompanyProfile` は現在 Server Component から props を受け取る `'use client'` コンポーネント。
申し込みボタンのクリックハンドラは client-side で処理可能。

**ここでコミット可能**

### Step 2: Stripe 決済結果ページ

**新規ファイル**:
- `src/app/antisocial-check/success/page.tsx`
- `src/app/antisocial-check/cancel/page.tsx`

**success ページ**:
- `searchParams` から `session_id` を取得（Stripe がリダイレクト時に付与）
- メッセージ: 「反社チェックの決済が完了しました。運営による審査が完了次第、結果をお知らせします。」
- 「企業情報に戻る」リンク → `/company`
- 注意: session_id の検証は行わない（Webhook で処理済み。ユーザーへの案内のみ）

**cancel ページ**:
- メッセージ: 「反社チェックの申し込みがキャンセルされました。」
- 「企業情報に戻る」リンク → `/company`

**認証**: `getCurrentUser()` でログイン確認。未ログインは `/auth/login` にリダイレクト。

### Step 3: バッジ表示の有効期限チェック改善

**修正ファイル**: `src/components/search/BadgeDisplay.tsx`

現在の実装は `antiSocialCheckStatus === 'verified'` のみチェック。
有効期限切れの企業にバッジを表示しないよう改善:

```tsx
interface BadgeDisplayProps {
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  antiSocialCheckExpiresAt?: string | null  // 追加
  referralBadge: string | null
}

// バッジ表示条件を更新
if (antiSocialCheckStatus === 'verified') {
  const isExpired = antiSocialCheckExpiresAt
    ? new Date(antiSocialCheckExpiresAt) < new Date()
    : false
  if (!isExpired) {
    badges.push({
      label: 'NO反社',
      className: 'bg-blue-100 text-blue-700',
    })
  }
}
```

**影響範囲**: `BadgeDisplay` を使用している全コンポーネントに `antiSocialCheckExpiresAt` prop を渡す必要がある。
使用箇所を確認:
- `src/components/search/CompanySearchCard.tsx`
- `src/components/search/UserDetailView.tsx`
- `src/components/search/UserSummaryItem.tsx`
- `src/components/projects/CompanyProfile.tsx`（検索結果の企業プロフィール）

各コンポーネントのデータソースで `anti_social_check_expires_at` が取得されているか確認し、
必要に応じて select 句に追加する。

**ここでコミット可能**

### Step 4: 期限管理 Cron エンドポイント

**新規ファイル**: `src/app/api/cron/antisocial-check-expiry/route.ts`

```typescript
// POST /api/cron/antisocial-check-expiry
// 認証: CRON_SECRET Bearer トークン
// 処理 1: 30日前通知
//   1. companies テーブルから anti_social_check_status='verified'
//      AND anti_social_check_expires_at BETWEEN NOW() AND NOW() + 30 days を取得
//   2. 各企業に対して:
//      - createNotificationsForCompany: type='anti_social_expiring'
//      - sendLineNotification: 各ユーザーに LINE 通知
//   3. べき等性: 当日（**UTC日付基準**）既に通知済みかチェック
//      → notifications テーブルで type='anti_social_expiring'
//        AND reference_id = company_id
//        AND created_at >= 当日 UTC 00:00:00
//        のレコードが存在する企業はスキップ
//   4. 各企業の処理を独立（1社のエラーが他に影響しない）
//
// 処理 2: 期限切れ処理
//   1. companies テーブルから anti_social_check_status='verified'
//      AND anti_social_check_expires_at < NOW() を取得
//   2. 各企業の anti_social_check_status を 'none' に、
//      anti_social_check_expires_at を NULL に更新
//   3. anti_social_checks テーブルの対応レコードは 'approved' のまま保持（履歴用）
//   4. anti_social_check_expires_at が NULL の verified レコード（レガシー/移行データ）:
//      期限切れ対象外（NULLは「無期限」として扱う。Cron処理の WHERE 句で自然に除外される）
//   5. ログ出力
//
// レスポンス: { notified: number, expired: number }
```

**Vercel Cron 設定**:

`vercel.json` に追加:
```json
{
  "crons": [
    {
      "path": "/api/cron/receiving-interest-decay",
      "schedule": "0 0 * * *"
    },
    {
      "path": "/api/cron/antisocial-check-expiry",
      "schedule": "0 1 * * *"
    }
  ]
}
```
→ 毎日 UTC 01:00（JST 10:00）に実行。receiving-interest-decay の1時間後。

**べき等性の詳細**:
- **基準日**: UTC 日付で判定（`new Date().toISOString().split('T')[0]` → `YYYY-MM-DD`）
- 30日前通知: 同じ企業に同日2回通知しない。`notifications` テーブルの当日 UTC 00:00 以降のレコードで判定
- 期限切れ: `anti_social_check_status = 'verified'` AND `anti_social_check_expires_at < NOW()` の条件で、既に 'none' に更新済みの企業は対象外
- `anti_social_check_expires_at` が NULL の verified レコード: 期限切れ処理の対象外（WHERE 句の `< NOW()` で NULL は除外される）

### Step 5: テスト + セルフレビュー（Sub 3 + 全体）

**新規ファイル**:
- `src/__tests__/unit/antisocial-check/cron.test.ts`
- `src/__tests__/unit/search/badge-display.test.ts`（既存に追加 or 新規）

| テストケース | 期待結果 |
|------------|---------|
| Cron: 未認証（CRON_SECRET なし） | 401 |
| Cron: 30日以内に期限切れの企業に通知 | 通知作成 + LINE 送信 |
| Cron: 30日超の企業には通知しない | スキップ |
| Cron: 既に当日通知済みの企業はスキップ | 重複通知なし |
| Cron: 期限切れ企業のステータスリセット | status → none, expires_at → null |
| Cron: 期限内の企業はリセットしない | 変更なし |
| BadgeDisplay: verified + 期限内 | NO反社バッジ表示 |
| BadgeDisplay: verified + 期限切れ | NO反社バッジ非表示 |
| BadgeDisplay: verified + expires_at=null | NO反社バッジ表示（レガシーデータ対応） |
| 申し込み: CompanyProfile で申し込みボタン表示（admin + active + none） | ボタン表示 |
| 申し込み: member ロールではボタン非表示 | ボタンなし |

**全体セルフレビュー**:
- [ ] lint / type-check 通過
- [ ] テスト全通過（全サブタスク分）
- [ ] diff 通読
- [ ] Cron のべき等性が保証されていること
- [ ] BadgeDisplay の全使用箇所で expires_at が渡されていること
- [ ] Stripe の秘密情報がクライアントサイドに漏れていないこと
- [ ] vercel.json の cron スケジュールが正しいこと
- [ ] codex-delegate code-reviewer 実行

**ここでコミット & Task 29 完了**
