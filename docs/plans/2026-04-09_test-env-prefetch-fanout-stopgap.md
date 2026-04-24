### test環境 protected prefetch fan-out 抑制 stopgap
- **背景/目的**:
  - `2026-04-09 15:37 JST` に `NEXT_PUBLIC_DISABLE_SUPABASE_REALTIME=1` を test 環境へ反映し、browser realtime を止めたにもかかわらず、`16:07 JST` に再度 `504 Gateway Time-out` が発生した。
  - 再発時の capture (`/tmp/enjine-test-stall-20260409-160746.tar.gz`) では `enjine-test` は `active` のまま、再起動後 8 分弱で `MemoryCurrent ~1.0GB` / `MemoryPeak ~1.01GB` まで再上昇していた。
  - `journalctl` 上の `[chat-messages]` timing log は `messages-query 95-288ms`、`sender/company lookup 91-210ms`、`signed-url-generation 0ms` で、`chat/messages` route 単体の遅さは説明力が弱い。
  - 同時刻の nginx access tail では、iPhone Safari 1 クライアントが `/messages` だけでなく `/projects` `/job-postings` `/purchase-orders` の `?_rsc=` リクエストを大量発生させており、`/_next/image` も混在している。したがって直近の本命は `App Router prefetch fan-out` と hidden 時も止まらない polling である。
  - 目的は、test 環境で protected 導線の prefetch と hidden polling を止血し、`/messages` 起点の再ハングをもう一段抑えること。
- **非ゴール**:
  - root/nginx/systemd timer の変更は行わない。
  - `Realtime` 自体の再導入・全面削除の最終判断はしない。
  - `search/companies` の `column "bt" does not exist` は今回触らない。
  - 公開ページの prefetch 最適化には広げない。今回対象は protected user flow に限定する。
- **関連する過去plan**:
  - `/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-09_test-env-messages-runtime-stopgap.md`
  - `/Users/uenoyama/claude_projects/enjine_app/docs/reference/2026-04-07_test-env-stall-review.md`
- **前提条件・制約**:
  - `NEXT_PUBLIC_DISABLE_SUPABASE_REALTIME=1` は既に test 環境へ入っている。次 batch ではこの flag を維持したまま追加 stopgap を入れる。
  - `src/components/navigation/AuthenticatedUserHeader.tsx` は protected shell の常駐 nav で、`/projects`, `/job-postings`, `/messages`, `/purchase-orders` など重い画面への `Link` を多数持つ。
  - `src/components/messages/ChatRoomListItem.tsx` は chat room 数だけ `Link` を持ち、`/messages` 一覧表示時に動的 room page の prefetch fan-out を起こし得る。
  - `src/components/projects/ProjectCard.tsx`, `src/components/job-postings/JobPostingCard.tsx`, `src/app/(protected)/purchase-orders/page.tsx` の詳細リンクは、それぞれ protected 一覧ページで detail route の prefetch を発生させる。
  - `src/app/messages/page.tsx` は 30 秒 polling を document visibility 非考慮で回している。
  - 直近の incident では CPU スパイクより memory 肥大が目立つため、「大量 route prefetch と background polling の積み上がり」を first-class 仮説として扱う。
- **設計方針**:
  - test 環境向け stopgap として、まず protected heavy route の `next/link` prefetch を明示的に無効化する。
  - 一覧カードや nav からの detail / management route 先読みは UX 改善より再ハング防止を優先し、`prefetch={false}` を入れる。
  - `MessagesPage` の polling は `document.visibilityState === 'visible'` の時だけ動かす。hidden tab/バックグラウンド時の `GET /api/chat-rooms` 積み上がりを止める。
  - `MessageThread` の realtime-disabled polling も visibility gated にする。hidden 時の `GET /messages?limit=1` は止める。
  - project attachments 画像の `/_next/image` hit が stall 窓口で観測されているため、protected project card/detail の attachments thumbnail は test-only ではなく常設で `unoptimized` に倒す。公開ページは今回触らない。
  - 変更は product 契約を壊さない stopgap に限定し、route shape / response shape は一切変えない。
- **影響範囲**:
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/messages/ChatRoomListItem.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/app/messages/page.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/messages/MessageThread.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/hooks/useRealtimeMessages.ts`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/projects/ProjectCard.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingCard.tsx`
  - `/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/page.tsx`
  - `prefetch` / polling の既存 test 一式
- **実装ステップ**:
  1. `src/components/navigation/AuthenticatedUserHeader.tsx` の `NAV_LINKS` 描画に `prefetch={false}` を追加する。desktop/mobile 両 nav を対象にし、route や label は変えない。
  2. `src/components/messages/ChatRoomListItem.tsx` の room detail link に `prefetch={false}` を追加する。`/messages` 一覧表示時の room page 先読みを止める。
  3. `src/components/projects/ProjectCard.tsx`, `src/components/job-postings/JobPostingCard.tsx`, `src/app/(protected)/purchase-orders/page.tsx` の protected detail links に `prefetch={false}` を入れる。公開ページの cards は今回触らない。
  4. `src/hooks/useRealtimeMessages.ts` に `usePageVisibility()` を追加する。`document.visibilityState` を subscription-safe に読める hook とし、SSR 時は `true` 扱いにする。
  5. `src/app/messages/page.tsx` の `useChatRoomPolling(30000, fetchChatRooms)` を `useChatRoomPolling(30000, fetchChatRooms, isPageVisible)` に変え、hidden 時の polling を止める。visibility 復帰時は即 `fetchChatRooms()` を 1 回打つ。
  6. `src/components/messages/MessageThread.tsx` の polling fallback も `isPageVisible && isSupabaseRealtimeDisabled()` 条件へ変える。hidden 時は latest message fetch と read sync の両方を止め、visible 復帰時に 1 回だけ `fetchLatestRealtimeMessage()` を実行する。
  7. attachments thumbnail を出している protected project UI が `next/image` を使っている場合、その箇所を `unoptimized` に変更する。対象が無ければ「今回の `_next/image` hit は他ページ由来」と incident note に明記してコード変更しない。
  8. test を追加/更新する。`AuthenticatedUserHeader` / `ChatRoomListItem` / `ProjectCard` / `JobPostingCard` / purchase-orders page で `prefetch={false}` が落ちないこと、`MessagesPage` / `MessageThread` が hidden 時に polling しないこと、visible 復帰で 1 回だけ同期することを固定する。
  9. test 環境へ deploy し、`/messages -> /projects -> /job-postings -> /purchase-orders` を mobile Safari 相当で往復して 45 分 soak する。受け入れ基準は `MemoryCurrent` が 500MB を大きく超えて単調増加しないこと、かつ `504` が再発しないこと。
- **リスクとロールバック**:
  - `prefetch={false}` により遷移体感は少し落ちる。だが test 環境 stopgap としては許容する。
  - hidden polling を止めると unread/chat room 更新は visible 復帰まで遅延する。ただし visible 復帰時の即 fetch で整合は戻す。
  - `unoptimized` は画像配信コストを少し増やすが、next/image worker path が疑わしい現状では stopgap として妥当。
  - ロールバックは `prefetch={false}` と visibility gating を戻すだけでよい。env はそのままでも整合する。
- **テスト計画**:
  - `npm test -- src/components/navigation/AuthenticatedUserHeader.test.tsx src/components/messages/ChatRoomListItem.test.tsx src/components/projects/ProjectCard.test.tsx src/components/job-postings/JobPostingCard.test.tsx src/app/(protected)/purchase-orders/page.test.tsx src/app/messages/page.test.tsx src/components/messages/MessageThread.test.tsx`
  - `npm run build`
  - test 環境手動確認:
    - `/messages` 一覧表示後に room 往復
    - `/projects`, `/job-postings`, `/purchase-orders` の一覧と詳細往復
    - 画面をバックグラウンド化して 2 分放置後に復帰
    - `systemctl show enjine-test --property=MemoryCurrent,MemoryPeak` を観測
- **未決事項**:
  - なし。この batch は `prefetch fan-out` と `hidden polling` を潰す stopgap として完結させる。これでも再発するなら、次は `/_next/image` / `RSC cache` / Safari-specific prefetch の deeper RCA を別 task に切る。
