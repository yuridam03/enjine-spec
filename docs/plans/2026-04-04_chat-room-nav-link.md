# Plan: マッチングチャットルーム一覧ページのナビゲーション追加

## 概要

マッチング成立時に作成されるチャットルームの一覧ページ（`/messages`）へのナビゲーションリンクをメニューに追加する。

## 現状

- `src/app/messages/page.tsx` と `src/app/messages/[chatRoomId]/page.tsx` は実装済み
- `ChatRoomList` コンポーネント、`/api/chat-rooms` API も実装済み
- **問題**: `AuthenticatedUserHeader.tsx` の `NAV_LINKS` に `/messages` が存在しない

```ts
const NAV_LINKS = [
  { href: '/projects', label: '自社案件' },
  { href: '/job-postings', label: '自社求人' },
  { href: '/jobs', label: '公開求人' },
  { href: '/purchase-orders', label: '受発注' },
  { href: '/company', label: '会社情報' },
  { href: '/projects/search', label: '案件を探す' },
] as const
// /messages がない
```

## 変更内容

### src/components/navigation/AuthenticatedUserHeader.tsx

NAV_LINKS に追加:

```ts
const NAV_LINKS = [
  { href: '/projects', label: '自社案件' },
  { href: '/job-postings', label: '自社求人' },
  { href: '/jobs', label: '公開求人' },
  { href: '/purchase-orders', label: '受発注' },
  { href: '/messages', label: 'メッセージ' },  // ← 追加
  { href: '/company', label: '会社情報' },
  { href: '/projects/search', label: '案件を探す' },
] as const
```

## テスト

- `AuthenticatedUserHeader` のレンダリングテスト: `/messages` リンクが表示されることを確認
- E2E: ログイン後にメッセージナビゲーションリンクが表示され、クリックで `/messages` に遷移

## 注意

- この変更はナビゲーションリンク追加のみ。`/messages` ページ本体の変更は不要
- 未読カウントバッジは既存の `NotificationBell` と分離されているため、後続タスクで対応可能
