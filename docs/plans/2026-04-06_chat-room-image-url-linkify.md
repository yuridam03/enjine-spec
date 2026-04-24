### チャットルーム画像の赤枠表示修正＋テキストURLのハイパーリンク化
- **背景/目的**:
  - 取引先（エンジョイワークス 林さん）から、マッチング後チャットルームの画像添付プレビューに赤枠付きの broken image 表示が出ること、本文中の `http(s)://...` がクリック不能なことが報告された。
  - 現状の `src/app/api/chat-rooms/[id]/messages/route.ts` は添付を Supabase Storage の signed URL に変換して返している一方、`src/components/messages/FileAttachment.tsx` は `next/image` を signed URL に直接渡し、`next.config.ts` の `images.remotePatterns` は `object/public` 系のみを許可している。
  - この Plan では、チャットルーム内の添付画像を安定表示し、本文 URL を安全にリンク化して、同画面の閲覧体験を壊さない実装手順を固める。
- **非ゴール**:
  - メッセージ保存 schema や `messages.attachment_urls` の構造変更。
  - 画像以外の添付ファイル UI を全面刷新すること。
  - URL プレビュー unfurl、Markdown 解釈、`www.` 補完、メールアドレス linkify の追加。
  - signed URL の TTL や Storage bucket policy の変更。
- **関連する過去plan**:
  - `docs/plans/2026-03-13_task21-messaging.md`
  - `docs/plans/2026-03-27_task63_uiux-p0-data-render-guards.md`
  - `docs/plans/2026-04-06_chat-room-input-viewport-fix.md`
- **前提条件・制約**:
  - Security header の source of truth は `src/middleware.ts` ではなく `next.config.ts` の `headers()` である。CSP 変更要否はここで判断する。
  - 画像添付は API で `createSignedUrl(..., 3600)` された URL を受け取り、クライアントは storage path や MIME を直接持っていない。表示判定は signed URL の pathname 解析か、必要最小限のレスポンス拡張で吸収する。
  - `MessageBubble` の本文は現在プレーンテキスト描画であり、`dangerouslySetInnerHTML` は使わない。
  - `target="_blank"` のリンクは `rel="noopener noreferrer"` を必須とし、`javascript:` 等の危険な scheme はリンク化しない。
  - 既存の dirty worktree には触れず、このタスクの成果物は新規 Plan とそのレビュー反映に限定する。
- **設計方針**:
  - 添付画像表示は DB schema を変えず、signed URL を前提に UI と Next.js 設定の整合を取る。第一案は `next.config.ts` の `images.remotePatterns` に Supabase signed URL path (`/storage/v1/object/sign/**`) と local dev path を追加し、`FileAttachment` 側には load error 時の明示 fallback を入れて broken image の赤枠を UI 上に露出させない。
  - `FileAttachment` の画像判定は単純な `includes('.jpg')` から卒業し、`new URL(url).pathname` ベースで拡張子を抽出して signed URL の query string や大文字小文字差異を吸収する。JPEG/PNG 以外が現行要件に無くても、少なくとも現行許可 MIME に対して壊れない実装にする。
  - 本文の URL linkify は新規依存を増やさず、`src/lib/messages` 配下に純関数 helper を追加して `http://` / `https://` のみを token 化する。React の text node と `<a>` を組み立てる方式にして XSS 面を広げない。
  - CSP は production ではすでに `https://*.supabase.co` を許可しているため、主変更は remotePatterns 側が本命になる見込み。ただし local dev の signed/public URL が `http://127.0.0.1/...` を使うため、`img-src` の開発時許可が足りない場合は `NODE_ENV !== 'production'` 分岐で最小追加する。
  - middleware は auth/route 保護のみを担っているため、このタスクでは変更対象外とし、Plan には「CSP の置き場確認済み」と明記して無駄な改変を避ける。
- **影響範囲**:
  - `src/components/messages/MessageBubble.tsx`
  - `src/components/messages/FileAttachment.tsx`
  - `src/lib/messages/helpers.ts` または `src/lib/messages/` 配下の新規 linkify helper
  - `next.config.ts`
  - `src/__tests__/unit/security/headers.test.ts`
  - `src/__tests__/unit/components/messages/` 配下の新規または追加テスト
- **実装ステップ**:
  1. 現行の chat attachment 表示経路を整理し、signed URL の host/path 形状と `FileAttachment` の画像判定条件を固定する。必要なら `src/lib/messages` に「pathname から拡張子判定する helper」を追加し、コンポーネント側の条件分岐をそこへ寄せる。
  2. `FileAttachment` を signed URL 対応前提で再設計し、画像時は remotePatterns に合う URL を描画、読み込み失敗時は download link か placeholder chip に切り替えて broken image の赤枠を出さないようにする。非画像添付の見た目は維持する。
  3. `MessageBubble` の本文描画を helper 経由の linkify に差し替え、通常テキストと URL を React fragment で混在描画する。改行・空白保持は既存 `whitespace-pre-wrap break-words` を維持し、リンクには `target="_blank" rel="noopener noreferrer"` を付与する。
  4. `next.config.ts` の `images.remotePatterns` を public/signed の両 Storage path に合わせて拡張し、必要時のみ開発用 `img-src` を調整する。`src/middleware.ts` は変更しない前提で、security header の source of truth を tests でも固定する。
  5. `headers.test.ts` に remotePatterns/CSP の期待値更新を入れ、あわせて `MessageBubble` / `FileAttachment` の unit test を追加する。最低限、signed URL 画像の描画、画像エラー fallback、本文 URL の anchor 化、危険 scheme を linkify しないことを検証する。
  6. 実装後は対象テストを絞って実行し、必要なら `/messages/[chatRoomId]` の手動確認で「画像添付表示」「URL クリック」「PDF download link」「改行維持」を確認する。
- **リスクとロールバック**:
  - remotePatterns を signed URL に広げても path が想定とズレていれば画像は引き続き壊れる。
    対策: signed URL の実 shape を API 実装と実ブラウザで確認し、最小 path のみ許可する。
  - linkify 正規表現が句読点や閉じ括弧まで巻き込むと本文表示が崩れる。
    対策: helper を純関数化して unit test で境界ケースを先に固定する。
  - URL 失効や一時的な Storage 失敗で画像表示が再度壊れる。
    対策: 失敗時 fallback を入れて、少なくとも赤枠 broken image を見せない。
  - 開発用 CSP を広げ過ぎると不要な外部画像許可になる。
    対策: 非 production 時だけ `127.0.0.1` に限定し、production の `img-src` は据え置きを原則にする。
  - ロールバックは `MessageBubble` の linkify と `FileAttachment` の signed URL 対応を個別に戻せる粒度で行い、security header 変更が原因なら `next.config.ts` の追加許可だけを切り戻す。
- **テスト計画**:
  - `npm run test -- src/__tests__/unit/security/headers.test.ts`
  - `npm run test -- src/__tests__/unit/components/messages/MessageBubble.test.tsx`
  - `npm run test -- src/__tests__/unit/components/messages/FileAttachment.test.tsx`
  - 必要に応じて `src/__tests__/integration/chat-rooms/messages.test.ts` に response contract 回帰を追加し、signed URL を返す GET の shape が崩れていないことを確認する。
  - 手動確認:
    - `/messages/[chatRoomId]` で画像添付メッセージに赤枠が出ない
    - 本文中 `https://...` が別タブで開く
    - 改行と長文折り返しが従来どおり維持される
    - PDF 等の非画像添付が download link として残る
- **未決事項**:
  - 添付画像の broken image 原因が `next/image` path 制約だけで再現するか、signed URL 失効や MIME 不一致も絡むかは実装時に再確認が必要。
  - Supabase signed URL の local dev 形状が `127.0.0.1` 以外を返す環境があるなら、CSP/remotePatterns の追加 host を再評価する。
  - 将来的に GIF/WebP を許可する場合、attachment type 判定 helper と tests を拡張する必要がある。
