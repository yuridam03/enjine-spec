# Task 45-7: メッセージ・通知・プロフィール・設定画面 UI適用

## 背景/目的

デザインシステム（45-1〜45-5）で定義したブランドカラー・タイポグラフィ・コンポーネントスタイルを、メッセージ・通知・プロフィール・設定関連の全画面に適用する。

**調査結果: task 45-3/4/5 のコミット（0ad156a, bb9e042, 8bf856d）で、対象画面は既にほぼ全てブランド適用済み。** `gray-*`/`zinc-*`/`blue-*` クラスはゼロ。残作業は hover state の微調整2箇所のみ。

## 非ゴール

- 新規ページの作成（既存ページへのUI適用のみ）
- 機能的な変更（表示・スタイルの変更のみ）
- ダークモード対応（ライトテーマのみ）
- レスポンシブデザインの大幅変更（task 27 で対応済み）

## 関連する過去plan

- `docs/plans/2026-03-13_task21-messaging.md` — メッセージング機能の設計
- `docs/plans/2026-03-13_task22-in-app-notification.md` — 通知機能の設計
- `docs/plans/2026-03-13_task12-user-profile-crud.md` — プロフィールCRUDの設計
- `docs/plans/2026-03-13_task27-responsive-design.md` — レスポンシブデザイン

## 前提条件・制約

- Tailwind CSS v4 + カスタムCSS変数レイヤー（`@theme inline`）
- ブランドカラートークン: `brand-primary`(#BB0000), `brand-primary-hover`(#9A0000), `brand-primary-light`(#FEE2E2)
- ウォームグレー: `stone-*` パレット（`gray-*`/`zinc-*` は禁止）
- フォント: Noto Sans JP / Noto Serif JP
- `src/app/__tests__/design-system.test.ts` で103項目のデザインシステムテスト済み

## 設計方針

### 採用案: 最小限の hover state 修正 + 全画面検証

**理由:** 全ファイルを `grep` で監査した結果、`gray-*`/`zinc-*`/`blue-*` クラスは0件。task 45-3/4/5 で既に適用済み。残るのは hover state のインタラクティブ要素における `stone-*` → `brand-primary` の使い分け判断のみ。

### 見送った案: 全ファイル一括リスタイリング

**理由:** 不要。既に適用済みのため、大規模な書き換えはリグレッションリスクのみ増やす。

## 影響範囲

### 対象ファイル一覧と現状

#### メッセージ関連（12ファイル — 全て適用済み ✓）

| ファイル | ステータス |
|---------|-----------|
| `src/app/messages/page.tsx` | ✓ 適用済み |
| `src/app/messages/[chatRoomId]/page.tsx` | ✓ 適用済み |
| `src/components/messages/ChatRoomList.tsx` | ✓ 適用済み |
| `src/components/messages/ChatRoomListItem.tsx` | ✓ 適用済み |
| `src/components/messages/MessageThread.tsx` | ✓ 適用済み |
| `src/components/messages/MessageBubble.tsx` | ✓ 適用済み |
| `src/components/messages/MessageInput.tsx` | ✓ 適用済み |
| `src/components/messages/FileAttachment.tsx` | ✓ 適用済み |
| `src/components/messages/FileUploadPreview.tsx` | ✓ 適用済み |
| `src/components/messages/ParticipantList.tsx` | ✓ 適用済み |
| `src/components/messages/AddParticipantModal.tsx` | ✓ 適用済み |
| `src/components/messages/UnreadBadge.tsx` | ✓ 適用済み |

#### 通知関連（5ファイル — 微調整2箇所）

| ファイル | ステータス | 備考 |
|---------|-----------|------|
| `src/app/notifications/page.tsx` | ✓ 適用済み | |
| `src/app/settings/notifications/page.tsx` | △ 微調整 | L70: back link の hover state |
| `src/components/notifications/NotificationBell.tsx` | △ 微調整 | L110: bell icon の hover state |
| `src/components/notifications/NotificationItem.tsx` | ✓ 適用済み | |
| `src/components/notifications/NotificationList.tsx` | ✓ 適用済み | |

#### プロフィール関連（4ファイル — 全て適用済み ✓）

| ファイル | ステータス |
|---------|-----------|
| `src/app/profile/page.tsx` | ✓ 適用済み |
| `src/app/profile/availability/page.tsx` | ✓ 適用済み |
| `src/components/profile/ProfileEditForm.tsx` | ✓ 適用済み |
| `src/components/profile/QualificationsTagInput.tsx` | ✓ 適用済み |

#### スケジュール関連（2ファイル — 全て適用済み ✓）

| ファイル | ステータス |
|---------|-----------|
| `src/components/availability/AvailabilityPage.tsx` | ✓ 適用済み |
| `src/components/availability/AvailabilityCalendar.tsx` | ✓ 適用済み |

### 修正が必要な箇所（2箇所のみ）

#### 1. `src/components/notifications/NotificationBell.tsx` (L110)

```
現状: className="relative p-2 text-stone-600 hover:text-stone-900 transition-colors"
検討: hover:text-stone-900 はユーティリティアイコンとして一貫性がある
      ヘッダーの他のアイコンが hover:text-stone-700 を使っているか確認要
判断: 他のヘッダーアイコンとの一貫性を優先。
      ヘッダー内で唯一のインタラクティブアイコンのため、hover:text-brand-primary に変更可。
```

#### 2. `src/app/settings/notifications/page.tsx` (L70)

```
現状: className="text-stone-500 hover:text-stone-700 transition-colors"
検討: back link「← 通知一覧」は secondary navigation
      messages/[chatRoomId] でも同じパターン (hover:text-stone-700) で統一済み
判断: secondary navigation は stone-* hover で統一する既存パターンに従い、変更不要。
```

**最終判断: NotificationBell のみ `hover:text-brand-primary` に変更。back link は既存パターンに従い変更なし。実質1箇所の変更。**

## 実装ステップ

### Step 1: NotificationBell hover state 修正 [コミットポイント]

1. `src/components/notifications/NotificationBell.tsx` L110
   - `hover:text-stone-900` → `hover:text-brand-primary`
2. 既存デザインシステムテスト実行で回帰確認

### Step 2: 全画面の最終検証 [コミットポイント]

1. `npm run lint` + `npm run type-check` でエラーなし確認
2. `npm test` で既存テスト全通過確認
3. ブラウザで以下の画面を目視確認:
   - `/messages` — チャットルーム一覧
   - `/messages/[id]` — メッセージスレッド
   - `/notifications` — 通知一覧
   - `/settings/notifications` — 通知設定
   - `/profile` — プロフィール
   - `/profile/availability` — スケジュール

### 分割判断

- 実装ステップ: 2ステップ
- 推定変更ファイル: 1ファイル
- **分割不要**（6ステップ以下かつ6ファイル以下）

## リスクとロールバック

- **リスク**: 極めて低い。1箇所の hover color 変更のみ
- **ロールバック**: `git revert` で即座に戻せる

## テスト計画

1. `npm test` — 既存デザインシステムテスト（103項目）が全通過すること
2. `npm run lint` — lint エラーなし
3. ブラウザ確認 — 上記6画面で:
   - ブランドカラーが正しく表示されていること
   - `gray-*`/`zinc-*` の残存がないこと
   - インタラクティブ要素の hover/focus state が正しいこと
   - NotificationBell の hover が brand-primary になっていること

## 未決事項

- なし（スコープが極めて小さいため）
