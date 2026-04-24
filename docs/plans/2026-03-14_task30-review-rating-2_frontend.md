# Task 30 サブPlan 2: 評価・レビュー機能 — Frontend UI・画面統合

**日付:** 2026-03-14
**親Plan:** [2026-03-14_task30-review-rating.md](./2026-03-14_task30-review-rating.md)
**依存:** [2026-03-14_task30-review-rating-1_backend.md](./2026-03-14_task30-review-rating-1_backend.md)（Backend API 実装済みであること）
**タグ:** review, rating, ui, component, responsive
**ステータス:** 未着手

---

## 背景

親 Plan（Task 30）で設計した評価・レビュー機能の UI 部分を実装する。
星評価コンポーネント、レビュー投稿フォーム、レビュー促進セクション、レビュー一覧表示を含む。

## 前提条件

- サブPlan 1（Backend）の API が実装済みであること
  - POST /api/reviews
  - GET /api/companies/[id]/reviews
  - GET /api/projects/[id]/review-status
- Pure Tailwind CSS（コンポーネントライブラリ不使用）
- モバイルファーストレスポンシブデザイン

---

## 実装ステップ

### Step 1: StarRating コンポーネント

**ファイル:** `src/components/reviews/StarRating.tsx`

表示モードと入力モードを兼用する星評価コンポーネント。

```tsx
'use client'

interface StarRatingProps {
  value: number               // 現在の評価値（1-5）
  onChange?: (value: number) => void  // 入力モード時のコールバック
  size?: 'sm' | 'md' | 'lg'  // サイズ（デフォルト: md）
  readonly?: boolean          // 読み取り専用（デフォルト: false）
}
```

**表示仕様:**
- 入力モード（`onChange` あり + `readonly=false`）:
  - クリック/タップで 1〜5 を選択
  - ホバー時にプレビュー表示（デスクトップ）
  - 選択済みの星は黄色（`text-yellow-400`）、未選択はグレー（`text-gray-300`）
  - `cursor-pointer`
- 表示モード（`readonly=true`）:
  - 星の色分けのみ（インタラクションなし）
  - `cursor-default`
- サイズ: `sm`=16px, `md`=24px, `lg`=32px
- アクセシビリティ: `aria-label="評価: N/5"`, 入力モードでは各星に `role="button"`

**検証:** 型チェック通過。

**コミット可能ポイント:** Step 1 完了後

---

### Step 2: ReviewForm コンポーネント（レビュー投稿フォーム）

**ファイル:** `src/components/reviews/ReviewForm.tsx`

```tsx
'use client'

interface ReviewFormProps {
  projectId: string
  eligibleTargets: { id: string; name: string }[]
  onSuccess: () => void  // 投稿成功時のコールバック
}
```

**UI 構成:**
1. **ターゲット企業選択**（eligibleTargets が 2 社以上の場合のみ表示）
   - ラジオボタンで選択
   - 1 社の場合は自動選択（選択 UI 非表示）
2. **星評価**（StarRating コンポーネント、入力モード）
   - 未選択時: 「評価を選択してください」メッセージ
3. **コメント入力**（テキストエリア）
   - プレースホルダー: 「取引の感想やコメントを入力してください（任意）」
   - 文字数カウンタ: `[...value].length / 1000`（マルチバイト対応）
   - 4行表示
4. **送信ボタン**: 「レビューを投稿する」
   - 送信中: ローディング表示
   - rating 未選択時: disabled
5. **エラー表示**: インラインエラーメッセージ（赤文字）

**送信処理:**
```
1. フォームバリデーション（rating 必須）
2. POST /api/reviews
3. 成功 → onSuccess() コールバック
4. エラー → エラーメッセージ表示
```

**検証:** 型チェック通過。

---

### Step 3: ReviewPrompt コンポーネント（レビュー促進セクション）

**ファイル:** `src/components/reviews/ReviewPrompt.tsx`

案件詳細画面に配置するレビュー促進セクション。

```tsx
'use client'

import { useState, useEffect } from 'react'

interface ReviewPromptProps {
  projectId: string
}
```

**動作フロー:**
1. マウント時に `GET /api/projects/[projectId]/review-status` を fetch
2. レスポンスに基づいて表示を切り替え:

| 状態 | 表示 |
|------|------|
| projectStatus ≠ 'closed' | 非表示（何も描画しない） |
| canReview = false かつ hasReviewed = false | 非表示（関与なし or ターゲットなし） |
| canReview = true | ReviewForm を表示 |
| hasReviewed = true | 投稿済みレビューを表示（星評価 + コメント、読み取り専用） |
| ローディング中 | スケルトン表示 |
| エラー | 非表示（静かに失敗） |

**投稿成功後:**
- ReviewForm を非表示にし、投稿済みレビューを表示
- `router.refresh()` は呼ばない（ReviewPrompt は Client Component で自己完結）
- 内部 state を更新して表示を切り替え

**コミット可能ポイント:** `feat: add review form and prompt UI components`

---

### Step 4: ReviewList コンポーネント（レビュー一覧表示）

**ファイル:** `src/components/reviews/ReviewList.tsx`

企業プロフィールに配置するレビュー一覧。

```tsx
'use client'

interface ReviewListProps {
  companyId: string
}
```

**動作フロー:**
1. マウント時に `GET /api/companies/[companyId]/reviews?limit=5` を fetch
2. レビューをカード形式で表示

**レビューカードの表示内容:**
- レビュアー企業名 + ロゴ（ロゴなしの場合は名前の頭文字アイコン）
- 星評価（StarRating、readonly モード）
- コメント（ある場合）
- 案件タイトル
- 投稿日時（相対表示: 「3日前」「1ヶ月前」等）

**ヘッダー:**
- 「レビュー」見出し
- 平均評価スコア + 総レビュー数（例: `★4.2（12件）`）

**ページネーション:**
- 初期表示: 5 件
- 「もっと見る」ボタンで追加読み込み（nextCursor を使用、5 件ずつ追加）
- nextCursor が null なら「もっと見る」非表示

**レビューなし:**
- 「まだレビューはありません」テキスト

**検証:** 型チェック通過。

**コミット可能ポイント:** `feat: add review list component for company profile`

---

### Step 5: 通知 UI マッピング更新 + 画面統合

**通知一覧での `review_received` 表示対応:**

通知一覧画面で `review_received` タイプの通知が正しく表示されるよう、既存の通知タイプ→ラベル/アイコン/遷移先マッピングを更新する。

- **ラベル:** 「レビュー受信」
- **アイコン:** 星アイコン（★）
- **タップ時の遷移先:** 企業プロフィールのレビューセクション（`/search/companies/[id]` 等）
- **fallback:** 既存の通知 UI が未知タイプを安全に表示する（テキストのみ表示）ことを確認。fallback が存在しない場合は `default` ケースを追加

**確認対象ファイル:** 通知一覧コンポーネント内の通知タイプ→表示マッピング（`NOTIFICATION_TYPE_LABELS` 等）

**画面統合:**

1. **`src/app/(protected)/projects/[id]/page.tsx`**
   - `ReviewPrompt` コンポーネントを案件詳細画面の下部に追加
   - `<ReviewPrompt projectId={project.id} />`
   - 条件: 認証済みユーザーが閲覧している場合のみ描画（Server Component 側で判断）

2. **`src/components/projects/CompanyProfile.tsx`**
   - `ReviewList` コンポーネントを企業プロフィールの下部に追加
   - `<ReviewList companyId={company.id} />`
   - 既存の `averageRating` 表示はそのまま維持（ReviewList のヘッダーで詳細表示）

**検証:** 画面表示確認。通知一覧で review_received 通知が正しく表示されることを確認。

**コミット可能ポイント:** `feat: integrate review components into project and company pages`

---

### Step 6: 最終検証（セルフレビューループ）

```bash
npm run lint         # lint エラーなし
npm run type-check   # 型エラーなし
npm test             # 全テスト通過
npm run build        # ビルド成功
```

- diff レビュー（デバッグコード、ハードコード値、スコープ確認）
- レスポンシブ確認（モバイル / タブレット / デスクトップ）
- codex-delegate --role code-reviewer --full-auto

**検証観点:**
1. 案件 closed 時にレビュー促進 UI が表示されること
2. 星評価 + コメントでレビュー投稿 → 成功
3. 投稿後、読み取り専用表示に切り替わること
4. 企業プロフィールにレビュー一覧が表示されること
5. averageRating が更新されていること
6. モバイルで星評価のタップが正しく動作すること
7. 「もっと見る」でページネーションが動作すること

---

## 実装 PR

_（実装後に記載）_
