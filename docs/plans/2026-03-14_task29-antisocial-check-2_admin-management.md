# Task 29-2: 運営管理画面（反社チェック管理）

**親Plan**: [task29-antisocial-check.md](./2026-03-14_task29-antisocial-check.md)
**日付**: 2026-03-14
**タグ**: antisocial-check, admin, management

---

## 背景・前提

反社チェック申請の審査を運営管理者が行うための管理画面と API を構築する。

### 依存
- **Sub 1 完了が前提**: `anti_social_checks` テーブル、Stripe 決済フローが動作していること
- 既存: Admin 認証基盤（Task 24）、企業承認パターン（Task 25）
- 既存: 通知サービス（`createNotificationsForCompany`, `sendLineNotification`）

### 後続サブタスクへの影響
- Sub 3: 企業側 UI で承認結果の表示、バッジの有効期限チェック

---

## 実装ステップ

### Step 1: 管理者用 API — 反社チェック申請一覧

**新規ファイル**: `src/app/api/admin/antisocial-checks/route.ts`

```typescript
// GET /api/admin/antisocial-checks
// 認証: getCurrentAdmin()
// クエリパラメータ:
//   - status: 'paid' | 'approved' | 'rejected'（省略時: 'paid'）
//     ※ 'under_review' は廃止。'paid' が審査待ち状態。
//     status バリデーション: 上記3値以外は 400 で拒否
//   - search: 企業名部分一致検索（任意）
// 処理:
//   1. anti_social_checks テーブルを検索（JOIN companies で企業名取得）
//   2. status フィルタ + 企業名検索
//   3. created_at DESC ソート
// レスポンス型:
interface AdminAntiSocialCheckListItem {
  id: string
  companyId: string
  companyName: string
  amount: number
  status: AntiSocialCheckStatus
  rejectionReason: string | null
  expiresAt: string | null
  createdAt: string
}
// レスポンス: { checks: AdminAntiSocialCheckListItem[] }
```

**注意**: Supabase の JOIN は `anti_social_checks` に `companies!inner(name)` で実現するか、
RPC 関数を作成する。service_role ではリレーション取得可能なので `.select('*, companies(name)')` でOK。

### Step 2: 管理者用 API — 承認

**新規ファイル**: `src/app/api/admin/antisocial-checks/[id]/approve/route.ts`

```typescript
// POST /api/admin/antisocial-checks/[id]/approve
// 認証: getCurrentAdmin()
// 処理:
//   1. anti_social_checks のステータス確認（'paid' のみ承認可能）
//   2. 楽観的ロック: .eq('status', 'paid') で更新（2人の管理者が同時操作した場合、後発は 400）
//   3. anti_social_checks を更新:
//      - status = 'approved'
//      - reviewed_by_admin_id = admin.admin_id
//      - reviewed_at = NOW()
//      - expires_at = NOW() + 365 days
//   4. companies を更新:
//      - anti_social_check_status = 'verified'
//      - anti_social_check_expires_at = NOW() + 365 days
//   5. 通知送信（fire-and-forget）:
//      - createNotificationsForCompany: type='company_approved' を流用
//        title/body は反社チェック用にカスタム
//      - 各ユーザーに sendLineNotification
//   6. レスポンス: { check: { id, status, expiresAt } }
// エラー: 400（ステータス不正 or 楽観的ロック競合）, 404（not found）
```

**通知の方針（確定）**:
- **既存 `NotificationType` を流用**: 新規タイプは追加しない
  - 承認時: `type='company_approved'` を使用。title/body でカスタム:
    - title: 「反社チェック認証完了」
    - body: 「反社チェックが承認されました。「NO反社」バッジがプロフィールに表示されます。有効期限: YYYY/MM/DD」
  - 却下時: `type='company_rejected'` を使用。title/body でカスタム:
    - title: 「反社チェック不合格」
    - body: 「反社チェックが不合格となりました。理由: {reason}」
- 通知の `referenceId` には `anti_social_checks.id` を設定
- LINE 通知も同時送信（`sendLineNotification` 使用）

**管理者同時操作の競合対応**:
- 楽観的ロック（`.eq('status', 'paid')`）により、2人の管理者が同時に承認/却下を試みた場合、後発の操作は更新件数 0 → 400 を返す
- エラーメッセージ: 「この申請は既に処理されています」

### Step 3: 管理者用 API — 却下

**新規ファイル**: `src/app/api/admin/antisocial-checks/[id]/reject/route.ts`

```typescript
// POST /api/admin/antisocial-checks/[id]/reject
// 認証: getCurrentAdmin()
// リクエストボディ: { reason: string }（必須, trim() 後 1〜1000 文字）
// 処理:
//   1. anti_social_checks のステータス確認（'paid' のみ却下可能）
//   2. 楽観的ロック: .eq('status', 'paid')（同時操作競合時は 400）
//   3. anti_social_checks を更新:
//      - status = 'rejected'
//      - reviewed_by_admin_id = admin.admin_id
//      - reviewed_at = NOW()
//      - rejection_reason = reason
//   4. companies を更新:
//      - anti_social_check_status = 'failed'
//   5. 通知送信（fire-and-forget）:
//      - title: 「反社チェック不合格」
//      - body: 「反社チェックが不合格となりました。理由: {reason}」
//   6. レスポンス: { check: { id, status, rejectionReason } }
```

**ここでコミット可能**

### Step 4: 管理画面 UI — 反社チェック一覧

**新規ファイル**: `src/app/admin/antisocial-checks/page.tsx`

**UI 構成**:
- タブ切り替え: 「未審査」（paid）「承認済」（approved）「却下」（rejected）
  - デフォルト: 「未審査」
  - ※ `under_review` は廃止。`paid` = 審査待ち
- 企業名検索フィールド
- テーブル表示:
  - 企業名（リンク: `/admin/companies/[companyId]`）
  - 金額
  - 申請日
  - ステータスバッジ
  - 有効期限（approved のみ）
  - 操作ボタン:
    - 未審査（paid）: 「承認」「却下」ボタン
    - 却下: 却下理由表示
- パターン: `src/app/admin/companies/page.tsx` を踏襲
- 承認: confirm ダイアログ → approve API
- 却下: 理由入力モーダル → reject API
- トースト通知: 操作成功/失敗

### Step 5: サイドバー + ダッシュボード更新

**修正ファイル**:
- `src/components/admin/AdminSidebar.tsx`: ナビ項目「反社チェック」追加（ShieldIcon）
- `src/app/admin/page.tsx`: 統計カード「反社チェック待ち」追加（`anti_social_checks` where status = 'paid'）

サイドバー navItems に追加:
```typescript
{ label: '反社チェック', href: '/admin/antisocial-checks', icon: ShieldIcon },
```
位置: 「企業管理」の次（3番目）

ダッシュボード stats に追加:
```typescript
{
  label: '反社チェック待ち',
  count: pendingAntiSocialChecks.count ?? 0,
  href: '/admin/antisocial-checks',
  color: 'bg-indigo-500',
}
```

### Step 6: テスト + セルフレビュー（Sub 2）

**新規ファイル**:
- `src/__tests__/unit/admin/antisocial-checks.test.ts`

| テストケース | 期待結果 |
|------------|---------|
| 未認証で一覧取得 | 401 |
| 非管理者で一覧取得 | 401 |
| 一覧取得（デフォルト status=paid） | 200, paid の申請のみ |
| 一覧取得 search パラメータ | 企業名部分一致 |
| 存在しない申請を承認 | 404 |
| paid 状態の申請を承認 | 200, status → approved, companies status → verified, expires_at 設定 |
| approved 状態の申請を承認 | 400（既に承認済み） |
| rejected 状態の申請を承認 | 400 |
| 承認時に通知が作成される（type=company_approved, カスタムtitle/body） | notifications に INSERT |
| 2人の管理者が同時に承認 | 後発は 400「既に処理済み」 |
| 却下（理由あり） | 200, status → rejected, companies status → failed |
| 却下（理由なし） | 400 |
| 却下（理由が空白のみ） | 400 |
| 却下（理由 1001 文字） | 400 |

セルフレビュー:
- [ ] lint / type-check 通過
- [ ] テスト全通過
- [ ] diff 通読
- [ ] 管理者認証が全 API に適用されていること
- [ ] 楽観的ロックが正しく機能すること
- [ ] 通知送信が fire-and-forget であること

**ここでコミット & セッション区切り可**
