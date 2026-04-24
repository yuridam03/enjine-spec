# Task 48: 法人確認バッジ（国税庁 法人番号API 自動照合）

**日付:** 2026-03-17
**タグ:** badge, corporate, nta-api, auto-verification, concept-c
**ステータス:** Plan作成済（セルフレビュー済・指摘修正済）
**備考:** codex-delegate は Codex API レート制限超過のため実行不可（3/19リセット）。セルフレビューで代替

---

## 背景 / 目的

企画書「建設円陣バッジ認証システム商品企画書（改訂版）」に定義された7種バッジのうち、**法人確認済バッジ（badge_type='corporate'）** を実装する。

国税庁の法人番号公表サイトAPI（`https://api.houjin-bangou.nta.go.jp/4/`）を使い、企業が入力した法人番号（13桁）を自動照合する。照合成功時は即時バッジ付与、失敗時は手動審査フローにフォールバックする。

Concept C カラー: グリーン（bg: `#e6f3ec`, border: `#b4d9c2`, text: `#2d6b46`, icon: `#48a06b`）

### API概要

| 項目 | 値 |
|------|-----|
| エンドポイント | `https://api.houjin-bangou.nta.go.jp/4/num` |
| 認証 | アプリケーションID（無料登録制、環境変数で管理） |
| レスポンス形式 | JSON（type=12 指定） |
| レート制限 | 約1リクエスト/秒 |
| 主要レスポンス項目 | corporateNumber, name, prefectureName, cityName, streetNumber, kind, process |

## 非ゴール（今回やらないこと）

- Concept C バッジ表示コンポーネントの改修（Task 47-3 で実装）
- 検索フィルターへの corporate バッジ統合（Task 47-5 で実装）
- 通知テンプレートの追加（Task 47-5 で実装済み予定）
- 課金フックポイントの実装（Task 47-5 のスタブを利用）
- バッジ期限管理 Cron（Task 47-3 で実装）
- 他バッジタイプ（construction_license, insurance, ccus, greensite）の実装
- 企業申請フォーム UI（Task 47-4 の共通フォーム基盤に corporate 用設定を渡すのみ）

## 関連する過去 plan

| Plan | 関連内容 |
|------|---------|
| [task47-badge-infrastructure.md](./2026-03-16_task47-badge-infrastructure.md) | 親Plan。バッジ基盤の全体設計。未決事項#2で自動バッジの方針を本タスクに委譲 |
| [task47-1_db-schema-types.md](./2026-03-16_task47-1_db-schema-types.md) | company_badges, badge_applications テーブル、型定義、ID prefix |
| [task47-2_application-review-api.md](./2026-03-16_task47-2_application-review-api.md) | 統一バッジビューサービス、申請API、Admin審査API |
| [task47-5_search-notification-hooks.md](./2026-03-16_task47-5_search-notification-hooks.md) | 通知テンプレート、課金フックポイント |

## 前提条件・制約

### Task 47 依存

- `company_badges` テーブル（badge_type='corporate' 対応済み）
- `badge_applications` テーブル（form_data JSONB で法人番号等を保存）
- `BadgeType`, `NewBadgeType`, `CompanyBadge`, `BadgeApplication` 型定義
- `createBadgeApplication()`, `approveBadgeApplication()` サービス関数
- `getCompanyBadges()` 統一バッジビューサービス
- `cbdg_`, `bapp_` ID prefix
- `BadgeFormConfig` インターフェース
- 通知テンプレート（`badge_application_submitted`, `badge_application_approved`）

### 技術制約

- 国税庁API のアプリケーションIDが必要（無料登録制）。環境変数 `NTA_APP_ID` で管理
- レート制限: 1リクエスト/秒。同時リクエスト制御が必要（ただし Vercel serverless ではインスタンス間で in-memory 変数が共有されないため、レート制限は「ベストエフォート」。実際には同一ユーザーが連打しない限り問題にならない）
- API レスポンスの法人名は正式名称（「株式会社」等の法人格を含む）
- 住所は都道府県・市区町村・番地が別カラムで返る

### 既存コードパターン

- 外部API統合: `fetchWithRetry()`（`src/lib/auth/line.ts` のエクスポネンシャルバックオフ）
- サービスクライアント: シングルトンパターン（`src/lib/stripe/client.ts`）
- 認証: `getCurrentUser()` + `phone_verified` + 企業admin ロール
- DB操作: `createAdminClient()`（service_role）

## 設計方針

### 採用案: 自動照合 + 手動フォールバック（ハイブリッド方式）

**自動照合成功フロー:**
```
[企業管理者] → 法人番号入力（13桁）
  → POST /api/badge-applications/corporate
  → チェックディジット検証
  → 国税庁API 呼び出し（法人番号で検索）
  → API応答の法人名・所在地を正規化
  → companiesテーブルの企業名・住所と照合
  → 一致判定:
    → 成功: badge_applications INSERT (status='approved', form_data に照合結果)
           + company_badges UPSERT (status='verified', metadata に法人番号・法人名)
           + 企業通知（in-app + LINE）
    → 失敗: badge_applications INSERT (status='submitted', form_data に不一致詳細)
           + company_badges UPSERT (status='pending')
           + 管理者通知（in-app）
           + レスポンスで不一致理由を返す
```

**設計判断: badge_applications を経由する（スキップしない）**

理由:
1. **監査証跡**: 自動照合でも「いつ・誰が・何を申請し・どう照合されたか」の記録が必要
2. **一貫性**: Admin 審査画面で全申請履歴を一覧できる（自動承認含む）
3. **デバッグ**: 自動照合の判定結果を form_data に保存し、問題発生時に遡及できる
4. **コスト**: badge_applications に1行追加するだけなので性能影響は無視できる

自動照合成功時は `badge_applications.status = 'approved'` + `badge_applications.admin_notes = '自動照合により承認'` で記録。`reviewer_admin_id` は NULL（自動承認を示す）。

### 法人番号チェックディジット検証

13桁の法人番号の1桁目はチェックディジット。APIを呼ぶ前にクライアント側で検証し、不正な番号でのAPI呼び出しを防ぐ。

```
算出式:
  P = Σ (Q_i × p_(n+1-i))  (i = 1〜12, n = 12)
  Q_i = 1 (i が奇数), 2 (i が偶数)
  p_i = 法人番号の i 桁目（2桁目〜13桁目）
  チェックディジット = 9 - (P mod 9)
```

### 法人名・所在地の照合ロジック（正規化ベース）

完全一致ではなく、正規化後の部分一致で判定する。

**法人名の正規化:**
1. 全角→半角変換（英数字・カナ）
2. 法人格の正規化（「(株)」→「株式会社」、「（有）」→「有限会社」等）
3. 法人格の位置正規化（前株/後株）
4. 空白・記号の除去
5. 正規化後の文字列で部分一致判定

**所在地の正規化:**
1. 全角→半角変換（数字）
2. 「丁目」「番」「号」→ ハイフン変換
3. 都道府県の付与/除去の正規化
4. 正規化後の前方一致判定（APIの住所が企業登録住所に含まれるか）

**判定結果:**
- `name_match`: boolean — 法人名が一致
- `address_match`: boolean — 所在地が一致
- `overall`: 'match' | 'partial' | 'mismatch'
  - match: 両方一致 → 自動承認
  - partial: 片方のみ一致 → 手動審査
  - mismatch: 両方不一致 → 手動審査

### 見送った案

**案B: 完全一致のみ自動承認**
- 見送り理由: 企業登録時の表記ゆれ（「(株)」vs「株式会社」、住所の書き方）で一致率が極端に低くなる。自動照合の意味がなくなる

**案C: 法人番号のみで自動承認（名前・住所チェックなし）**
- 見送り理由: 法人番号は公開情報のため、他社の番号を入力して不正にバッジ取得できてしまう。最低限の法人名照合は必須

**案D: badge_applications をスキップして直接 company_badges 更新**
- 見送り理由: 監査証跡が残らない。問題発生時の遡及が困難。1行追加のコストは無視できる

## 影響範囲

### 新規ファイル
| ファイル | 概要 |
|---------|------|
| `src/lib/nta/client.ts` | 国税庁API クライアント（fetchWithRetry ベース） |
| `src/lib/nta/validation.ts` | 法人番号バリデーション（チェックディジット、13桁検証） |
| `src/lib/nta/matching.ts` | 法人名・所在地の正規化・照合ロジック |
| `src/lib/badges/configs/corporate.ts` | corporate バッジの BadgeFormConfig 定義 |
| `src/app/api/badge-applications/corporate/route.ts` | 法人確認バッジ申請APIエンドポイント |
| `src/__tests__/unit/nta/` | NTA関連ユニットテスト（validation, matching, client） |

### 変更ファイル
| ファイル | 変更内容 |
|---------|---------|
| `.env.example` | `NTA_APP_ID` 追加 |

### 依存ファイル（Task 47 で作成予定、本タスクでは変更しない）
- `src/lib/badges/service.ts` — `createBadgeApplication()`, `approveBadgeApplication()` を呼び出し
- `src/types/domain.ts` — `BadgeType`, `CompanyBadge`, `BadgeApplication` を参照
- `src/lib/badges/helpers.ts` — ヘルパー関数を参照
- `src/lib/notifications/templates.ts` — 通知テンプレートを参照

## 実装ステップ

### Step 1: 法人番号バリデーション + NTA API クライアント

**ファイル:** `src/lib/nta/validation.ts`（新規）

```typescript
/**
 * 法人番号（13桁）のバリデーション
 * - 13桁の数字であること
 * - チェックディジットが正しいこと
 */

export function validateCorporateNumber(corporateNumber: string): {
  valid: boolean
  error?: string
} {
  // 1. 13桁の数字チェック
  if (!/^\d{13}$/.test(corporateNumber)) {
    return { valid: false, error: '法人番号は13桁の数字で入力してください' }
  }

  // 2. チェックディジット検証
  const digits = corporateNumber.split('').map(Number)
  const checkDigit = digits[0]
  const body = digits.slice(1) // 2桁目〜13桁目

  let sum = 0
  for (let i = 0; i < 12; i++) {
    const qi = (i % 2 === 0) ? 1 : 2  // 奇数位置=1, 偶数位置=2（右から数えて）
    sum += qi * body[11 - i]
  }

  const expected = 9 - (sum % 9)
  if (checkDigit !== expected) {
    return { valid: false, error: '法人番号のチェックディジットが不正です' }
  }

  return { valid: true }
}
```

**ファイル:** `src/lib/nta/client.ts`（新規）

```typescript
/**
 * 国税庁 法人番号公表サイト API クライアント
 * エンドポイント: https://api.houjin-bangou.nta.go.jp/4/num
 * 認証: アプリケーションID（無料登録制）
 * レスポンス: JSON (type=12)
 */

export interface NTACorporateInfo {
  corporateNumber: string        // 法人番号（13桁）
  name: string                   // 商号又は名称
  furigana: string | null        // ふりがな
  kind: string                   // 法人種別コード
  prefectureName: string         // 都道府県
  cityName: string               // 市区町村
  streetNumber: string           // 丁目番地等
  postCode: string               // 郵便番号
  assignmentDate: string         // 法人番号指定年月日
  updateDate: string             // 更新年月日
  process: string                // 変更事由（01:新規, 11:商号変更, etc.）
  correct: string                // 訂正有無（0:訂正なし, 1:訂正あり）
  latest: string                 // 最新フラグ（1:最新, 0:過去）
}

export interface NTAApiResponse {
  found: boolean
  corporation: NTACorporateInfo | null
  error?: string
}

// レート制限: 最後のリクエスト時刻を記録
let lastRequestTime = 0
const MIN_REQUEST_INTERVAL_MS = 1100 // 1.1秒（安全マージン）

export async function lookupCorporateNumber(
  corporateNumber: string
): Promise<NTAApiResponse> {
  const appId = process.env.NTA_APP_ID
  if (!appId) {
    throw new Error('NTA_APP_ID is not configured')
  }

  // レート制限: 前回リクエストから1.1秒以上経過するまで待機
  const now = Date.now()
  const elapsed = now - lastRequestTime
  if (elapsed < MIN_REQUEST_INTERVAL_MS) {
    await new Promise(resolve =>
      setTimeout(resolve, MIN_REQUEST_INTERVAL_MS - elapsed)
    )
  }

  const url = new URL('https://api.houjin-bangou.nta.go.jp/4/num')
  url.searchParams.set('id', appId)
  url.searchParams.set('number', corporateNumber)
  url.searchParams.set('type', '12')      // JSON形式
  url.searchParams.set('history', '0')     // 最新のみ

  lastRequestTime = Date.now()

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(10000),    // 10秒タイムアウト
  })

  if (!response.ok) {
    return {
      found: false,
      corporation: null,
      error: `NTA API error: ${response.status} ${response.statusText}`,
    }
  }

  const data = await response.json()

  // APIレスポンス解析
  // レスポンス構造: { "corporations": [{ ... }], "count": "1", ... }
  if (!data.corporation || data.count === '0') {
    return { found: false, corporation: null }
  }

  const corp = Array.isArray(data.corporation)
    ? data.corporation[0]
    : data.corporation

  return {
    found: true,
    corporation: {
      corporateNumber: corp.corporateNumber,
      name: corp.name,
      furigana: corp.furigana || null,
      kind: corp.kind,
      prefectureName: corp.prefectureName,
      cityName: corp.cityName,
      streetNumber: corp.streetNumber,
      postCode: corp.postCode || '',
      assignmentDate: corp.assignmentDate,
      updateDate: corp.updateDate,
      process: corp.process,
      correct: corp.correct,
      latest: corp.latest,
    },
  }
}
```

**検証:** チェックディジットのユニットテスト（正常/異常）。APIクライアントのモックテスト。

**コミットポイント:** Step 1 完了後

### Step 2: 法人名・所在地の正規化・照合ロジック

**ファイル:** `src/lib/nta/matching.ts`（新規）

```typescript
/**
 * 法人名・所在地の正規化と照合
 * 完全一致ではなく、正規化後の柔軟な一致判定
 */

export interface MatchResult {
  nameMatch: boolean
  addressMatch: boolean
  overall: 'match' | 'partial' | 'mismatch'
  details: {
    normalizedNtaName: string
    normalizedCompanyName: string
    normalizedNtaAddress: string
    normalizedCompanyAddress: string
    nameSimilarity: number      // 0.0〜1.0
  }
}

/**
 * 法人名の正規化
 * 1. 全角英数字→半角
 * 2. 全角カナ→半角カナ（比較用）
 * 3. 法人格表記の正規化（「(株)」→「株式会社」等）
 * 4. 空白・記号の除去
 */
export function normalizeCorporateName(name: string): string { ... }

/**
 * 所在地の正規化
 * 1. 全角数字→半角
 * 2. 「丁目」「番地」「号」→ハイフン
 * 3. 余分な空白除去
 */
export function normalizeAddress(address: string): string { ... }

/**
 * NTA APIの法人名・所在地と、企業登録情報を照合
 */
export function matchCorporateInfo(
  ntaName: string,
  ntaAddress: { prefecture: string; city: string; street: string },
  companyName: string,
  companyAddress: string,
): MatchResult {
  const normalizedNtaName = normalizeCorporateName(ntaName)
  const normalizedCompanyName = normalizeCorporateName(companyName)

  const normalizedNtaAddress = normalizeAddress(
    `${ntaAddress.prefecture}${ntaAddress.city}${ntaAddress.street}`
  )
  const normalizedCompanyAddress = normalizeAddress(companyAddress)

  // 法人名の一致判定: 正規化後の包含関係
  const nameMatch =
    normalizedNtaName.includes(normalizedCompanyName) ||
    normalizedCompanyName.includes(normalizedNtaName) ||
    levenshteinSimilarity(normalizedNtaName, normalizedCompanyName) >= 0.8

  // 所在地の一致判定: 正規化後の前方一致
  const addressMatch =
    normalizedNtaAddress.startsWith(normalizedCompanyAddress.slice(0, 10)) ||
    normalizedCompanyAddress.startsWith(normalizedNtaAddress.slice(0, 10)) ||
    normalizedNtaAddress.includes(normalizedCompanyAddress) ||
    normalizedCompanyAddress.includes(normalizedNtaAddress)

  const overall =
    nameMatch && addressMatch ? 'match' :
    nameMatch || addressMatch ? 'partial' :
    'mismatch'

  return {
    nameMatch,
    addressMatch,
    overall,
    details: {
      normalizedNtaName,
      normalizedCompanyName,
      normalizedNtaAddress,
      normalizedCompanyAddress,
      nameSimilarity: levenshteinSimilarity(normalizedNtaName, normalizedCompanyName),
    },
  }
}

/**
 * レーベンシュタイン距離ベースの類似度（0.0〜1.0）
 */
function levenshteinSimilarity(a: string, b: string): number { ... }
```

**検証:** 正規化のユニットテスト（表記ゆれパターン網羅）。照合ロジックのテスト。

**コミットポイント:** Step 2 完了後

### Step 3: Corporate バッジ BadgeFormConfig 定義

**ファイル:** `src/lib/badges/configs/corporate.ts`（新規）

```typescript
import type { BadgeFormConfig } from '@/types/domain'

export const CORPORATE_BADGE_CONFIG: BadgeFormConfig = {
  badgeType: 'corporate',
  label: '法人確認済',
  description:
    '国税庁の法人番号公表サイトを使い、法人番号を自動照合します。' +
    '法人名・所在地が一致すれば即時バッジが付与されます。',
  fields: [
    {
      name: 'corporateNumber',
      label: '法人番号',
      type: 'text',
      required: true,
      placeholder: '1234567890123',
      validation: {
        pattern: /^\d{13}$/,
        maxLength: 13,
        minLength: 13,
      },
      helpText: '13桁の数字を入力してください。国税庁の法人番号公表サイトで確認できます。',
    },
  ],
  documentUpload: {
    enabled: false,    // 自動照合のため書類不要
    maxFiles: 0,
    acceptedTypes: [],
    instructions: '',
  },
}
```

**検証:** 型チェック通過。

**コミットポイント:** Step 2 と合わせて

### Step 4: 法人確認バッジ申請 API エンドポイント

**ファイル:** `src/app/api/badge-applications/corporate/route.ts`（新規）

```
POST /api/badge-applications/corporate
  認証: getCurrentUser() + phone_verified + 企業admin ロール + active企業
  Body (JSON):
    {
      "corporateNumber": "1234567890123"
    }

  処理:
    1. 認証 + 権限チェック
    2. corporateNumber のバリデーション（13桁 + チェックディジット）
    3. 同一企業で active な corporate 申請がないか確認
    4. 既に corporate バッジが verified でないか確認
    4.5. **他社重複チェック**: 同じ法人番号で既に verified の company_badges が存在しないか確認
         → 存在する場合: 409 { error: 'この法人番号は既に他の企業で認証済みです' }
    5. 国税庁API 呼び出し（lookupCorporateNumber）
    6. API結果なし → 400 { error: '法人番号が見つかりません' }
    6.5. **閉鎖法人チェック**: NTA API レスポンスの process が閉鎖系（21:登記記録の閉鎖等）の場合
         → 自動照合を拒否し、手動審査にフォールバック（form_data に closed_corporation フラグを記録）
    7. 法人名・所在地の照合（matchCorporateInfo）
    8. 照合結果に応じた分岐:

  8a. match（自動照合成功）:
    - badge_applications INSERT:
      status = 'approved'
      form_data = { corporateNumber, ntaResponse, matchResult }
      admin_notes = '国税庁API自動照合により承認'
      reviewer_admin_id = NULL
      reviewed_at = NOW()
    - company_badges UPSERT:
      status = 'verified'
      verified_at = NOW()
      expires_at = NULL（法人番号は無期限）
      metadata = { corporateNumber, ntaCorporateName, verifiedBy: 'auto' }
    - 通知: badge_application_approved（in-app + LINE）
    - レスポンス: { result: 'auto_verified', application, badge }

  8b. partial / mismatch（自動照合失敗）:
    - badge_applications INSERT:
      status = 'submitted'
      form_data = { corporateNumber, ntaResponse, matchResult }
    - company_badges UPSERT:
      status = 'pending'
    - 通知: badge_application_submitted（管理者向け in-app）
    - レスポンス: {
        result: 'submitted_for_review',
        application,
        mismatchDetails: {
          nameMatch, addressMatch,
          ntaName, companyName,
          ntaAddress, companyAddress,
        }
      }

  エラーハンドリング:
    - NTA API タイムアウト/エラー → 手動審査にフォールバック（API障害を理由に記録）
    - チェックディジット不正 → 400
    - 重複申請 → 409
    - 既にverified → 409
```

**検証:** 統合テスト（自動承認/手動フォールバック/エラー系）。

**コミットポイント:** Step 4 完了後

### Step 5: 環境変数 + テスト

**ファイル:** `.env.example`（変更）

```
# National Tax Agency Corporate Number API
# アプリケーションIDは https://www.houjin-bangou.nta.go.jp/webapi/riyo-todokede/ で無料取得
NTA_APP_ID=
```

**テストファイル:** `src/__tests__/unit/nta/validation.test.ts`（新規）

```typescript
// チェックディジット検証テスト
// - 正常な法人番号（既知の有効番号パターン）
// - チェックディジット不正
// - 桁数不足/超過
// - 非数字文字
// - 空文字
```

**テストファイル:** `src/__tests__/unit/nta/matching.test.ts`（新規）

```typescript
// 法人名正規化テスト
// - 「(株)テスト」→「株式会社テスト」
// - 「（有）テスト」→「有限会社テスト」
// - 全角英数→半角
// - 空白除去

// 所在地正規化テスト
// - 「東京都千代田区１丁目２番３号」→「東京都千代田区1-2-3」
// - 「大阪府大阪市北区梅田１－１」→ 統一形式

// 照合テスト
// - 完全一致: match
// - 法人格表記ゆれ: match（「(株)」vs「株式会社」）
// - 住所表記ゆれ: match（「1丁目2番」vs「1-2」）
// - 法人名不一致: partial（住所は一致）
// - 両方不一致: mismatch
// - 類似度境界値: 0.79 → mismatch, 0.80 → match
```

**テストファイル:** `src/__tests__/unit/nta/client.test.ts`（新規）

```typescript
// NTA API クライアントテスト（fetch モック）
// - 正常レスポンス解析
// - 法人番号未登録（count=0）
// - API エラー（500）
// - タイムアウト
// - レート制限の待機動作
// - NTA_APP_ID 未設定時のエラー
```

**検証:** `npm test` 全通過。

**コミットポイント:** Step 5 完了後

### Step 6: 統合テスト + セルフレビュー

**テストファイル:** `src/__tests__/integration/badge-corporate.test.ts`（新規）

```typescript
// E2E 統合テスト（Supabase + NTA API モック）
// 1. 自動照合成功フロー
//    - POST /api/badge-applications/corporate → 200, result='auto_verified'
//    - company_badges.status = 'verified'
//    - badge_applications.status = 'approved'
//    - metadata に法人番号・法人名が保存

// 2. 自動照合失敗→手動審査フロー
//    - POST /api/badge-applications/corporate → 200, result='submitted_for_review'
//    - company_badges.status = 'pending'
//    - badge_applications.status = 'submitted'
//    - mismatchDetails が返る

// 3. NTA API エラー→手動審査フォールバック
//    - NTA API が 500 → badge_applications.status = 'submitted'
//    - form_data に API エラー詳細が記録

// 4. 重複申請防止
//    - 既に submitted 状態の申請がある → 409

// 5. 既にverified
//    - 既に corporate バッジが verified → 409

// 6. 権限チェック
//    - 非admin → 403
//    - phone未認証 → 403
//    - 仮登録企業 → 403

// 7. チェックディジット不正
//    - 不正な法人番号 → 400

// 8. 他社重複チェック
//    - 他企業が同じ法人番号で verified → 409

// 9. 閉鎖法人
//    - process='21' → submitted_for_review（自動照合拒否）
```

**セルフレビュー:** Step 1〜6 の全コードを通読。lint + type-check + test 全通過を確認。

**コミットポイント:** `feat(task48): add corporate badge with NTA API auto-verification`

---

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|-------|------|
| NTA API の仕様変更 | 中 | レスポンス解析を `client.ts` に集約。変更時は1ファイル修正で対応 |
| NTA API のダウンタイム | 中 | 手動審査フォールバック。API障害を form_data に記録し、管理者が判断可能 |
| レート制限超過（同時申請） | 低 | in-memory レート制限はベストエフォート（serverless 間で共有されない）。実用上は問題なし |
| 他社による同一法人番号の不正取得 | 中 | company_badges.metadata の corporateNumber で重複チェック。verified 済みなら申請拒否 |
| 正規化ロジックのエッジケース | 中 | テストで主要パターンをカバー。判定に迷うケースは手動審査にフォールバック（安全側に倒す） |
| アプリケーションID の漏洩 | 低 | 環境変数で管理。クライアントサイドに露出しない（サーバーサイドのみ） |

### ロールバック

- コード: 独立したコミット → `git revert` 可能
- DB: company_badges / badge_applications の corporate 行を DELETE するだけ（テーブル自体は Task 47 管理）
- 環境変数: `NTA_APP_ID` を削除するだけ
- Task 47 基盤への変更なし → 安全

## テスト計画

### ユニットテスト
| テスト対象 | テストケース数 | 優先度 |
|-----------|-------------|-------|
| `validateCorporateNumber` | 6 | 高 |
| `normalizeCorporateName` | 8 | 高 |
| `normalizeAddress` | 6 | 高 |
| `matchCorporateInfo` | 8 | 高 |
| `lookupCorporateNumber` (モック) | 6 | 中 |

### 統合テスト
| テスト対象 | テストケース数 | 優先度 |
|-----------|-------------|-------|
| 自動照合成功フロー | 1 | 高 |
| 手動審査フォールバック | 2 | 高 |
| エラーハンドリング | 4 | 中 |
| 権限チェック | 3 | 中 |

### 手動検証
- 実際の法人番号（テスト用の既知番号）で API 呼び出し確認
- 自動照合の判定精度確認（表記ゆれパターン）

## 未決事項

1. **NTA アプリケーションIDの取得**: 運営が https://www.houjin-bangou.nta.go.jp/webapi/riyo-todokede/ で事前登録する必要がある。開発環境用と本番環境用の2つが必要か → 運営に確認
2. **法人番号の有効期限**: 法人番号自体は永続だが、バッジの有効期限を設けるか。現時点では `expires_at = NULL`（無期限）とし、運営判断で変更可能。Task 47-3 の Cron は `expires_at IS NOT NULL` のみ走査するため影響なし
3. ~~**閉鎖法人の扱い**~~ → **解決済み**: 閉鎖法人（process='21'等）は自動照合を拒否し、手動審査にフォールバック。Step 4 のフローに組み込み済み
