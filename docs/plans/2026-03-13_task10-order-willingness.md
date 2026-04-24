# Task 10: 受注意欲機能実装 Plan

**日付:** 2026-03-13
**タグ:** company, receiving-interest, cron, auto-degradation
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリにおいて、企業が自社の「受注意欲」を3段階（今すぐ欲しい / 少し先で欲しい / タイミング合えば）で設定できる機能を実装する。

受注意欲は企業・ユーザー検索（Task 18）のデフォルトソート順に使用されるため、鮮度が重要である。放置された高い受注意欲が検索結果を汚染しないよう、一定期間後に自動的に「タイミング合えば」に劣化する仕組みを組み込む。

**Requirements 準拠:**
- Req 2.8: 受注意欲を3段階から選択
- Req 2.9: 「今すぐ欲しい」→ 2週間後に「タイミング合えば」に自動変更
- Req 2.10: 「少し先で欲しい」→ 4週間後に「タイミング合えば」に自動変更
- Req 2.11: いつでも手動再設定可、再設定時に期限リセット

## 非ゴール（今回やらないこと）

- 企業管理画面全体の UI レイアウト（Task 9）
- 企業・ユーザー検索での受注意欲ソート実装（Task 18）
- 受注意欲変更時の通知送信（要件に含まれない）
- 受注意欲の変更履歴管理（要件に含まれない）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - companies テーブル作成済み: `receiving_interest TEXT NOT NULL DEFAULT 'if_timing'`
  - `receiving_interest_set_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` カラム作成済み
  - `idx_companies_receiving_interest ON companies(receiving_interest, receiving_interest_set_at)` インデックス作成済み
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - receiving_interest を PATCH /api/companies/[id] の更新不可フィールドとして明示的に除外
  - 企業取得レスポンスに `receivingInterest` / `receivingInterestSetAt` を含む設計
  - `getCurrentUser()` による認証パターン、`createAdminClient()` による DB 操作パターンを踏襲
  - `companyRowToResponse()` ヘルパーで snake_case → camelCase 変換

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- **Task 8（企業CRUD API）が実装済みであること** — `companyRowToResponse()`, `getCurrentUser()`, `createAdminClient()` に依存
- DB スキーマは変更不要（receiving_interest, receiving_interest_set_at カラム・インデックスが既存）
- design.md の型定義: `type ReceivingInterest = 'urgent' | 'soon' | 'if_timing'`
- DB の `receiving_interest` カラムには CHECK 制約がないため、アプリケーション層でバリデーションする

---

## 設計方針

### 採用案: 専用 API エンドポイント + Vercel Cron Job

#### API エンドポイント

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| PATCH | `/api/companies/[id]/receiving-interest` | 受注意欲の手動設定 | 認証済み + SMS認証済み + 自社 + admin |
| POST | `/api/cron/receiving-interest-decay` | 受注意欲の自動劣化（cron） | CRON_SECRET ヘッダー |

**専用エンドポイントにする理由:**
- 受注意欲の設定は `receiving_interest_set_at` のタイムスタンプリセットを伴う固有のビジネスロジックを持つ
- Task 8 の PATCH /api/companies/[id] とは関心事が異なる（プロフィール更新 vs ステータス管理）
- 将来的に受注意欲変更の通知やログを追加する際の拡張点が明確になる

#### 受注意欲設定フロー

```
[ユーザー] PATCH /api/companies/[id]/receiving-interest
  Body: { "receivingInterest": "urgent" | "soon" | "if_timing" }
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id === params.id チェック（不一致 → 403）
4. role === 'admin' チェック（非admin → 403）
5. receivingInterest バリデーション（invalid → 400）
6. DB UPDATE:
   - receiving_interest = 入力値
   - receiving_interest_set_at = NOW()
7. レスポンス: 200 OK + 更新後の企業データ
```

#### 自動劣化 Cron Job

```
Vercel Cron → POST /api/cron/receiving-interest-decay
  Header: Authorization: Bearer ${CRON_SECRET}
  ↓
1. CRON_SECRET 検証（不一致 or 未設定 → 401）
2. SQL 実行:
   UPDATE companies
   SET receiving_interest = 'if_timing',
       receiving_interest_set_at = NOW()
   WHERE (
     (receiving_interest = 'urgent' AND receiving_interest_set_at < NOW() - INTERVAL '14 days')
     OR
     (receiving_interest = 'soon' AND receiving_interest_set_at < NOW() - INTERVAL '28 days')
   );
3. 更新件数をログ出力（0件の場合も正常）
4. レスポンス: 200 OK + { updated: number, details: { urgent: number, soon: number } }
```

**Cron 認証方式（確定）:**

Vercel Cron Jobs は、環境変数 `CRON_SECRET` が設定されている場合、リクエストに
`Authorization: Bearer <CRON_SECRET>` ヘッダーを自動付与する（[Vercel 公式ドキュメント](https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs)準拠）。

エンドポイント側では以下のパターンで検証する:

```typescript
const authHeader = request.headers.get('authorization')
if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}
```

**`CRON_SECRET` 未設定時の挙動:**
- `process.env.CRON_SECRET` が undefined → `Bearer undefined` との比較になり、全リクエストが 401
- これは意図的な fail-closed 設計（未設定 = 全拒否）
- デプロイ時に `CRON_SECRET` の設定漏れを防ぐため、README またはデプロイチェックリストに記載する

**Cron スケジュール:** 毎日 00:00 UTC（日本時間 09:00）

**vercel.json 設定（新規作成 — 既存ファイルなし確認済み）:**
```json
{
  "crons": [
    {
      "path": "/api/cron/receiving-interest-decay",
      "schedule": "0 0 * * *"
    }
  ]
}
```

> 将来 vercel.json に他の設定（rewrites, headers 等）が追加される場合は、crons セクションとマージすること。

#### UI コンポーネント

企業管理画面内に配置する受注意欲選択コンポーネント:

```
┌─────────────────────────────────────┐
│ 受注意欲                             │
│                                     │
│ [🔴 今すぐ欲しい] [🟡 少し先で欲しい] [⚪ タイミング合えば] │
│                                     │
│ 現在: 今すぐ欲しい（2026-03-13 設定） │
│ ※ 2週間後（2026-03-27）に            │
│   自動的に「タイミング合えば」に変更    │
└─────────────────────────────────────┘
```

- 3つのボタン/ラジオボタン形式（現在の選択をハイライト）
- 設定日時を表示
- urgent/soon の場合、自動劣化の予定日を表示
- 選択変更時に確認なしで即時反映（UX の軽快さ重視）
- 更新中は楽観的 UI 更新 + エラー時にロールバック

### 見送った案

#### 案 A: PATCH /api/companies/[id] を拡張して receiving_interest を受け付ける

Task 8 の企業更新 API に receiving_interest フィールドを追加する案。

**見送り理由:**
- receiving_interest_set_at のタイムスタンプ自動更新ロジックが企業プロフィール更新に紛れ込む
- Task 8 が「更新不可フィールド」として明示的に除外しているため、設計一貫性が崩れる
- 受注意欲の変更は企業プロフィール編集とは異なるユーザーアクション

#### 案 B: Supabase Edge Function で cron を実装する

Supabase の Edge Functions + pg_cron を使用する案。

**見送り理由:**
- プロジェクトに Edge Functions のディレクトリ・設定が存在しない
- Vercel Cron のほうが Next.js API Route として統一的にテスト可能
- Edge Functions は Deno ランタイムであり、技術スタックが分散する
- design.md の Scheduled Jobs セクションは実装方式を指定していない

#### 案 C: pg_cron で DB 内完結にする

PostgreSQL の pg_cron 拡張を使い、SQL 関数を定期実行する案。

**見送り理由:**
- ローカル開発環境（Supabase CLI）で pg_cron の動作確認が困難
- ログ出力やエラーハンドリングがアプリケーション層に比べて限定的
- Vercel Cron ならデプロイ・監視・ログが Vercel ダッシュボードで統一管理できる

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `src/app/api/companies/[id]/receiving-interest/route.ts` | PATCH — 受注意欲の手動設定 |
| `src/app/api/cron/receiving-interest-decay/route.ts` | POST — 受注意欲の自動劣化（cron） |
| `src/components/company/receiving-interest-selector.tsx` | 受注意欲選択 UI コンポーネント |
| `vercel.json` | Vercel Cron Job スケジュール設定 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/app/(protected)/company/page.tsx` ※ | 受注意欲コンポーネントを企業管理画面に配置（Task 9 で画面が存在する場合） |
| `.env.example` | `CRON_SECRET` 環境変数を追加 |

※ 企業管理画面（Task 9）が未実装の場合、UI コンポーネントのみ作成し、画面への配置は Task 9 と統合する。

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/companies/receiving-interest.test.ts` | バリデーション・劣化ロジックの単体テスト |
| `src/__tests__/integration/companies/receiving-interest.test.ts` | API エンドポイントの統合テスト |

---

## 実装ステップ

### Step 1: 受注意欲バリデーション関数

`src/lib/companies/validation.ts` に追加（Task 8 で作成済みのファイル）:

```typescript
const VALID_RECEIVING_INTERESTS = ['urgent', 'soon', 'if_timing'] as const
type ReceivingInterest = (typeof VALID_RECEIVING_INTERESTS)[number]

export function validateReceivingInterestInput(
  body: unknown
): { receivingInterest: ReceivingInterest } | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }
  const { receivingInterest } = body as Record<string, unknown>
  if (!receivingInterest || typeof receivingInterest !== 'string') {
    return { error: 'receivingInterest is required' }
  }
  if (!VALID_RECEIVING_INTERESTS.includes(receivingInterest as ReceivingInterest)) {
    return { error: `receivingInterest must be one of: ${VALID_RECEIVING_INTERESTS.join(', ')}` }
  }
  return { receivingInterest: receivingInterest as ReceivingInterest }
}
```

**テスト**: 正常な3値の通過、無効値の拒否、型不正の拒否

**検証**: テスト全通過

### Step 2: PATCH /api/companies/[id]/receiving-interest 実装

`src/app/api/companies/[id]/receiving-interest/route.ts`:

> **params の型について**: Next.js 15 以降の App Router では、Route Handler の `params` は `Promise<{ id: string }>` 型であり `await` が必要。本プロジェクトは Next.js 16.1.6 を使用しており、Task 8 の API Routes と同じパターンを踏襲する。

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateReceivingInterestInput } from '@/lib/companies/validation'
import { companyRowToResponse } from '@/lib/companies/helpers'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1. 認証
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 2. SMS 認証済み
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params

  // 3. 自社チェック
  if (user.company_id !== id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // 4. admin チェック
  if (user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin role required' }, { status: 403 })
  }

  // 5. バリデーション
  const body = await request.json()
  const validated = validateReceivingInterestInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 6. DB 更新（receiving_interest + receiving_interest_set_at リセット）
  const supabase = createAdminClient()
  const { data: company, error } = await supabase
    .from('companies')
    .update({
      receiving_interest: validated.receivingInterest,
      receiving_interest_set_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Receiving interest update failed:', error)
    return NextResponse.json({ error: 'Failed to update receiving interest' }, { status: 500 })
  }

  // company が null の場合は、id に対応する企業が存在しない
  // （自社チェック済みのため通常到達しないが、DB 不整合時の安全策）
  if (!company) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  return NextResponse.json({ company: companyRowToResponse(company) })
}
```

**検証**: 手動 curl テスト

**コミット可能ポイント**: `feat: add receiving interest update API endpoint`

### Step 3: 自動劣化 Cron Job 実装

`src/app/api/cron/receiving-interest-decay/route.ts`:

```typescript
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: NextRequest) {
  // 1. CRON_SECRET 検証
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()

  // 2. urgent → if_timing（2週間経過）
  const { count: urgentCount, error: urgentError } = await supabase
    .from('companies')
    .update({
      receiving_interest: 'if_timing',
      receiving_interest_set_at: new Date().toISOString(),
    })
    .eq('receiving_interest', 'urgent')
    .lt('receiving_interest_set_at', new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString())
    .select('id', { count: 'exact', head: true })

  if (urgentError) {
    console.error('Urgent decay failed:', urgentError)
  }

  // 3. soon → if_timing（4週間経過）
  const { count: soonCount, error: soonError } = await supabase
    .from('companies')
    .update({
      receiving_interest: 'if_timing',
      receiving_interest_set_at: new Date().toISOString(),
    })
    .eq('receiving_interest', 'soon')
    .lt('receiving_interest_set_at', new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString())
    .select('id', { count: 'exact', head: true })

  if (soonError) {
    console.error('Soon decay failed:', soonError)
  }

  const totalUpdated = (urgentCount ?? 0) + (soonCount ?? 0)
  console.log(`Receiving interest decay: ${totalUpdated} companies updated (urgent: ${urgentCount ?? 0}, soon: ${soonCount ?? 0})`)

  return NextResponse.json({
    updated: totalUpdated,
    details: {
      urgent: urgentCount ?? 0,
      soon: soonCount ?? 0,
    },
  })
}
```

`vercel.json`（新規作成）:

```json
{
  "crons": [
    {
      "path": "/api/cron/receiving-interest-decay",
      "schedule": "0 0 * * *"
    }
  ]
}
```

`.env.example` に `CRON_SECRET` を追加。

**検証**: CRON_SECRET あり/なしでの curl テスト

**コミット可能ポイント**: `feat: add receiving interest auto-decay cron job`

### Step 4: UI コンポーネント実装

`src/components/company/receiving-interest-selector.tsx`:

```typescript
'use client'

import { useState, useCallback } from 'react'

type ReceivingInterest = 'urgent' | 'soon' | 'if_timing'

interface Props {
  companyId: string
  currentInterest: ReceivingInterest
  setAt: string // ISO 8601
}

const OPTIONS = [
  { value: 'urgent' as const, label: '今すぐ欲しい', decayDays: 14 },
  { value: 'soon' as const, label: '少し先で欲しい', decayDays: 28 },
  { value: 'if_timing' as const, label: 'タイミング合えば', decayDays: null },
]

export function ReceivingInterestSelector({ companyId, currentInterest, setAt }: Props) {
  const [interest, setInterest] = useState(currentInterest)
  const [loading, setLoading] = useState(false)
  const [interestSetAt, setInterestSetAt] = useState(setAt)

  const handleSelect = useCallback(async (value: ReceivingInterest) => {
    if (value === interest || loading) return

    const prev = { interest, setAt: interestSetAt }
    setInterest(value) // 楽観的更新
    setLoading(true)

    try {
      const res = await fetch(`/api/companies/${companyId}/receiving-interest`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receivingInterest: value }),
      })
      if (!res.ok) throw new Error('Failed')

      const data = await res.json()
      setInterestSetAt(data.company.receivingInterestSetAt)
    } catch {
      // ロールバック
      setInterest(prev.interest)
      setInterestSetAt(prev.setAt)
    } finally {
      setLoading(false)
    }
  }, [companyId, interest, loading, interestSetAt])

  const currentOption = OPTIONS.find((o) => o.value === interest)
  const decayDate = currentOption?.decayDays
    ? new Date(new Date(interestSetAt).getTime() + currentOption.decayDays * 24 * 60 * 60 * 1000)
    : null

  return (
    <div>
      <h3>受注意欲</h3>
      <div role="radiogroup" aria-label="受注意欲">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            onClick={() => handleSelect(option.value)}
            disabled={loading}
            aria-pressed={interest === option.value}
            // Tailwind classes は実装時に調整
          >
            {option.label}
          </button>
        ))}
      </div>
      <p>
        設定日: {new Date(interestSetAt).toLocaleDateString('ja-JP')}
      </p>
      {decayDate && (
        <p>
          ※ {decayDate.toLocaleDateString('ja-JP')} に自動的に「タイミング合えば」に変更されます
        </p>
      )}
    </div>
  )
}
```

**検証**: コンポーネント描画確認、ボタンクリック → API 呼び出し確認

**コミット可能ポイント**: `feat: add receiving interest selector UI component`

### Step 5: テスト実装

#### テストデータの準備方針（統合テスト）

Cron テストでは `receiving_interest_set_at` を過去日時に設定したテストデータが必要。以下の方針で準備する:

```typescript
// テスト前: 過去日時の companies レコードを作成
const supabase = createAdminClient()
const pastDate = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString() // 15日前
const { data: testCompany } = await supabase.from('companies').insert({
  name: 'Test Corp',
  address: 'Test Address',
  contact_info: 'test@example.com',
  referral_code: 'TESTXXXX',
  receiving_interest: 'urgent',
  receiving_interest_set_at: pastDate,
}).select().single()

// テスト後: クリーンアップ
await supabase.from('companies').delete().eq('id', testCompany.id)
```

- 各テストケースで独立したテストデータを作成し、`afterEach` でクリーンアップ
- 時間依存テストでは `vi.useFakeTimers()` は使わず、DB の `receiving_interest_set_at` を明示的に過去日時で INSERT する方式を採用（DB 操作の実時間に依存しないため確実）

#### 単体テスト: `src/__tests__/unit/companies/receiving-interest.test.ts`

| テスト | 検証内容 |
|--------|---------|
| 'urgent' の通過 | validateReceivingInterestInput({ receivingInterest: 'urgent' }) → 成功 |
| 'soon' の通過 | 同上 |
| 'if_timing' の通過 | 同上 |
| 無効値の拒否 | 'invalid' → error |
| 空文字の拒否 | '' → error |
| null body の拒否 | null → error |
| receivingInterest 欠如 | {} → error |

#### 統合テスト: `src/__tests__/integration/companies/receiving-interest.test.ts`

| テスト | 検証内容 |
|--------|---------|
| 受注意欲設定: 正常系 (urgent) | 200 OK、receiving_interest='urgent'、receiving_interest_set_at 更新 |
| 受注意欲設定: 正常系 (soon) | 200 OK、receiving_interest='soon' |
| 受注意欲設定: if_timing に戻す | 200 OK、receiving_interest='if_timing' |
| 再設定で set_at リセット | 同じ値でも set_at が更新されること |
| 未認証 | 401 Unauthorized |
| SMS 未認証 | 403 Forbidden |
| 他社の更新 | 403 Forbidden |
| member ロール | 403 Admin role required |
| 無効な値 | 400 Bad Request |
| Cron: 正常系 (urgent 2週間超) | receiving_interest が 'if_timing' に変更 |
| Cron: 正常系 (soon 4週間超) | receiving_interest が 'if_timing' に変更 |
| Cron: 期限内は変更なし | urgent 1週間では変更されない |
| Cron: CRON_SECRET なし | 401 Unauthorized |
| Cron: if_timing は対象外 | 'if_timing' は Cron で更新されない |
| Cron: 0 件更新 | 対象がない場合も 200 OK + updated=0 で正常終了 |
| 受注意欲設定: 存在しない企業 ID | 404 Not Found（JWT の company_id と不一致の場合は先に 403） |

**検証**: テスト全通過

**コミット可能ポイント**: `test: add receiving interest unit and integration tests`

### Step 6: セルフレビュー・最終検証

```bash
npm run lint
npm run type-check
npm run test
npm run build
```

diff 読み、不要コードの除去、セキュリティ確認。

**最終コミット**: `feat: implement receiving interest management with auto-decay`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 | getCurrentUser() が null |
| SMS 未認証 | 403 | phone_verified = false |
| 他社の受注意欲更新 | 403 | company_id !== params.id |
| admin 権限なし | 403 | role !== 'admin' |
| 無効な receivingInterest 値 | 400 | バリデーションエラー |
| 企業が見つからない（DB 不整合） | 404 | JWT の company_id は一致するが DB にレコードなし |
| DB 更新エラー | 500 | ログ出力（user_id + company_id） |
| Cron: CRON_SECRET 不一致 | 401 | 即座に拒否 |
| Cron: CRON_SECRET 未設定 | 401 | fail-closed（`Bearer undefined` vs 全リクエスト → 不一致で拒否） |
| Cron: DB 更新エラー | 200（部分成功）| エラーログ出力、更新できた分は反映 |
| Cron: 更新 0 件 | 200 | 正常動作。updated=0 をログ出力（監視用） |

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証。受注意欲設定は自社 admin のみ
2. **入力バリデーション**: ホワイトリスト方式（'urgent' | 'soon' | 'if_timing' のみ受付）
3. **Cron エンドポイント保護**: `CRON_SECRET` による Bearer 認証。Vercel Cron が自動的にこのヘッダーを付与
4. **レートリミット**: 受注意欲の設定に過度なレートリミットは不要（admin のみ、意味のある操作）。DDoS 対策は Vercel の WAF に委ねる
5. **Cron の冪等性**: 同じ Cron が2回走っても、条件を満たす行のみ更新されるため副作用なし

---

## テスト計画

### 単体テスト（Vitest）

- バリデーション関数のテスト（Step 5 参照）

### 統合テスト（Vitest + Supabase ローカル）

- API エンドポイントのテスト（Step 5 参照）
- Cron Job のテスト（Step 5 参照）

### 手動検証（開発環境）

1. 企業管理画面で受注意欲を「今すぐ欲しい」に変更 → DB 確認
2. 「少し先で欲しい」に変更 → `receiving_interest_set_at` がリセットされること
3. 「タイミング合えば」に変更 → 自動劣化の表示が消えること
4. Cron エンドポイントを手動実行（curl）→ 対象企業の receiving_interest が更新されること
5. `CRON_SECRET` なしで Cron 呼び出し → 401 になること

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| Task 8 未実装で依存ヘルパーが存在しない | Task 8 の完了を前提条件とする。未完了なら本タスクを延期 |
| Vercel Cron の実行遅延・スキップ | 冪等な設計のため、翌日の実行で自動回復。重大な遅延なし（最大1日） |
| vercel.json の設定ミスで Cron が動かない | 手動で POST /api/cron/receiving-interest-decay を実行して回復可能 |
| Cron が誤って全企業を if_timing に更新 | WHERE 条件で receiving_interest と set_at を明示的にフィルタしており、条件を満たす行のみ更新 |
| receiving_interest_set_at を Cron 更新時にも NOW() にしてしまう | 意図的な設計。Cron で劣化した企業が再度 Cron 対象になることを防ぐ（if_timing は Cron 対象外） |

**ロールバック**: 個別コミットのため `git revert` で戻せる。vercel.json の cron 設定を削除すれば自動劣化も停止。

---

## 未決事項

1. **Cron 実行時間帯**: 00:00 UTC（09:00 JST）を仮設定。ビジネス要件に応じて変更可能。
2. **同じ値の再設定**: 現在の値と同じ値を再設定した場合に `receiving_interest_set_at` をリセットするか。→ **リセットする方針**（ユーザーが意図的に期限を延長するユースケースを想定）。
3. **企業管理画面（Task 9）との統合**: Task 9 が先に実装される場合、受注意欲コンポーネントの配置場所を調整する。Task 9 が未実装なら、コンポーネント単体で作成し後から配置する。

---

## Codex レビュー結果

**Verdict: NEEDS WORK → 指摘反映済み**

### 指摘と対応

| # | 指摘 | 対応 |
|---|------|------|
| 1 | Vercel Cron の認証方式が曖昧（Authorization ヘッダーの仕様確定が必要） | Cron 認証方式セクションを追加。`Authorization: Bearer <CRON_SECRET>` の仕様を明記し、`CRON_SECRET` 未設定時の fail-closed 挙動も記述 |
| 2 | `params` の型が `Promise<{ id: string }>` だが Next.js では通常 `{ id: string }` | 注記を追加。Next.js 15+ では Promise 型が正。本プロジェクトは Next.js 16.1.6 で Task 8 と同一パターン |
| 3 | 既存 vercel.json の有無確認とマージ手順 | 確認済み（既存なし）を明記。将来のマージ注意事項も追加 |
| 4 | company が存在しない場合の扱い | 404 レスポンスを追加。エラーハンドリング表にも追記 |
| 5 | `CRON_SECRET` 未設定時の挙動 | fail-closed 設計を明記。エラーハンドリング表にも追記 |
| 6 | Cron 更新 0 件のときの仕様 | 正常 200 応答を明記。ログ・テストケースにも追加 |
| 7 | 統合テスト用のデータ準備・後始末手順 | テストデータ準備方針セクションを Step 5 に追加 |

---

## 実装 PR

_（実装後に記載）_
