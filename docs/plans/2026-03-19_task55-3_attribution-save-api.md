### 55-3. 流入属性保存API
> [!WARNING]
> この Plan は旧分割案。現行運用では `親番号-連番` の 1 段番号のみ許可されるため、`55-3-1` / `55-3-2` の多段番号を新規作成してはならない。実装着手時は親Plan [2026-03-19_task55_attribution-tracking.md](./2026-03-19_task55_attribution-tracking.md) を起点に、1 段番号の再分割方針を確認すること。
> [!IMPORTANT]
> 2026-03-28 時点で、匿名ページ遷移ごとに `POST /api/attributions` を叩く運用は停止対象になった。保存 API は存在しても、常時 tracker の入口としては使わず、後続は [2026-03-28_task55-10_attribution-cv-only-persistence.md](./2026-03-28_task55-10_attribution-cv-only-persistence.md) の CV 時保存方針を優先する。

- **背景/目的**:
  55-1 で定義した `attributions` / `attribution_user_links` を実運用で使うため、公開導線からの流入スナップショットを保存する `POST /api/attributions` と、運営が個別レコードを確認できる `GET /api/attributions/:id` を整備する。未登録ユーザーの流入を落とさず保存しつつ、流入データの参照は運営権限に限定する。
- **非ゴール**:
  クライアント tracker UI 実装そのもの、登録完了時の `attribution_user_links` 紐付け処理、集計ダッシュボード、分析 SaaS 連携、完全なイベント履歴テーブル追加、IP アドレスの長期保存は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`（`attributions` / `attribution_user_links` schema、service_role 専用方針）
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`（Cookie 上の `attribution_id` を `session_key` に写像する契約、POST payload の前提）
  `docs/plans/2026-03-14_referral-feature-1_backend-api.md`（紹介コードは referral 実績と責務分離）
  `docs/plans/2026-03-13_task5-sms-auth.md`（レート制限と API バリデーションの既存パターン）
- **前提条件・制約**:
  `POST /api/attributions` は未認証公開 API とし、middleware では守られない前提で route 内完結のバリデーション・レート制限を行う。
  `GET /api/attributions/:id` は task 要件どおり `/api/attributions/:id` で提供しつつ、既存 `/api/admin/*` middleware 配下ではないため route 内で管理者認証を必須化する。
  55-2 の Plan は `src/lib/attribution.ts` に request 契約を集約する方針のため、本タスクもその配置を崩さずサーバー側 parse/normalize を追加する。
  `attributions` は service_role 前提で閉じているため、Route Handler は `createAdminClient()` を使って read/write する。
  既存 `checkRateLimit()` はプロセス内メモリ型であり、Vercel/複数 pod では完全保証にならない。このタスクでは既存パターンに合わせつつ、将来 Redis 等へ差し替えやすい key 設計に留める。
- **設計方針**:
  採用案:
  `POST /api/attributions` は `session_key` 単位で `first_touch` / `latest_touch` を整流する。`first_touch` 未存在時のみ insert、既存 session がある場合は payload 差分を比較して `latest_touch` を update または insert し、同一内容は no-op とする。55-2 Plan の契約を API 側で確定させるためだ。
  `latest_touch` に DB 一意制約は無いため、POST 実装では `attributed_at desc, created_at desc` の決定順で代表行を 1 件選び、余剰 `latest_touch` が見つかった場合の収束方針（更新対象 1 件固定 + 追加行は削除または警告ログ）までサブPlanで明記する。
  バリデーションは route 直書きではなく、`src/lib/attribution.ts` または隣接 helper に parse/normalize 関数を切り出す。55-2 の client payload builder と 1 つの契約を共有し、列長・許容 enum・URL 正規化ルールを二重管理しないためだ。
  レート制限キーは `attr:ip:<ip>` を基本とし、IP 取得不能時は `unknown` で fail-open せず制限対象に含める。匿名公開 API のため、最低限の burst 防止を先に固定する。
  `GET /api/attributions/:id` は既存 `requireAdmin()` が 401 相当しか表現しない前提を踏まえ、`getCurrentAdmin()` ベースの明示判定または helper 拡張で route 内認証を行う。task 要件の「管理用参照API」を満たしつつ、一般 authenticated ユーザーへ流入情報を開かないためだ。
  GET レスポンスは DB 生値の全面露出ではなく、表示に必要な attribution 本体 + `attribution_user_links` 配列を明示整形する。後続の管理 UI や監査ログで shape が安定し、将来カラムが増えても公開契約を制御しやすい。
  見送った案:
  管理参照 API を `/api/admin/attributions/:id` に寄せる案は既存 middleware と相性は良いが、task で指定された公開 path とズレるため不採用。
  POST 時に毎回新規 `latest_touch` 行を追加する案は、55-2 Plan の「latest を 1 件に保つ」判断と矛盾するため不採用。
  Zod 等の新規バリデーション依存追加は、このタスク単体では導入コストが勝るため不採用。既存コードの手書き parse パターンに合わせる。
- **影響範囲**:
  `src/lib/attribution.ts`:
  request/response 契約、正規化、payload 差分比較、DB write input 変換の集約候補。
  `src/app/api/attributions/route.ts`:
  公開 POST endpoint、レート制限、validation、first/latest touch 保存。
  `src/app/api/attributions/[id]/route.ts`:
  管理者向け GET endpoint、admin JWT 検証、単体参照レスポンス整形。
  `src/lib/auth/rate-limit.ts`:
  再利用で足りるか確認し、不足があればキー設計または helper 追加。
  `src/__tests__/unit/lib/attribution*.test.ts`:
  normalize/validation/no-op 判定の unit test。
  `src/__tests__/integration/attributions/*.test.ts`:
  POST / GET の route test。
- **実装ステップ**:
  | サブタスク | Plan | 目的 |
  | --- | --- | --- |
  | 55-3-1. 流入属性保存 POST API | `docs/plans/2026-03-19_task55-3-1_attribution-post-api.md` | 匿名 POST、validation、rate limit、first/latest touch 保存、POST 系テストを固める |
  | 55-3-2. 流入属性管理参照 GET API | `docs/plans/2026-03-19_task55-3-2_attribution-get-api.md` | admin 認証付き GET、response 整形、GET 系テストを固める |
  分割理由:
  POST と GET で認証境界・テスト観点・変更ファイルが分かれ、合算すると 7 ファイル超かつ 8 ステップ相当になるため、この親タスクはサブPlan化する。
- **リスクとロールバック**:
  匿名 POST にレート制限が弱いとノイズデータやメモリ肥大を招く。ロールバック時は route を 503/404 に戻し、tracker 側からの呼び出しを停止する。
  `/api/attributions/:id` を admin route 外で提供するため、認証漏れは即情報漏えいにつながる。実装時は route test で 401/403 を固定し、middleware 依存にしない。
  `latest_touch` の no-op 判定が粗いと上書きしすぎるか、逆に stale データを残す。比較対象フィールドは Plan 内で明示し、helper unit test で固定する。
  `latest_touch` が既に複数行ある環境で代表行の選び方が曖昧だと、毎回違うレコードを更新して収束しない。決定順と余剰行の扱いを POST サブPlanで固定する。
  後で分散レート制限が必要になった場合、`checkRateLimit` の実装差し替えが必要になる。この Plan では key 契約の固定までに留める。
- **テスト計画**:
  POST で正常保存、同一 payload no-op、差分あり latest 更新、不正 payload 400、レート制限 429 を integration test で確認する。
  GET で未認証 401、非 admin 403、存在しない id 404、正常取得 200 を integration test で確認する。
  unit test で URL/UTM/enum/文字列長の正規化、保存対象 diff 判定、レスポンス整形を確認する。
  必要に応じて `npm run test -- attribution` と `npm run type-check` をサブPlan単位で回す。
- **未決事項**:
  GET レスポンスに `attribution_user_links` を全件返すか、`signup` / `login` の代表 1 件に圧縮するかは未確定。初回は全件返却寄りで進め、管理 UI 側で必要最小限に絞る。
  レート制限の閾値は marketing 導線の実 traffic 未観測のため暫定値になる。実装時は auth API より緩めだが abuse を防げる値を選ぶ必要がある。
  `x-forwarded-for` の信頼境界は deploy 先依存であり、VPS/hosting 構成確定後に再点検が必要。
  匿名トラッキングの保存タイミングを CV 時へ寄せる場合、この Plan の POST は「明示的 CV hook 用」または「限定 ingest 用」へ役割変更する可能性がある。
