### 55-4. 登録フロー統合（attribution_id ↔ user_id 紐づけ）
> [!IMPORTANT]
> 2026-03-28 以降は、55-2 の「登録前に DB へ latest_touch を保存済みである」前提を弱める。signup 時に attribution row を必要なら新規永続化してから link する方向へ再設計しており、詳細は [2026-03-28_task55-10_attribution-cv-only-persistence.md](./2026-03-28_task55-10_attribution-cv-only-persistence.md) を参照すること。
- **背景/目的**:
  55-1 で定義した `attribution_user_links` を、55-2 の `attribution_id` Cookie と既存の登録完了フローへ接続する。未登録時点で保存済みの attribution を、LINE/Google/Apple の認証手段に依存せず「登録完了した internal user」に 1 回だけ紐づけ、流入から登録完了までの追跡を成立させる。
- **非ゴール**:
  attribution 収集ロジック自体の再設計、分析ダッシュボード、ログイン時の attribution 履歴保存、company 単位の attribution 紐づけ、SMS 認証 UI の改修、OAuth コールバックの仕様変更は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`（`attributions.session_key` と `attribution_user_links` の schema / `signup` 一意制約）
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`（Cookie `attribution_id` は DB の `id` ではなく `session_key` 用 UUID である契約、`latest_touch` 更新方針）
  `docs/plans/2026-03-13_task7-initial-registration-flow.md`（SMS 認証後に企業作成/参加で登録完了する前提）
  `docs/plans/2026-03-16_google-apple-auth.md`（プロバイダ追加後も `/auth/register` に集約される認証導線）
- **前提条件・制約**:
  55-1/55-2 の schema・Cookie 契約が先に実装済みであることを前提にする。
  現行コードでは LINE/Google/Apple の各 callback は「JWT 発行 + `/auth/register` への遷移」までしか行わず、登録完了は `phone_verified=true` かつ `company_id!=null` になった時点で成立する。よって attribution 紐づけの挿入点は callback ではなく `/api/companies` と `/api/companies/join` になる。
  `src/app/(auth)/auth/register/page.tsx` は `!user.phone_verified` の間は `SmsVerificationForm`、`phone_verified=true && company_id=null` の間は `CompanySetupFlow` を返すため、SMS 認証完了だけではまだ登録完了ではない。
  55-2 の Cookie 名は `attribution_id` だが、中身は DB 主キーではなく `attributions.session_key` に対応する UUID である。この命名差は 55-4 で吸収する必要がある。
  `attribution_user_links` は `UNIQUE(user_id, link_type) WHERE link_type='signup'` を持つため、1 user に対する signup 紐づけは 1 件のみとする。
- **設計方針**:
  採用案:
  registration 完了検知は provider 非依存の `/api/companies`（新規企業作成）と `/api/companies/join`（招待参加）に集約する。LINE/Google/Apple callback へ個別実装すると同じ責務が 3 箇所に分散し、SMS 未完了時に誤って link する危険があるためだ。
  Cookie から読む `attribution_id` は `session_key` として扱い、server 側で `attributions` を解決する。解決順序は `latest_touch` 優先、見つからなければ `first_touch` fallback とする。55-2 が same-session の再訪で `latest_touch` を更新する設計のため、登録直前の流入スナップショットを優先する方が整合的だからだ。
  共通の server helper を 1 つ追加し、`RequestCookies` / `userId` / admin client を受けて「Cookie 読み取り → attribution 解決 → 既存 signup link 確認 → insert or no-op → 成功時 Cookie clear 要否の返却」までを閉じ込める。重複防止と route 間の仕様一致を保つためだ。
  duplicate 防止は二段にする。アプリ側で `signup` link の既存有無を確認しつつ、DB 側では `UNIQUE(user_id, link_type)` と `UNIQUE(attribution_id, user_id)` 違反を no-op 扱いにする。並行リクエストでも壊れないようにするためだ。
  registration 本体を attribution helper の失敗で巻き込まない。company 作成/参加は不可逆な副作用なので、helper の想定外 error は route で `console.error` に記録して登録完了レスポンス自体は成功させ、Cookie は残して後続の手動調査対象にする。
  link 完了後は `attribution_id` Cookie を削除する。次の別ユーザー登録へ同じ session_key が流用される事故を防ぎ、同一ブラウザの複数登録で attribution が横滑りするのを避けるためだ。
  見送った案:
  OAuth callback で link する案は、SMS 未認証・company 未所属の時点で誤リンクが起き、provider ごとに重複実装になるため不採用。
  `first_touch` を signup link の正とする案は、55-2 が `latest_touch` を更新している現行 contract とずれ、登録直前の広告/紹介遷移を捨てるため今回は不採用。
  Cookie の UUID をそのまま `attribution_user_links.attribution_id` へ入れる案は、55-1/55-2 が DB 主キーと `session_key` を分離しているため不採用。
- **影響範囲**:
  `src/lib/attribution/`:
  registration 完了時の cookie 解決・attribution 検索・link insert を担う新規 helper と、その unit test。
  `src/app/api/companies/route.ts`:
  企業作成成功後の signup attribution link + Cookie 削除。
  `src/app/api/companies/join/route.ts`:
  企業参加成功後の signup attribution link + Cookie 削除。
  `src/__tests__/integration/companies/crud.test.ts`:
  新規企業作成時の attribution link 成功 / no cookie / duplicate no-op を追加。
  `src/__tests__/integration/companies/join.test.ts`:
  招待参加時の attribution link 成功 / no-op / Cookie 削除を追加。
  `src/__tests__/integration/auth/{line,google,apple}-callback*.test.ts`:
  callback では link helper を呼ばない前提が崩れていないか、必要なら回帰テストを補う。
- **実装ステップ**:
  本タスクは推定 8-9 ファイル、7 ステップ超のため 2 つのサブPlanに分割する。

  | # | サブPlan | 概要 | 推定ファイル数 | 状態 |
  |---|---------|------|--------------|------|
  | 1 | `docs/plans/2026-03-19_task55-4-1_signup-attribution-link-service.md` | Cookie `attribution_id(session_key)` 解決、`latest_touch` 優先ロジック、duplicate-safe な signup link helper | 3-4 | 未着手 |
  | 2 | `docs/plans/2026-03-19_task55-4-2_registration-route-integration-tests.md` | `/api/companies`・`/api/companies/join` への組み込み、Cookie clear、integration/regression test | 4-5 | 未着手 |
- **リスクとロールバック**:
  55-2 実装が `latest_touch` を常に作る前提を外すと、55-4 の解決順序が崩れる。helper は `latest_touch` 不在時に `first_touch` fallback を持たせ、両方不在なら no-op にする。
  Cookie 削除を route ごとに実装すると片方で漏れる可能性がある。helper の返り値で「削除すべきか」を統一し、route 側はそれに従うだけにする。
  既存 company 作成/参加 API の成功レスポンスを壊すと登録フロー全体が止まる。Plan では helper の想定外 error を log-only に寄せてこのリスクを抑える。ロールバック時は helper 呼び出しと Cookie 削除だけを外し、JWT 再発行・既存 RPC を元のまま維持する。
  `signup` 一意制約違反を 500 扱いすると再送や多重 submit で UX が壊れる。23505 相当は正常 no-op として扱う。
- **テスト計画**:
  unit test で `attribution_id` Cookie なし、session_key 対応 row なし、`latest_touch` 優先、`first_touch` fallback、既存 signup link あり、insert 時 unique violation の各ケースを固定する。
  integration test で `/api/companies` 成功時に link helper が動き、JWT cookie に加えて `attribution_id` Cookie が削除されることを確認する。
  integration test で `/api/companies/join` 成功時も同じ契約を守ることを確認する。
  integration test で helper の想定外 error 時も registration 自体は成功し、`attribution_id` Cookie は削除されず、error が記録されることを確認する。
  LINE/Google/Apple callback test は「callback では `/auth/register` へ遷移するだけで signup link を作らない」という責務境界の回帰を必要最小限で確認する。
  `npm run test -- companies` と auth callback 影響範囲の対象 test、必要に応じて `npm run type-check` を実施する。
- **未決事項**:
  marketing 観点で signup を first-touch 集計したい要求が後で出る可能性はある。その場合は `attribution_user_links` を latest-touch 用と割り切るか、集計 view 側で first/latest を切り替えるかを別タスクで判断する。
  55-2 が未実装の段階では helper の cookie contract が仮置きになる。55-2 実装差分が出た場合は 55-4 着手前に parent plan を更新する。
  既存ユーザーの再ログイン時に `link_type='login'` を使って attribution 履歴を残すかは別タスク。今回のスコープは signup のみ。
  signup 完了時に `attributions` row 自体を新規作成してから link するか、別の CV snapshot helper に切り出すかは 55-10 で最終確定する。
