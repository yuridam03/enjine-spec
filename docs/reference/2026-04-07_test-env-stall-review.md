# 2026-04-07 test環境 stall review

## 一次証跡

- stall capture: `/tmp/enjine-test-stall-20260407-165933.tar.gz`
- runtime 対策 `387d77c` は既に `master` / test 環境へ反映済み
- `MISSING_PLAN_PATH 2件` は同日の docs / Notion 運用ノイズであり、今回の runtime incident 原因候補から除外する

## 観測された時系列

- `2026-04-07 15:18 JST` `enjine-test` 起動
- `2026-04-07 16:39 JST` nginx access 上の初回 `504`
  - `/messages/chrm_JpaaCZVdOkdKpkwdtjgX02`
- `2026-04-07 16:57 JST` `504` が `/admin` など他経路へ波及
- `2026-04-07 17:00 JST` restart 実施

## 確認できた事実

- stall capture の `systemd status` では `next-server` の `Memory: 892.4M (peak: 892.4M)`
- 同日 `17:00` restart 後も、約 36 分で `971M` まで再上昇
- runtime verify とログに `Realtime send() is automatically falling back to REST API. Please use httpSend() explicitly for REST delivery.` 警告が残っていた
- `src/lib/supabase/admin.ts` の server-side admin client singleton 化は既に入っている
- それでも再発しているため、server admin client 単独犯説は後退

## 今回の batch で見る範囲

- browser 側 `createClient()` の singleton 化
- `NotificationBell` / `useRealtimeMessages` の channel lifecycle 見直し
- `chat-rooms/[id]/messages` GET/POST hot path の軽量化

## 今回の batch で見ない範囲

- `search/companies` の `column "bt" does not exist`
  - ノイズとして別枠に退避する
- PDF / purchase-orders / project attachments の別系統調査
- root/nginx 側の操作

## 受け入れ基準

- `/messages` を起点にした `504` が test 環境で再現しない
- protected page と `/messages` を行き来しても memory が前回のように単調増加しない
- 少なくとも 45 分の soak で `500MB` を大きく超えて伸び続けない
