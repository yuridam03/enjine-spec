# Task 47-3: Concept C バッジ表示 + 期限管理

**日付:** 2026-03-16
**親Plan:** [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md)
**依存:** [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md)
**タグ:** badge, ui, concept-c, design, cron, expiration
**ステータス:** 未着手

---

## 背景 / 目的

企画書 Section 9「Concept C カラータグ型」に基づき、既存の BadgeDisplay.tsx を全面改修する。7種のバッジを統一デザインで表示し、期限切れバッジのグレーアウト、期限管理 Cron を実装する。

## 前提条件・依存

- Sub1（型定義 + ヘルパー）が完了していること
- 既存 `BadgeDisplay.tsx` の props 互換を維持（段階的移行）
- Task 45 のデザインシステム（Tailwind ブランドカラー）に準拠
- 企画書のカラーコードに従う

---

## 実装ステップ

### Step 1: バッジ設定システム

**ファイル:** `src/lib/badges/config.ts`（新規）

```typescript
import type { BadgeType } from '@/types/domain'

export interface BadgeConfig {
  type: BadgeType
  label: string
  colors: {
    bg: string       // 背景色 hex
    border: string    // ボーダー色 hex
    text: string      // テキスト色 hex
    icon: string      // アイコン色 hex
  }
  // 期限切れ時の色
  expiredColors: {
    bg: string
    border: string
    text: string
    icon: string
  }
}
// 注意: ダークモードは Task 45 で削除済み。ダークモード色は含めない。

export const BADGE_CONFIGS: Record<BadgeType, BadgeConfig> = {
  identity: {
    type: 'identity',
    label: '本人確認済',
    colors: {
      bg: '#e8f0f8', border: '#bed0e8', text: '#3d6b99', icon: '#5a8abb',
    },
    expiredColors: { bg: '#f0f0f0', border: '#d0d0d0', text: '#808080', icon: '#a0a0a0' },
  },
  corporate: {
    type: 'corporate',
    label: '法人確認済',
    colors: {
      bg: '#e6f3ec', border: '#b4d9c2', text: '#2d6b46', icon: '#48a06b',
    },
    expiredColors: { bg: '#f0f0f0', border: '#d0d0d0', text: '#808080', icon: '#a0a0a0' },
  },
  construction_license: {
    type: 'construction_license',
    label: '建設業許可',
    colors: {
      bg: '#f5f0e8', border: '#ddd0b0', text: '#7a6530', icon: '#a0883d',
    },
    expiredColors: { bg: '#f0f0f0', border: '#d0d0d0', text: '#808080', icon: '#a0a0a0' },
  },
  insurance: {
    type: 'insurance',
    label: '保険加入',
    colors: {
      bg: '#f0eaf8', border: '#cfc0e0', text: '#5a3d80', icon: '#7b58a8',
    },
    expiredColors: { bg: '#f0f0f0', border: '#d0d0d0', text: '#808080', icon: '#a0a0a0' },
  },
  ccus: {
    type: 'ccus',
    label: 'CCUS登録',
    colors: {
      bg: '#e8f4f8', border: '#b0d4e0', text: '#2d6070', icon: '#4890a8',
    },
    expiredColors: { bg: '#f0f0f0', border: '#d0d0d0', text: '#808080', icon: '#a0a0a0' },
  },
  greensite: {
    type: 'greensite',
    label: 'グリーンサイト',
    colors: {
      bg: '#ebf5eb', border: '#b8d8b8', text: '#3a6b3a', icon: '#58a058',
    },
    expiredColors: { bg: '#f0f0f0', border: '#d0d0d0', text: '#808080', icon: '#a0a0a0' },
  },
  antisocial: {
    type: 'antisocial',
    label: '反社チェック済',
    colors: {
      bg: '#fdeaea', border: '#f0c0c0', text: '#993d3d', icon: '#c05050',
    },
    expiredColors: { bg: '#f0f0f0', border: '#d0d0d0', text: '#808080', icon: '#a0a0a0' },
  },
}

// バッジの表示順（企画書準拠）
export const BADGE_DISPLAY_ORDER: BadgeType[] = [
  'identity', 'corporate', 'construction_license',
  'insurance', 'ccus', 'greensite', 'antisocial',
]
```

**検証:** 型チェック通過。

**コミットポイント:** Step 1 完了後

### Step 2: チェックアイコン SVG コンポーネント

**ファイル:** `src/components/badges/BadgeCheckIcon.tsx`（新規）

```typescript
// Concept C デザイン: 左端のカラー丸チェックアイコン
// 正常: ✓ チェックマーク（円形背景）
// 期限切れ: ! エクスクラメーション（円形背景、グレー）

interface BadgeCheckIconProps {
  color: string       // アイコン色（hex）
  expired?: boolean   // 期限切れ時は「!」表示
  size?: number       // デフォルト 14px
}

export function BadgeCheckIcon({ color, expired, size = 14 }: BadgeCheckIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none">
      <circle cx="7" cy="7" r="6" fill={color} opacity="0.2" />
      {expired ? (
        // ! マーク
        <path d="M7 4v3.5M7 9.5v.5" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      ) : (
        // ✓ チェックマーク
        <path d="M4.5 7l2 2 3-3.5" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}
```

**検証:** Storybook または手動で表示確認。

**コミットポイント:** Step 2 完了後

### Step 3: BadgeDisplay コンポーネント全面改修

**ファイル:** `src/components/search/BadgeDisplay.tsx`（変更）

**旧 props 互換:**

```typescript
// 旧 props（既存コード互換のため維持）
interface LegacyBadgeDisplayProps {
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  antiSocialCheckExpiresAt?: string | null
  referralBadge: string | null
}

// 新 props（統一バッジビュー）
interface UnifiedBadgeDisplayProps {
  badges: UnifiedBadgeInfo[]
  referralBadge?: string | null
  size?: 'sm' | 'md'           // sm: 検索結果, md: プロフィール
}

type BadgeDisplayProps = LegacyBadgeDisplayProps | UnifiedBadgeDisplayProps
```

**デザイン仕様（Concept C 準拠）:**

```tsx
// 各バッジタグ
<span
  style={{
    backgroundColor: isExpired ? config.expiredColors.bg : config.colors.bg,
    borderColor: isExpired ? config.expiredColors.border : config.colors.border,
    color: isExpired ? config.expiredColors.text : config.colors.text,
  }}
  className="inline-flex items-center gap-1 rounded-[20px] border px-3 py-[5px] text-[11px] font-medium leading-none"
>
  <BadgeCheckIcon
    color={isExpired ? config.expiredColors.icon : config.colors.icon}
    expired={isExpired}
  />
  {config.label}
</span>

// コンテナ
<div className="flex flex-wrap gap-1.5">
  {/* バッジを BADGE_DISPLAY_ORDER 順に表示 */}
</div>
```

**表示ロジック:**
1. `badges` props（UnifiedBadgeInfo[]）がある場合は新デザインで表示
2. legacy props の場合は内部で UnifiedBadgeInfo[] に変換してから表示
3. `status === 'verified'` のバッジのみ表示
4. `isExpired === true`（期限切れ）のバッジはグレーアウトで表示
5. `isGracePeriod === false`（期限切れ後30日超）のバッジは非表示
6. 紹介バッジは既存のデザインを維持（Concept C 対象外）
7. バッジが0件の場合は `null` を返す

**検証:** 7種 × (正常/期限切れ/非表示) のスナップショットテスト。legacy props 互換テスト。

**コミットポイント:** Step 3 完了後

### Step 4: Tailwind カスタムカラー設定

**ファイル:** `tailwind.config.ts`（変更）

バッジの色は hex 値を直接 style 属性に渡すため、Tailwind カスタムカラーとしては追加しない。

実際の実装では `style={{ backgroundColor: ... }}` でインライン指定するため、Tailwind の purge で消える心配がない。

**注意:** Tailwind のクラスベースではなく `style` 属性を使う理由:
- 企画書指定の hex 値を正確に反映するため
- 7種 × 3色（bg/border/text）× 正常/期限切れ = 42色をTailwindに登録するのは過剰
- ダークモードは Task 45 で削除済みのため考慮不要

**検証:** 既存 Tailwind ビルドが壊れないことを確認。

**コミットポイント:** Step 3 と合わせて

### Step 5: バッジ期限管理 Cron

**ファイル:** `src/app/api/cron/badge-expiration/route.ts`（新規）

```
POST /api/cron/badge-expiration
  認証: CRON_SECRET Bearer トークン
  処理:
    1. company_badges WHERE status='verified' AND expires_at IS NOT NULL を走査
    2. 期限切れ（expires_at < NOW()）:
       - status → 'expired'
       - 企業通知なし（期限切れはグレーアウト表示で自明）
    3. 30日前通知（expires_at BETWEEN NOW() AND NOW() + 30 days）:
       - badge_expiring 通知送信（in-app + LINE）
       - べき等性: 通知日をmetadataに記録し、同日の重複通知を防止
    4. グレースピリオド終了（expires_at < NOW() - 30 days）:
       - status → 'none'（フィルターから完全除外）
  レスポンス: { processed: number, expired: number, notified: number, removed: number }
```

**レガシーバッジ（antisocial）のグレースピリオド:**
- `companies.anti_social_check_expires_at` も同じ cron で走査する
- 期限切れ判定: `anti_social_check_expires_at < NOW()` → `anti_social_check_status` は変更しない（既存フロー維持）
- グレースピリオド判定は統一バッジビューサービス側で `isBadgeInGracePeriod()` を使って判定
- identity バッジは `expires_at` を持たないためスキップ

**べき等性設計:**
- 30日前通知: `metadata.last_expiry_notification_date` を UTC 日付で記録。同日付なら再通知しない
- expires_at が NULL のバッジはスキップ

**vercel.json 設定:**
```json
{
  "crons": [
    {
      "path": "/api/cron/badge-expiration",
      "schedule": "0 1 * * *"
    }
  ]
}
```

**検証:** Cron の単体テスト（期限切れ/30日前/グレース終了の各パターン）。

**コミットポイント:** Step 5 完了後

### Step 6: 企業プロフィールへのバッジセクション統合

**ファイル:** `src/components/company/CompanyBadgeSection.tsx`（新規）

企業プロフィールページに表示するバッジセクション。全7種のバッジを一覧表示し、各バッジの取得状態（取得済み/審査中/未取得/期限切れ）を表示する。

```typescript
interface CompanyBadgeSectionProps {
  companyId: string
  badges: UnifiedBadgeInfo[]
  isOwner: boolean  // 自社プロフィールの場合は申請リンクを表示
}
```

表示:
- 取得済み（verified）: Concept C カラータグ + 取得日
- 審査中（pending）: グレータグ + 「審査中」ラベル
- 期限切れ（expired）: グレーアウトタグ + 「期限切れ」ラベル + 更新リンク
- 未取得（none）: 薄いタグ + 「未取得」ラベル + (isOwner ? 申請リンク : なし)

**検証:** コンポーネントテスト（全状態パターン）。

**コミットポイント:** Step 6 完了後 `feat(task47-3): add Concept C badge display and expiration management`

---

## テスト計画

### ユニットテスト
- `BadgeCheckIcon`: 正常/期限切れのSVG出力
- `BadgeDisplay`: legacy props → 新デザイン変換
- `BadgeDisplay`: UnifiedBadgeInfo[] → 7種表示
- `BadgeDisplay`: 期限切れグレーアウト
- `BadgeDisplay`: グレースピリオド終了で非表示
- `CompanyBadgeSection`: 全状態パターン（verified/pending/expired/none）

### Cron テスト
- 期限切れバッジの status 更新
- 30日前通知の送信 + べき等性
- グレースピリオド終了の status 更新
- expires_at NULL のスキップ
