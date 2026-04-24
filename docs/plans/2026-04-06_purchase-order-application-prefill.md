### 発注書新規作成でマッチング選択時に案件情報を自動引き継ぎ
- **背景/目的**:
  `src/app/(protected)/purchase-orders/new/page.tsx` は新規作成時に `/api/applications/approved` から承認済みマッチング一覧だけを取得しているが、現在の `ApprovedApplicationOption` は `id + project{id,title} + applicantCompany` しか持たない。そのため、発注書作成者は案件名・工事内容・現場住所・工期を案件画面から再入力する必要がある。新規作成フォームでマッチングを選んだ時に、紐づく `projects` の値を create モードの初期値として安全にプレフィルし、転記作業を減らす。
- **非ゴール**:
  発注書作成 API (`POST /api/purchase-orders`) 側で案件情報を自動補完するサーバー仕様変更、発注書編集画面の UX 改修、`/api/applications/[id]` の汎用詳細 API 再設計、`projects.compensation` の自由記述文字列を強引に明細へパースする実装、支払条件/納品条件/特記事項の自動生成は今回やらない。
- **関連する過去plan**:
  [2026-03-17_task53-order-management.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-order-management.md)
  発注書作成フロー全体の親 Plan。approved application 起点で複数の発注書を作れる前提を定義している。
  [2026-03-17_task53-2_crud-api.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-2_crud-api.md)
  `/api/applications/approved` と発注書 CRUD API の元設計。今回の API 拡張はこの Step 5 の延長線上にある。
  [2026-03-17_task53-5_ui.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-5_ui.md)
  発注書新規作成 UI の契約元。マッチング選択後に入力を進める UX を前提にしているため、今回のプレフィルはその自然な補完にあたる。
- **前提条件・制約**:
  create 画面は初回表示時に `applications=[]` でレンダリングされ、取得完了後は `selectedApplicationId = applicationId || applications[0]?.id || ''` により先頭候補が暗黙選択されうる。したがって、プレフィルは `initialApplicationId` だけでなく「実際に解決された選択中 application」を基準に発火させる必要がある。
  `initialApplicationId` は初回レンダー専用の定数ではなく、create 画面で query param が更新された場合も追従対象とする。`mode=create` の間は `initialApplicationId` 変化時にも同じ解決済み application 選択と dirty ルールを適用する。
  `initialApplicationId` や select の値が approved list に存在しないケースを吸収しないと、prefill だけでなく submit も不正な application ID で進みうる。今回の設計では「現在の `applications` に存在する ID だけを有効値とみなし、それ以外は `applications[0]?.id ?? ''` へフォールバックする」正規化を必須とする。
  `PurchaseOrderForm` は素の `useState` で各入力を保持しており、フォームライブラリ由来の dirty state は存在しない。今回の「ユーザー未編集時のみプレフィル」はコンポーネント内で明示的に管理する必要がある。
  `projects.start_date` / `end_date` には未設定時 sentinel として `1970-01-01` が入りうる。これを date input にそのまま流すと誤入力に見えるため、プレフィル時は空文字扱いに寄せる。
  `projects.compensation` は自由記述の文字列であり、`PurchaseOrderItemsForm` が要求する `quantity/unit/unitPrice/taxRate` と 1:1 に対応しない。金額関連は「データとして取得する」と「明細として自動生成する」を分けて判断する。
- **設計方針**:
  プレフィル元データは **(A) `/api/applications/approved` の返却項目拡張** を採用する。create 画面は一覧取得を必ず行うため、ここに `project.description/location/startDate/endDate/compensation` を追加すれば追加 RTT なしで初期表示時の選択候補とプレフィル元を同時に解決できる。**(B) `/api/applications/[id]` の詳細取得** は、現状の route が applicant company 詳細・posting company・assigned users・chat room まで返す重い API であり、選択変更ごとに不要なデータ転送と待ち時間を増やすため今回は採用しない。
  `/api/applications/approved` のレスポンスは project prefill 用 key を **常に返し、値が無いときは `null`** に統一する。`ApprovedApplicationOption` 側は edit 画面や既存 fixture の移行コストを抑えるため optional を許すが、create 画面が受ける API 契約としては `description/location/startDate/endDate/compensation` が key omission ではなく nullable key で揃う前提にする。
  runtime でこの nullable 契約を担保するため、create 画面では fetch 結果をそのまま state に入れず、`normalizeApprovedApplicationOption` 相当の正規化を通して `project.description/location/startDate/endDate/compensation` の key 欠落をすべて `null` に揃えてから `PurchaseOrderForm` へ渡す。shared type が optional のままでも、create フローではここを required-nullable 契約の固定点にする。
  `PurchaseOrderForm` では create モード専用の per-field dirty tracking を追加する。対象は `title`, `description`, `workLocation`, `workPeriodStart`, `workPeriodEnd` を基本とし、各 input/textarea/date の **ユーザー `onChange` でのみ** 対応フラグを `true` にする。prefill effect による `setTitle` などの state 更新では dirty を変更しない。
  application 選択は `resolvedApplicationId` を唯一の source of truth に寄せる。`applicationId` の raw state は select 入力値の一時保持に使ってもよいが、invalid 値や一覧ロード後のフォールバックが発生した時点で `setApplicationId(resolvedApplicationId)` に書き戻し、render/prefill/submit/validation は常に解決済み ID を参照する。これにより UI と送信 payload の参照先を一本化する。
  プレフィル値の正規化はフォーム側で吸収する。`title` は `project.title`、`description` は `project.description ?? ''`、`workLocation` は `project.location ?? ''`、日付は `1970-01-01` や falsy を `''` に変換してセットする。これにより API は薄い投影のまま保ち、purchase-order 固有の入力都合は UI 層に閉じ込める。
  application 切替時は「未編集項目なら新しい application の値へ同期する」ため、値あり案件から `description/location/startDate/endDate` が `null` の案件へ切り替えた場合も、dirty でない項目は空欄へ戻す。前の案件値を残したままにしない。
  validation error も state と同期させる。late prefill や application 切替で `selectedApplicationId` や `title` が妥当になった時は、対応する `errors.applicationId` / `errors.title` を除去し、値だけ埋まって赤文言が残る状態を許容しない。
  `items` の自動生成は今回の実装対象から外す。`compensation` は取得しても自由記述のため、明細 1 行の `unitPrice` へ自動変換すると金額誤認のリスクが高い。今回の Plan では `compensation` を future-proofing 用に返却項目へ含めつつ、明細は未編集状態でも空のまま維持する。明細自動生成が必要になった場合は、報酬表現の構造化または明示的な UI 確認を別タスクで行う。
- **影響範囲**:
  [src/app/api/applications/approved/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/applications/approved/route.ts)
  approved application 一覧に project のプレフィル用フィールドを追加する。
  [src/components/purchase-orders/types.ts](/Users/uenoyama/claude_projects/enjine_app/src/components/purchase-orders/types.ts)
  `ApprovedApplicationOption` の project shape を拡張する。
  [src/components/purchase-orders/PurchaseOrderForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/purchase-orders/PurchaseOrderForm.tsx)
  create モード限定の dirty tracking とプレフィル effect を追加する主対象。
  [src/app/(protected)/purchase-orders/new/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/new/page.tsx)
  取得レスポンスの追加項目を受け取る。必要なら fetch error handling を崩さずに型整合だけ合わせる。
  [src/app/api/purchase-orders/__tests__/route.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/purchase-orders/__tests__/route.test.ts)
  `/api/applications/approved` の返却 shape 拡張テストを更新する。
  [src/app/(protected)/purchase-orders/new/page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/new/page.test.tsx)
  create 画面でのプレフィルと未編集時のみ上書きの挙動を検証する。
  [src/components/purchase-orders/PurchaseOrderForm.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/purchase-orders/PurchaseOrderForm.test.tsx)
  必要に応じて新規追加し、フォーム単体で dirty tracking と create/edit 分岐を固定する。
- **実装ステップ**:
  1. `/api/applications/approved` の `projects` select を `id, title, description, location, start_date, end_date, compensation` まで広げ、レスポンスを purchase-order 用 camelCase (`startDate`, `endDate`) で返す。未設定値も key omission ではなく `null` を返す契約に固定し、既存の company/application 絞り込み条件は変えず、API テストの期待値も新 shape に更新する。
  2. `ApprovedApplicationOption` を optional prefill metadata 付きに拡張し、create ページの fetch 結果と既存テスト fixture が新しい project shape を受けられるようにする。あわせて `src/app/(protected)/purchase-orders/new/page.tsx` 側で `normalizeApprovedApplicationOption` 相当の変換を入れ、`load()` は `try/catch` で囲み、`response.ok` でない場合・JSON parse 失敗・`Array.isArray(data.applications) === false` の場合は `setApplications([])` のまま終了する。normalizer は配列に対してのみ適用し、fetch 後の `applications` state には `description/location/startDate/endDate/compensation` が key 欠落せず `null` まで正規化されたデータだけを保持する。normalizer の責務は「prefill 用 nullable key の補完」と「`id/project.id/project.title/applicantCompany.id/name` の必須キーが欠けた行の除外」に限定し、壊れた payload をフォームへ流さない。edit 画面は optional 化により原則ノータッチで済ませ、既存 `initialData` を source of truth とする。
  3. `PurchaseOrderForm` に `userEditedFields`（`Record<string, boolean>` など）を導入し、create モードの **ユーザー入力ハンドラ** から該当フィールドだけ dirty 化する。prefill effect による state 更新では dirty を変えず、サーバーからの `initialData` を持つ edit モードではプレフィル effect が即 return する設計にする。
  4. `applicationId` と `initialApplicationId` を正規化して解決済み `resolvedApplicationId` を返す helper を追加する。候補 ID が現在の `applications` に存在しない場合は `applications[0]?.id ?? ''` にフォールバックし、その値を `setApplicationId(resolvedApplicationId)` で state に書き戻して UI と payload の source of truth を一致させる。`initialApplicationId` が create モード中に変わった場合も同じ解決ロジックを通す。その上で `applications.find(...)` から purchase-order field へ写像する `buildApplicationPrefill` 的なロジックを追加し、effect は create モードで `resolvedApplicationId` / `applications` / `initialApplicationId` が変わった時に走らせ、dirty でない項目だけ `setTitle` / `setDescription` / `setWorkLocation` / `setWorkPeriodStart` / `setWorkPeriodEnd` する。未設定値や sentinel date は空文字へ正規化し、prefill または application 切替で `title` / `resolvedApplicationId` が妥当になった時は対応する validation error も同時に除去する。
  5. `src/components/purchase-orders/PurchaseOrderForm.test.tsx` を新規追加し、dirty tracking、resolved `selectedApplicationId`、edit mode で prefill しないこと、`initialApplicationId` prop 起点の fallback、submit payload が解決済み `selectedApplicationId` を使うこと、prefill 済み項目をユーザーが空欄へ消した後に application を切り替えても空欄を維持すること、値あり application から `null`/空の application に切り替えたとき dirty でない項目は空欄へ戻って stale 値が残らないこと、`applications=[]` 相当の no-op、late prefill 後に `errors.applicationId` / `errors.title` が残留しないことを固定する。`src/app/(protected)/purchase-orders/new/page.test.tsx` は search param 由来の `?applicationId=` 伝播、`normalizeApprovedApplicationOption` を通した nullable key 正規化、async fetch 後の初回 prefill、fetch 解決前に `工事名` を入力した後でも late prefill がその入力を潰さず未編集項目だけ補完すること、invalid query param でも submit 時は先頭 approved application にフォールバックすることを担保する。
  6. 検証は 2 段階で回す。まず API + normalizer までで `npm run test -- src/app/api/purchase-orders/__tests__/route.test.ts 'src/app/(protected)/purchase-orders/new/page.test.tsx'` 相当を通し、malformed payload/no-op/nullable key 契約を固定する。次に form の dirty/prefill/error 同期を `src/components/purchase-orders/PurchaseOrderForm.test.tsx` で通す。`items` 非対応は両方のテスト期待値にも明示し、明細が勝手に生成されないことを回帰条件として扱う。
- **リスクとロールバック**:
  最大のリスクは、application 選択変更時にユーザーが手で直した値まで再上書きしてしまうこと。dirty tracking を per-field に限定し、create モードでのみ effect を有効化することで範囲を絞る。
  `/api/applications/approved` のレスポンス拡張で create 画面の payload は少し増えるが、詳細 API の追加 fetch よりは単純で安い。もし想定外に一覧件数が多く応答が重くなるなら、この差分は API shape を戻しつつ purchase-order 専用詳細 endpoint に切り出してロールバック可能。
  日付 sentinel 正規化を漏らすと `1970-01-01` がそのまま工期に見えてしまう。ロールバック時もプレフィル effect だけを外せば既存の手入力 UX に戻せるため、DB や purchase-order CRUD API の後方互換性は壊さない。
  rollback の実作業は `GET /api/applications/approved` の追加 field 返却を戻し、`PurchaseOrderForm` の prefill effect と dirty tracking を削除し、関連テスト期待値を旧仕様へ戻すだけで足りる。DB schema や write API は変えていないため、データ rollback は不要。
- **テスト計画**:
  API: `/api/applications/approved` が従来どおり自社案件の approved application だけを返しつつ、project の `description/location/startDate/endDate/compensation` を **常に返し**、未設定時は key omission ではなく `null` を返すこと。
  create UI: application 一覧ロード後、未編集の `工事名/工事内容/現場住所/開始日/終了日` が案件情報で埋まること。
  invalid ID fallback: `?applicationId=` や select state に一覧外 ID が入っても、先頭 approved application へ安全にフォールバックし、その ID で prefill / submit されること。
  query param 追従: create モード中に `initialApplicationId` / search param が変わった場合も、同じ解決済み ID ロジックで再計算され、dirty でない項目だけ再プレフィルされること。
  dirty 保護: いずれかの項目を手入力した後に別 application を選んでも、その dirty 項目は上書きされず、未編集項目だけ切り替わること。
  空欄維持: prefill 済み項目をユーザーが明示的に空欄へ戻したあと application を切り替えても、その項目は「編集済み」として空欄を維持すること。
  stale 値防止: 値あり application から `description/location/startDate/endDate=null` の application へ切り替えたとき、dirty でない項目は空欄へ更新され、前の案件値が残らないこと。
  error 同期: submit で `工事名は必須です` や `マッチングを選択してください` が出た後でも、late prefill や application 切替で該当値が妥当になれば赤文言も消えること。
  edit UI: `mode=edit` + `initialData` の時は application 情報があっても既存の発注書値を維持すること。
  日付境界: project の start/end が `null`, `''`, `1970-01-01` の場合に date input は空欄のままであること。
  空データ耐性: `applications=[]` のまま、または approved fetch failure 後でも prefill effect が no-op のまま壊れず、既存の application/title validation が効くこと。
  malformed payload 耐性: approved fetch が `response.ok=false`、JSON parse 失敗、`applications` 非配列でも `setApplications([])` のまま落ちず、normalizer は配列にだけ適用されること。
  初期ロード race: approved fetch 解決前に `工事名` を入力しても、一覧ロード後の late prefill はその入力を上書きせず、未編集項目だけを補完すること。
  正規化境界: create page の normalizer が prefill 用 nullable key を `null` に揃え、必須キー欠落行はフォームへ渡さないこと。
  明細保護: `compensation` を返すようになっても `items` は自動生成されず、既存の「明細を追加」導線だけで増えること。
- **未決事項**:
  `projects.compensation` をどの条件なら発注書明細へ落としてよいかは今回決めない。自由記述のまま自動金額化するのは危険なので、要件が固まったら structured compensation 化または確認 UI を前提に別タスク化する。
  `/api/applications/approved` の project 拡張が将来ほかの画面でも重いと判断された場合、purchase-order create 専用の軽量 detail endpoint を新設する余地は残す。ただし現時点では追加 fetch より一覧 API 拡張の方が単純で、UX も安定する。
