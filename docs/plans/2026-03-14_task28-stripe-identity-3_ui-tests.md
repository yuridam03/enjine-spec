# Task 28-3: 本人確認 UI + 管理画面ラベル + テスト

**親 Plan:** [docs/plans/2026-03-14_task28-stripe-identity.md](./2026-03-14_task28-stripe-identity.md)
**日付:** 2026-03-14
**タグ:** stripe, identity, ui, admin, test
**ステータス:** 未着手

---

## 背景 / 目的

企業プロフィールページに本人確認セクション（開始ボタン + ステータス表示）を追加する。管理画面のステータス表示を日本語ラベルに改善する。全体のテストを整備する。

## 前提条件・依存

- **Sub 1 完了**: セッション作成 API 実装済み
- **Sub 2 完了**: Webhook + 通知実装済み
- `BadgeDisplay.tsx` が verified 時にバッジ表示する実装済み

## 実装ステップ

### Step 1: IdentityVerificationSection コンポーネント ★コミットポイント

`src/components/company/IdentityVerificationSection.tsx`:

```typescript
'use client'

import { useState } from 'react'

import type { VerificationStatus, UserRole } from '@/types/domain'

interface IdentityVerificationSectionProps {
  identityVerificationStatus: VerificationStatus
  userRole: UserRole
}

const STATUS_CONFIG: Record<string, {
  label: string
  description: string
  badgeClass: string
}> = {
  none: {
    label: '未実施',
    description: '本人確認を行うと認証済みバッジが表示され、信頼性を証明できます。',
    badgeClass: 'bg-gray-100 text-gray-600',
  },
  pending: {
    label: '審査中',
    description: '本人確認書類を審査中です。結果は通知でお知らせします。',
    badgeClass: 'bg-yellow-100 text-yellow-700',
  },
  verified: {
    label: '認証済み',
    description: '本人確認が完了しています。認証済みバッジがプロフィールに表示されています。',
    badgeClass: 'bg-green-100 text-green-700',
  },
  failed: {
    label: '失敗',
    description: '本人確認に失敗しました。再度お試しいただけます。',
    badgeClass: 'bg-red-100 text-red-700',
  },
}

export function IdentityVerificationSection({
  identityVerificationStatus,
  userRole,
}: IdentityVerificationSectionProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const config = STATUS_CONFIG[identityVerificationStatus] ?? STATUS_CONFIG.none

  const canStartVerification =
    userRole === 'admin' &&
    (identityVerificationStatus === 'none' || identityVerificationStatus === 'failed')

  async function handleStartVerification() {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch('/api/identity/create-session', { method: 'POST' })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || '本人確認の開始に失敗しました')
        return
      }

      // Stripe hosted UI へリダイレクト
      window.location.href = data.url
    } catch {
      setError('本人確認の開始に失敗しました。再度お試しください')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-medium text-gray-500">本人確認（Stripe Identity）</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${config.badgeClass}`}>
          {config.label}
        </span>
      </div>
      <p className="text-sm text-gray-600 mb-3">{config.description}</p>

      {error && (
        <p className="text-sm text-red-600 mb-3">{error}</p>
      )}

      {canStartVerification && (
        <button
          onClick={handleStartVerification}
          disabled={loading}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? '処理中...' : identityVerificationStatus === 'failed' ? '本人確認を再試行' : '本人確認を開始'}
        </button>
      )}

      {userRole !== 'admin' && identityVerificationStatus === 'none' && (
        <p className="text-xs text-gray-400">
          本人確認は企業の管理者のみ実施できます。
        </p>
      )}
    </div>
  )
}
```

**状態ごとの表示:**

| status | ラベル | ボタン | 説明 |
|--------|--------|--------|------|
| `none` (admin) | 未実施 | 「本人確認を開始」 | 認証済みバッジの説明 |
| `none` (member) | 未実施 | なし | 「管理者のみ実施できます」 |
| `pending` | 審査中 | なし | 審査中メッセージ |
| `verified` | 認証済み | なし | 完了メッセージ |
| `failed` (admin) | 失敗 | 「本人確認を再試行」 | 再試行を促す |
| `failed` (member) | 失敗 | なし | — |

**コミット**: `feat(task28): add identity verification section component`

### Step 2: CompanyProfile への組み込み ★コミットポイント

`src/components/company/CompanyProfile.tsx`（Client Component: `'use client'` 宣言済み）に `IdentityVerificationSection` を追加。同じ Client Component なのでそのまま import 可能。

受注意欲セクションの後、写真ギャラリーの前に配置:

```typescript
import { IdentityVerificationSection } from './IdentityVerificationSection'

// ... 既存コード ...

{/* 受注意欲セクションの後に追加 */}

{/* 本人確認セクション */}
<IdentityVerificationSection
  identityVerificationStatus={company.identityVerificationStatus}
  userRole={userRole}
/>

{/* 写真ギャラリー */}
```

**コミット**: `feat(task28): integrate identity verification section into company profile`

### Step 3: 管理画面ステータスラベル日本語化 ★コミットポイント

`src/app/admin/companies/[id]/page.tsx` の詳細情報セクション:

現在:
```typescript
<InfoRow label="本人確認" value={company.identityVerificationStatus} />
```

変更後:
```typescript
const IDENTITY_STATUS_LABELS: Record<string, string> = {
  none: '未実施',
  pending: '審査中',
  verified: '認証済み',
  failed: '失敗',
}

const ANTI_SOCIAL_STATUS_LABELS: Record<string, string> = {
  none: '未実施',
  pending: '審査中',
  verified: '認証済み',
  failed: '不合格',
}

// ...

<InfoRow
  label="本人確認"
  value={IDENTITY_STATUS_LABELS[company.identityVerificationStatus] ?? company.identityVerificationStatus}
/>
<InfoRow
  label="反社チェック"
  value={ANTI_SOCIAL_STATUS_LABELS[company.antiSocialCheckStatus] ?? company.antiSocialCheckStatus}
/>
```

**コミット**: `feat(task28): add japanese status labels in admin company detail`

### Step 4: テスト ★コミットポイント

**4-1. IdentityVerificationSection テスト**

`src/__tests__/unit/components/company/IdentityVerificationSection.test.tsx`:

| テスト | 検証内容 |
|--------|---------|
| none + admin | 「本人確認を開始」ボタン表示 |
| none + member | ボタンなし + 「管理者のみ」メッセージ |
| pending | 「審査中」ラベル + ボタンなし |
| verified | 「認証済み」ラベル + ボタンなし |
| failed + admin | 「本人確認を再試行」ボタン表示 |
| ボタンクリック → API 呼び出し | fetch モック + ローディング状態 |
| API エラー時 | エラーメッセージ表示 |
| 未知の status 値 | none と同じ表示（フォールバック） |

**4-2. Webhook テスト**

`src/__tests__/unit/stripe/webhook.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| 署名ヘッダーなし | 400 |
| 署名検証失敗 | 400 |
| verified イベント処理 | DB status = verified, 通知送信 |
| requires_input イベント処理 | DB status = failed, 通知送信 |
| canceled イベント処理 | DB status = failed |
| expired イベント処理 | DB status = failed |
| 冪等性（already verified） | DB 更新スキップ |
| ステータス遷移ガード（verified → failed 防止） | verified 後の failed イベントを無視 |
| session_id 不一致 | 処理スキップ |
| 未知のイベント | 200 返却 |

**テスト用 Webhook 署名生成**: `stripe.webhooks.generateTestHeaderString()` を使用してテスト用の有効な署名ヘッダーを生成する。

**4-3. セッション作成 API テスト**

`src/__tests__/unit/identity/create-session.test.ts`:

| テスト | 検証内容 |
|--------|---------|
| 未認証 | 401 |
| member ロール | 403 |
| provisional 企業 | 403 |
| already pending | 409 |
| already verified | 409 |
| 正常系 | 200 + url |

**コミット**: `test(task28): add identity verification unit tests`

### Step 5: セルフレビュー + 最終検証

```bash
npm run lint
npm run type-check
npm test
npm run build
```

- diff 通読
- 全 AC の実装状態を再確認
- 不要なデバッグコードがないことを確認
- codex-delegate コードレビュー（中規模変更のため）

**最終コミット**: `feat(task28): implement stripe identity verification (Task 28)`

---

## テスト計画（このサブタスク範囲）

Step 4 参照。

---

## 変更ファイル一覧

| ファイル | 操作 |
|---------|------|
| `src/components/company/IdentityVerificationSection.tsx` | 新規 |
| `src/components/company/CompanyProfile.tsx` | 変更（セクション追加） |
| `src/app/admin/companies/[id]/page.tsx` | 変更（ラベル日本語化） |
| `src/__tests__/unit/components/company/IdentityVerificationSection.test.tsx` | 新規 |
| `src/__tests__/unit/stripe/webhook.test.ts` | 新規 |
| `src/__tests__/unit/identity/create-session.test.ts` | 新規 |
