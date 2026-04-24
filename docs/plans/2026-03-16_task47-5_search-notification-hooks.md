# Task 47-5: 検索フィルター統合 + 通知 + 課金フックポイント

**日付:** 2026-03-16
**親Plan:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**依存:** [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md), [task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md)
**タグ:** badge, search, filter, notification, billing-hook
**ステータス:** 実装済み

---

## 背景 / 目的

バッジ認証システムを検索・フィルターに統合し、企画書の「認証済みフィルター」仕様を実装する。バッジ関連の通知テンプレート（in-app + LINE）を追加し、将来の課金連携のためのフックポイントを設計する。

## 前提条件・依存

- Sub1（DB + 型）, Sub2（API）が完了していること
- 既存の `search_companies_and_users` RPC 関数
- 既存の `SearchFilters.tsx` コンポーネント
- 既存の通知テンプレート（`templates.ts`, `line-templates.ts`）

---

## 実装ステップ

### Step 1: 検索 RPC 関数の更新

**ファイル:** `supabase/migrations/20260316100010_update_search_rpc_badges.sql`（新規）

既存の `search_companies_and_users` RPC を更新（`CREATE OR REPLACE FUNCTION`）し、新バッジ対応を追加する。

```sql
-- 新しいパラメータ追加:
--   p_has_any_badge BOOLEAN DEFAULT NULL     -- 1件以上の verified バッジ（認証済みフィルター）
--   p_badge_types TEXT[] DEFAULT NULL        -- 特定バッジタイプで絞り込み（複数指定可）

-- WHERE句に追加するロジック:

-- p_has_any_badge = TRUE の場合:
-- 「identity verified OR antisocial verified（グレースピリオド含む） OR company_badges に verified/expired（グレースピリオド内）が1件以上」
-- グレースピリオド: 期限切れ後30日以内はフィルターに残る（グレーアウト表示）
AND (
  NOT p_has_any_badge OR (
    c.identity_verification_status = 'verified'
    OR (c.anti_social_check_status = 'verified'
        AND (c.anti_social_check_expires_at IS NULL
             OR c.anti_social_check_expires_at > NOW() - INTERVAL '30 days'))
    OR EXISTS (
      SELECT 1 FROM company_badges cb
      WHERE cb.company_id = c.id
        AND cb.status IN ('verified', 'expired')
        AND (cb.expires_at IS NULL
             OR cb.expires_at > NOW() - INTERVAL '30 days')
    )
  )
)

-- p_badge_types が指定された場合:
-- 空配列は「フィルターなし」として扱う（NULL と同義）
-- 指定された全バッジタイプが verified であること
AND (
  p_badge_types IS NULL OR array_length(p_badge_types, 1) IS NULL OR (
    -- identity チェック（legacy）
    (NOT 'identity' = ANY(p_badge_types) OR c.identity_verification_status = 'verified')
    -- antisocial チェック（legacy）
    AND (NOT 'antisocial' = ANY(p_badge_types) OR (
      c.anti_social_check_status = 'verified'
      AND (c.anti_social_check_expires_at IS NULL
           OR c.anti_social_check_expires_at > NOW() - INTERVAL '30 days')
    ))
    -- 新バッジチェック（company_badges）— グレースピリオド内も含む
    AND NOT EXISTS (
      SELECT unnest(p_badge_types) AS bt
      WHERE bt NOT IN ('identity', 'antisocial')
      EXCEPT
      SELECT cb.badge_type FROM company_badges cb
      WHERE cb.company_id = c.id
        AND cb.status IN ('verified', 'expired')
        AND (cb.expires_at IS NULL
             OR cb.expires_at > NOW() - INTERVAL '30 days')
    )
  )
)

-- ソート: 認証済みバッジ数をスコアに加算（タイブレーカー）
-- verified_badge_count = (identity verified ? 1 : 0) + (antisocial verified ? 1 : 0) + company_badges verified count
```

**レスポンスに追加:**
- `verified_badge_count`: 各企業の verified バッジ数（検索結果の表示優先度に使用）

**検証:** RPC テスト（バッジフィルタ有無、複数バッジ指定、期限切れ除外）。

**コミットポイント:** Step 1 完了後

### Step 2: 検索バリデーション + ヘルパー更新

**ファイル:** `src/lib/search/validation.ts`（変更）

```typescript
// 検索パラメータに追加
interface CompanySearchFilterValues {
  // ... 既存フィルター
  hasAnyBadge?: boolean           // 認証済みフィルター
  badgeTypes?: BadgeType[]        // 特定バッジ絞り込み
}

// バリデーションルール追加
// - hasAnyBadge: boolean
// - badgeTypes: BadgeType[] の各要素が有効な BadgeType であること
```

**ファイル:** `src/lib/search/helpers.ts`（変更）

```typescript
// searchResultToResponse に verified_badge_count を追加
interface CompanySearchResult {
  // ... 既存フィールド
  verifiedBadgeCount: number
}
```

**ファイル:** `src/app/api/search/companies/route.ts`（変更）

```typescript
// RPC 呼び出しにパラメータ追加
const { data } = await supabase.rpc('search_companies_and_users', {
  // ... 既存パラメータ
  p_has_any_badge: filters.hasAnyBadge ?? null,
  p_badge_types: filters.badgeTypes ?? null,
})
```

**検証:** API 統合テスト。

**コミットポイント:** Step 2 完了後

### Step 3: SearchFilters UI 更新

**ファイル:** `src/components/search/SearchFilters.tsx`（変更）

```typescript
// フィルター追加:

// 1. 認証済みフィルタートグル（デフォルト ON → 企画書仕様）
// ただし有料プラン未実装の段階では「バッジ1件以上」で代用
<div className="flex items-center gap-2">
  <label className="text-sm font-medium">認証済み企業のみ</label>
  <Toggle
    checked={hasAnyBadge}
    onChange={setHasAnyBadge}
  />
</div>

// 2. 個別バッジフィルター（展開式、既存 badge フィルターの拡張）
// 既存: identityVerified, antiSocialChecked, hasReferralBadge
// 追加: corporateVerified, constructionLicenseVerified, insuranceVerified, ccusVerified, greensiteVerified
// → badgeTypes[] として統合

// 各バッジのチェックボックス（Concept C カラーのドット付き）
{BADGE_DISPLAY_ORDER.map(badgeType => (
  <label key={badgeType} className="flex items-center gap-2 text-sm">
    <input type="checkbox" ... />
    <span style={{ color: BADGE_CONFIGS[badgeType].colors.icon }}>●</span>
    {BADGE_CONFIGS[badgeType].label}
  </label>
))}
```

**デフォルトON/OFF の決定:**
- 企画書: 「初期状態は『認証済みのみ表示』」
- ただし有料プラン未実装 → バッジ保有企業が少ない段階でデフォルトONにすると検索結果がほぼ空になる
- **決定: デフォルト OFF**。定数 `DEFAULT_HAS_ANY_BADGE = false` を `src/lib/search/constants.ts` に定義。有料プラン導入時にこの1箇所を `true` に変更するだけで企画書仕様に移行可能

**検証:** フィルター操作テスト。

**コミットポイント:** Step 3 完了後

### Step 4: バッジ関連通知テンプレート

**ファイル:** `src/lib/notifications/templates.ts`（変更）

```typescript
// NOTIFICATION_TEMPLATES に追加
badge_application_submitted: {
  title: '新しいバッジ申請があります',
  bodyTemplate: '{companyName} が {badgeTypeLabel} バッジを申請しました',
},
badge_application_approved: {
  title: 'バッジが承認されました',
  bodyTemplate: '{badgeTypeLabel} バッジが承認されました。プロフィールに表示されます',
},
badge_application_rejected: {
  title: 'バッジ申請が差し戻されました',
  bodyTemplate: '{badgeTypeLabel} バッジの申請が差し戻されました。理由: {reason}',
},
badge_expiring: {
  title: 'バッジの有効期限が近づいています',
  bodyTemplate: '{badgeTypeLabel} バッジの有効期限が {daysLeft} 日後に切れます。更新をお願いします',
},
```

**ファイル:** `src/lib/notifications/helpers.ts`（変更）

```typescript
// getNotificationLink に追加
case 'badge_application_submitted':
  return '/admin/badge-applications'  // Admin向け
case 'badge_application_approved':
case 'badge_application_rejected':
case 'badge_expiring':
  return '/company/badges'  // 企業向け
```

**検証:** テンプレートの型チェック、遷移先リンクのテスト。

**コミットポイント:** Step 4 完了後

### Step 5: LINE 通知テンプレート

**ファイル:** `src/lib/notifications/line-templates.ts`（変更）

```typescript
// LINE_TEMPLATES に追加
badge_application_approved: {
  title: '【バッジ承認】',
  body: '{badgeTypeLabel} バッジが承認されました。\nプロフィールに表示されます。\n\n建設円陣で確認する',
  action: { type: 'uri', uri: '{appUrl}/company/badges' },
},
badge_application_rejected: {
  title: '【バッジ差し戻し】',
  body: '{badgeTypeLabel} バッジの申請が差し戻されました。\n理由: {reason}\n\n修正して再申請できます。',
  action: { type: 'uri', uri: '{appUrl}/company/badges' },
},
badge_expiring: {
  title: '【バッジ期限】',
  body: '{badgeTypeLabel} バッジの有効期限が {daysLeft} 日後に切れます。\n期限が切れるとグレーアウト表示になり、30日後に検索結果から除外されます。\n\n更新する',
  action: { type: 'uri', uri: '{appUrl}/company/badges' },
},
```

**注意:** `badge_application_submitted` は管理者向けなので LINE 通知は送信しない（管理者は LINE 連携対象外）。

**検証:** テンプレートの型チェック、プレースホルダー展開テスト。

**コミットポイント:** Step 5 完了後

### Step 6: 課金フックポイント設計

**ファイル:** `src/lib/badges/billing-hooks.ts`（新規）

```typescript
/**
 * 課金フックポイント — バッジ承認時に呼ばれるコールバック
 *
 * 企画書: 「書類1件確認済みで課金スタート」
 * → 最初のバッジが approved になった時点で課金を開始する
 *
 * 現時点（Task 47）ではスタブ実装。
 * 課金タスクで実装を差し替える。
 */

export interface BillingHookContext {
  companyId: string
  badgeType: BadgeType
  isFirstBadge: boolean       // この企業の最初の verified バッジか
  totalVerifiedCount: number  // 承認後のバッジ数
}

/**
 * バッジ承認後に呼ばれるフック
 * スタブ: ログ出力のみ
 */
export async function onBadgeApproved(context: BillingHookContext): Promise<void> {
  if (context.isFirstBadge) {
    console.log(
      `[billing-hook] First badge approved for company ${context.companyId}. ` +
      `Badge type: ${context.badgeType}. Billing start trigger point.`
    )
    // TODO: 課金タスクで以下を実装
    // 1. Stripe Subscription 作成
    // 2. 無料期間の開始（初月無料の場合）
    // 3. 課金開始通知
  }
}

/**
 * バッジ期限切れ後に呼ばれるフック
 * スタブ: ログ出力のみ
 */
export async function onAllBadgesExpired(companyId: string): Promise<void> {
  console.log(
    `[billing-hook] All badges expired for company ${companyId}. ` +
    `Subscription cancellation trigger point.`
  )
  // TODO: 課金タスクで以下を実装
  // 1. Stripe Subscription の一時停止 or キャンセル検討
  // 2. フィルター除外の最終確認
}
```

**呼び出し箇所:**
- `approveBadgeApplication()` 内（Sub2 で実装済み）で `onBadgeApproved()` を呼び出し
- `badge-expiration` cron（Sub3 で実装済み）の status='none' 遷移時に `onAllBadgesExpired()` を呼び出し

**検証:** スタブのログ出力テスト。`isFirstBadge` の判定ロジックテスト。

**コミットポイント:** Step 6 完了後 `feat(task47-5): add search/filter integration, notifications, and billing hooks`

---

## テスト計画

### ユニットテスト
- 検索バリデーション: hasAnyBadge, badgeTypes パラメータ
- 通知テンプレート: 全バッジ通知タイプのプレースホルダー展開
- `getNotificationLink`: バッジ通知タイプの遷移先
- `onBadgeApproved`: `isFirstBadge` 判定ロジック

### 統合テスト
| テスト | 検証内容 |
|--------|---------|
| 検索 API + hasAnyBadge=true | verified バッジ1件以上の企業のみ返る |
| 検索 API + badgeTypes=['ccus'] | CCUS verified の企業のみ返る |
| 検索 API + 期限切れバッジ | 期限切れバッジは verified 扱いしない |
| 検索 API + legacy バッジ | identity/antisocial のフィルターが引き続き動作 |
| 通知送信 | バッジ承認時に in-app + LINE 通知が送信される |

### RPC テスト
- `p_has_any_badge = TRUE`: identity/antisocial/company_badges のいずれかが verified
- `p_has_any_badge = TRUE` + グレースピリオド内バッジ: フィルターに残ること
- `p_has_any_badge = TRUE` + グレースピリオド超過バッジ: フィルターから除外
- `p_badge_types = ['identity', 'ccus']`: 両方 verified の企業のみ
- `p_badge_types = []`（空配列）: フィルターなしと同等（全企業返る）
- `p_badge_types = NULL`: フィルターなしと同等
- 期限切れバッジの除外（expires_at < NOW() - 30 days）
- グレースピリオド内バッジの包含（NOW() - 30 days < expires_at < NOW()）
- legacy antisocial バッジのグレースピリオド判定
- verified_badge_count の正確性
