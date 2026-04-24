# Plan: 求人作成時に画像アップロード機能追加（必須化）

## 概要

求人作成フォームに画像アップロード機能を追加し、画像を必須項目にする。

## 現状

- 求人詳細画面（`JobPostingDetail.tsx`）に `JobPostingImageUpload` コンポーネントが存在する（編集時のみ利用可）
- 求人作成フォーム（`JobPostingForm.tsx`）には画像アップロードが**ない**
- `job_postings.image_urls` カラムは `string[]` 型で既に存在

## 変更内容

### 1. JobPostingForm.tsx の変更

- フォームに画像アップロードセクションを追加
- 既存の `JobPostingImageUpload` コンポーネントを活用（または同等ロジックをインライン）
- 画像 1 枚以上アップロードしないと「求人を作成」ボタンを押せないバリデーション

```ts
// バリデーション追加
if (imageUrls.length === 0) {
  newErrors.images = '画像を1枚以上アップロードしてください'
}
```

### 2. 画像アップロードフロー

1. 作成フォームで画像を選択 → `job-postings` Supabase Storage バケットへ仮アップロード
2. フォーム送信（POST `/api/job-postings`）時に `image_urls` に含める
3. 作成後は通常の `JobPostingImageUpload` に引き継ぐ

### 3. APIの変更

- `src/app/api/job-postings/route.ts`: `image_urls` が空配列の場合を 400 エラーとするバリデーション追加

### 4. 既存求人との互換

- 既存求人で `image_urls` が空の場合は管理側・ユーザー側ともに編集可能なまま

## テスト

- `JobPostingForm.test.tsx`: 画像なし送信時のバリデーションエラー表示
- 画像あり送信時の正常フロー

## 注意

- Supabase Storage の `job-postings` バケットは既に存在する
- アップロード時は `job-postings/${companyId}/${timestamp}_${filename}` のパス規則を踏襲する
