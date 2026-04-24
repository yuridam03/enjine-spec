### 55-2. クライアントサイド attribution_id 発行・UTM収集
> [!IMPORTANT]
> 2026-03-28 時点で、この Plan の「App 全体に tracker を常駐させ、毎遷移ごとに `/api/attributions` へ POST する」設計は superseded である。現行コードでも tracker は負荷対策のため停止済みで、後続は [2026-03-28_task55-10_attribution-cv-only-persistence.md](./2026-03-28_task55-10_attribution-cv-only-persistence.md) を正とする。
- **背景/目的**:
  公開SEO導線や広告導線から登録導線までの流入情報をブラウザ側で確実に取得し、55-1 で定義した attribution schema に保存できる状態を作る。初回流入ではクライアント識別子を発行して Cookie に保持し、再訪時は同一識別子を使って latest touch を更新できるようにする。
- **非ゴール**:
  55-1 の DB schema 変更、登録完了時の `attribution_user_links` 紐付け、分析ダッシュボード、外部分析 SaaS 連携、middleware ベースの Edge 収集、フルイベント履歴テーブル追加は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`（`attributions.session_key` / `touchpoint_type` / service_role 前提）
  `docs/plans/2026-03-17_task53-1_db-schema-types.md`（App Router + API Route + 型整合の進め方）
  `docs/plans/2026-03-14_referral-feature-1_backend-api.md`（紹介コードは referral 実績と責務分離する判断）
- **前提条件・制約**:
  このタスクは Next.js App Router のクライアントサイド実装として扱い、Cookie 読み書き・URL/`document.referrer` 解析はブラウザで行う。
  55-1 では DB 主キーが `attr_` prefix の `TEXT` で固定されているため、ブラウザで発行する `attribution_id`（UUID）は DB の `attributions.id` には使わず、`session_key` として保存する。Cookie 名は task 要件どおり `attribution_id` を優先し、サーバー側で `session_key` に写像する。
  55-1 schema は `touchpoint_type = first_touch | latest_touch` を前提としており、完全なイベント履歴テーブルはまだない。そのため本タスクでは「初回 first_touch を insert、再訪時は latest_touch を 1 件に保つ」方針で整合を取る。
  `requirements.md` の公開Webサイト CTA 要件を満たすため、SEO 公開ページだけでなく `/auth/login` と `/auth/register` への流入でも計測が継続する必要がある。
  実ファイル構成ではトップページ `src/app/page.tsx` が `(public)` layout を通らず、認証導線は `src/app/(auth)/auth/register/layout.tsx` 配下にある。tracker を 1 箇所で効かせるには `src/app/layout.tsx` へ差し込み、route 判定で no-op にする方針が必要になる。
  `document.referrer` と検索語は取得できないケースを正常系として扱い、`null` 保存を許容する。検索語抽出は主要検索エンジンの query key に限定し、推測不能な場合は空振りにする。
- **設計方針**:
  採用案:
  App 全体に薄い client tracker を 1 つだけ常駐させ、`useEffect` で現在 URL・Cookie・`document.referrer` を読み、保存対象 payload を組み立てて `/api/attributions` に POST する。公開ページと認証導線をまたいで再利用でき、layout 差し込みの重複も避けられるためだ。
  クライアント識別子は `crypto.randomUUID()` で生成し、`maxAge` 付き Cookie に保存する。`httpOnly` は使えないが、55-1 の `session_key` 用トークンとしてのみ扱い、認可用途には使わない。
  送信 payload は `sessionKey`, `landingPage`, `landingPath`, `referrerUrl`, `referrerDomain`, `searchKeyword`, `utm_*`, `clickId`, `sourceType`, `touchpointCandidate`, `attributedAt` を基本とする。`sourceType` は referral code > UTM/click ID > search referrer > direct > unknown の順で決定する。
  サーバー API は service_role で `attributions` を操作し、同一 `session_key` に `first_touch` が無ければ `first_touch` を insert、存在する場合は既存 `latest_touch` を検索して「同一 payload なら no-op、差分があれば既存 latest を update」で latest snapshot を 1 件に保つ。55-1 に `latest_touch` 一意制約は無いため、実装側で read-before-write を明示して多重 latest を防ぐ。
  検索語抽出は `referrer` の host ごとに `q`, `p`, `query`, `text`, `wd` など既知 key を読む最小実装に留める。誤検出しやすい全文解析はやらない。
  見送った案:
  middleware / Edge で UTM を読む案は、`document.referrer` とブラウザ Cookie の更新主体が server 側に寄り、今回の client-side 要件から外れるため不採用。
  Cookie の UUID をそのまま DB 主キーにする案は、55-1 の prefix ID 方針と衝突するため不採用。
  再訪のたびに `latest_touch` を積み上げる案は、55-1 schema では「どれが latest か」を一意に保てないため不採用。完全履歴が必要なら別タスクで event テーブルを追加する。
- **影響範囲**:
  `src/app/layout.tsx`:
  tracker の差し込み。公開ページと認証ページで常駐させ、protected/admin では no-op にする。
  `src/components/attribution/AttributionTracker.tsx`:
  client component。本体の effect、Cookie 発行、payload 生成、二重送信抑止を担う。
  `src/lib/attribution.ts`:
  UTM/referrer/search keyword/sourceType 判定、Cookie 名/寿命、payload/request 型を集約する。
  `src/app/api/attributions/route.ts`:
  POST 受け口。入力検証、`session_key` 単位の first/latest 処理、service_role insert/update を実装する。
  `src/__tests__/unit/lib/attribution.test.ts`:
  source 判定、検索語抽出、Cookie 再利用、payload 正規化の unit test。
  `src/__tests__/unit/components/AttributionTracker.test.tsx`:
  初回流入送信、再訪送信、protected route skip、送信失敗時の再試行境界の component test。
- **実装ステップ**:
  1. `src/lib/attribution.ts` に cookie 名・寿命・request 型・`buildAttributionPayload()`・`extractSearchKeyword()`・`resolveSourceType()` を定義し、55-1 の `attributions` 列へどう写像するかを固定する。特に Cookie 上の `attribution_id(UUID)` を DB の `session_key` として扱う契約をここで明文化する。コミットポイント: ブラウザ/サーバー共有 contract 固定。
  2. `src/components/attribution/AttributionTracker.tsx` を追加し、client mount 時に UUID Cookie を発行または再利用し、現在 URL・UTM・referrer・検索語から payload を組み立てて `/api/attributions` へ POST する。pathname 判定で `/admin`, `/api`, `_next`, 静的 asset は送信対象外にする。コミットポイント: クライアント収集動線完成。
  3. `src/app/layout.tsx` に tracker を差し込み、SEO 公開ページ・トップページ・認証導線で常に tracker が有効になるようにする。既存 server layout の `getCurrentUser()` は維持しつつ、client component を body 配下へ追加する。コミットポイント: App Router への組み込み完了。
  4. `src/app/api/attributions/route.ts` を作成し、POST payload を検証したうえで service_role から `attributions` を保存する。初回は `first_touch` insert、再訪は `session_key` ごとに既存 `first_touch` / `latest_touch` を読み、差分が無ければ no-op、差分があれば既存 `latest_touch` 1 件を update する。`clickId` は `gclid`/`fbclid`/`ttclid` 等から 1 値に正規化し、`ref` が存在する場合のみ `referral_code` に保存する。コミットポイント: 保存 API 完成。
  5. `src/__tests__/unit/lib/attribution.test.ts` と `src/__tests__/unit/components/AttributionTracker.test.tsx` を追加し、SEO referrer / direct / UTM / referral code / 再訪 cookie / protected route skip の代表ケースを固定する。コミットポイント: 仕様テスト固定。
  6. `npm run test -- attribution` 相当の対象テスト実行、必要に応じて `npm run type-check` を行い、App Router 上の型・client/server 境界を確認する。コミットポイント: 検証完了。
- **リスクとロールバック**:
  Cookie 名を `attribution_id` にしたまま DB では `session_key` に写像するため、将来「本当の DB id を返して保持したい」要求が来ると命名衝突が起きる。ロールバック時は tracker 差し込みを外し、`/api/attributions` を削除し、Cookie を無視する。
  App 全体 layout に tracker を置くと protected 画面でも mount される。route skip 漏れがあると内部画面遷移まで記録してノイズ化するため、skip 対象を util 化して test で固定する。
  `latest_touch` を upsert に寄せるため、厳密な流入イベント履歴は残らない。完全履歴が必要になった場合は `attribution_events` の追加タスクが別途必要。
  ブラウザの ITP / Cookie 制限で保持期間が短縮される可能性がある。計測欠損は受け入れ、登録時 link で救済する前提を維持する。
- **テスト計画**:
  `buildAttributionPayload()` が UTM / referral / click ID / referrer / direct を正しく正規化する unit test を追加する。
  検索語抽出は Google / Yahoo / Bing 系の query parameter を読むケースと、取得不能時に `null` を返すケースを確認する。
  tracker component test で「Cookie 未存在時は UUID 発行 + POST」「Cookie 既存時は同値再利用 + POST」「admin/protected route は skip」を確認する。
  API route test または route unit test 相当で「first_touch 未存在時 insert」「既存 session_key ありで同一 payload は no-op」「既存 session_key ありで差分 payload は latest_touch 更新」「不正 payload は 400」を確認する。
  `npm run type-check` で server component から client component を差し込む境界と、request/response 型の整合を確認する。
- **未決事項**:
  Cookie の寿命を 30 日・60 日・90 日のどれに固定するかは未確定。Plan 実装時は marketing 要件が無ければ 90 日を仮置きし、MEMORY には残さない。
  再訪時に「同一 URL 遷移」でも latest_touch を毎回更新するか、UTM/referrer が変わった時だけ更新するかは API 実装時に最終判断が必要。ノイズ抑制のため後者を優先候補とする。
  完全な流入イベント履歴が必要かどうかは未確定。必要なら 55-1 schema 追加レビューが別途要る。
  2026-03-28 以降は、匿名セッション中の DB 保存自体を見直しており、現時点の優先案は「Cookie / localStorage 保持のみ、CV 時に server persist」である。
