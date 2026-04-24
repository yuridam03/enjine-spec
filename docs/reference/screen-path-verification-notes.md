# 画面パス検証メモ（機能説明・要望）— 全パス

会話で **パス → 機能説明 → 要望** を進め、**要望（過去分・今後分とも）** は**常にこのファイルに追記**して正本にする。  
最終的に**全パス分の対話が終わったら**、表の体裁・重複表現を整えて**この1本を最終版として**閉じてよい（別ファイルに丸ごと写すのではなく、**本ファイルを継続更新する**運用を前提とする）。

参照: パス一覧の数え方は `docs/reference/verification-screen-paths.md`。

---

## 全体マスタ表（要望は随時追記）

### 1〜15（ルート周り〜企業基本）

| # | パス | 要望 |
|---|------|------|
| 1 | `/auth/login` | **OK**（追加要望なし。会話 2026-04-23）。詳細は下 `### 1`。 |
| 2 | `/auth/register` |  |
| 3 | `/auth/reverify` |  |
| 4 | `/`（ルート） |  |
| 5 | `/dashboard` |  |
| 6 | `/settings/notifications` |  |
| 7 | `/profile` |  |
| 8 | `/profile/availability` |  |
| 9 | `/search` |  |
| 10 | `/search/users/[id]`（動的） |  |
| 11 | `/messages` |  |
| 12 | `/messages/[chatRoomId]`（動的） | OK（追加要望なし。2026-04-23 会話で確認） |
| 13 | `/notifications` | OK（追加要望なし。通知一覧に `/settings/notifications` への導線は**現状なし**は確認のみ。会話 2026-04-23） |
| 14 | `/company` | OK（追加要望なし。会話で確認） |
| 15 | `/company/edit` | ①〜③ 要望どおり（代表者名は列未整備で保留）。**OK**（会話で確認）。詳細は下 `### 15`。 |

### 案件＋管理の案件

| # | パス | 要望 |
|---|------|------|
| 1 | `/projects` | 自社カード表示項目の統一（詳細は下 `### 案件表 #1`）。**実装済み** |
| 2 | `/projects/search` | **おすすめ順**（情報量スコア降順）を追加（実装済み）。403 表示は下 `### 案件表 #2` 参照。 |
| 3 | `/projects/new` | ①必要人数は数字のみ入力。②添付は下書き保存前でも追加可（初回は案件名ベースで下書き自動作成）。詳細は下 `### 案件表 #3`。**要望分は実装済み**（2026-04-23 会話） |
| 4 | `/projects/[id]` | ①自社・審査中は応募管理ボタンなし。②他社は投稿企業欄に会社名・住所・対応業種・HP・得意分野・強み・対応エリア・会社情報。詳細は下 `### 案件表 #4`。**要望分は実装済み**（2026-04-23 会話） |
| 5 | `/projects/[id]/applications` | 応募自由記述・**審査中は応募管理導線なし**・掲載カード表示項目。詳細は下 `### 案件表 #5`。**要望分は実装済み**（2026-04-25） |
| 6 | `/admin/projects` | **要望ゼロで OK**（2026-04-25 会話）。詳細は下 `### 案件表 #6`。**一覧＋**詳細画面の**全ステータス編集**（下 `### 案件表 #8`）**実装済** |
| 7 | `/admin/projects/new` | 代理**下書き／公開のみ**（審査中で一括作成は無し）・**確認**→プレビュー→**公開**・**AI 案件名／作業内容**（`/api/admin/projects/ai/...`）・企業検索に**ロゴ**。要望分**実装済**（会話 2026-04-25）。下 `### 案件表 #7` |
| 8 | `/admin/projects/[id]` | 管理**詳細・審査・全ステータス直編集**（`GET` / 承認・差し戻し / `PATCH /api/admin/projects/[id]/content`・添付）。**実装は会話 2026-04-25 で反映**。詳細は下 `### 案件表 #8` |

### 16〜19（企業系の続き）

| # | パス | 要望 |
|---|------|------|
| 16 | `/company/members` | **OK**（追加要望なし。会話 2026-04-23）。詳細は下 `### 16`。 |
| 17 | `/company/referrals` | **OK**（追加要望なし。会話 2026-04-23）。詳細は下 `### 17`。 |
| 18 | `/company/badges` | 反社行に **`AntiSocialCheckApplyButton`**（`/company` の反社申込と同じ `POST /api/antisocial-check/apply` → 決済 URL）。**OK**（会話 2026-04-23）。詳細は下 `### 18`。 |
| 19 | `/company/badges/[badgeType]/apply`（動的） | **OK**（追加要望なし。会話 2026-04-23）。詳細は下 `### 19`。 |

### 20 — 請求（4 本まとめ）

想定 URL（**4 本を別々に数える**／**まとめて1回**にするかは要相談）:

- `/company/invoices`
- `/company/invoices/new`
- `/company/invoices/[id]`
- `/company/invoices/[id]/edit`

| 一括# | 要望 |
|-------|------|
| 20 |  |

（4 本それぞれ要望を分けたい場合は、会話内で 20a〜20d と分け、下「自由記述」に転記。）

### 21 — 発注（4 本まとめ）

- `/purchase-orders`
- `/purchase-orders/new`
- `/purchase-orders/[id]`
- `/purchase-orders/[id]/edit`

| 一括# | 要望 |
|-------|------|
| 21 |  |

### 22 — 任意（求人）

- **job-postings（3 本）:** `/job-postings`, `/job-postings/new`, `/job-postings/[id]`
- **jobs（2 本）:** `/jobs`, `/jobs/[id]`（ログイン前提の画面に載せるなら。不要ならスキップ）

| 一括# | 要望 |
|-------|------|
| 22 |  |

---

## 詳細メモ（機能説明を長めに残したい場合）

番号 **1** および **12** 以降、実装に基づく説明を以下に随時置く。会話の都度 `### # — パス` を追記。

### 1 — `/auth/login`

**機能説明（実装ベース）**

- `getCurrentUser()` で既にログイン済みの場合はリダイレクト: **電話確認済みかつ `company_id` あり** → `/dashboard`、それ以外のログイン済み → `/auth/register`。
- 未ログイン時: 見出し「建設円陣」、説明文、**LINE**（`/api/auth/line/login`）、区切り「または」、**Google**（`/api/auth/google/login`）、**Apple**（`/api/auth/apple/login`）の各リンクボタン。フッター文言で利用規約への同意表示。
- クエリ `error` / `notice` に応じたメッセージ（LINE／Google／Apple のキャンセル・失敗、LINE 連携解除失敗、LINE 連解除完了 `line_unlinked` 等。未知の `error` は汎用文言）。

**要望**（上のマスタ表 #1 とも同一内容でよい。片方にだけ書かないこと）

- OK（追加要望なし。2026-04-23 会話で確認）

### 12 — `/messages/[chatRoomId]`（動的）

- **パス例:** `/messages/（チャットルーム ID）`

**機能説明（実装ベース）**

- 参加ルーム専用のスレ。`GET /api/chat-rooms/[id]` で取得。403／404 時はメッセージと一覧 `/messages` へ戻る導線。
- ヘッダー: 案件名、関係会社名、戻る。
- **通報** → `ReportToAdminModal`。
- **ルームを終了**（未終了時）→ `RoomClosureModal`、相手承認フロー。終了後は閲覧のみのバー、承認待ち・相手申請の承認／拒否帯域あり。
- メイン: `MessageThread`（`GET /api/users/me` 後に表示。読取専用は終了反映）。
- **参加者:** `ParticipantList`（モバイルはオーバーレイ、幅広はサイド）。

**要望**（上のマスタ表 #12 とも同一内容でよい。片方にだけ書かないこと）

- OK（追加要望なし。2026-04-23 会話で確認）


### 13 — `/notifications`

- **例:** ログイン前提の**アプリ内通知の一覧**。

**機能説明（実装ベース）**

- 見出し「**通知**」と、**「すべて既読にする」**（`PATCH /api/notifications/read-all`）。成功時に未読バッジ用カウントを 0 にし、一覧の `key` 更新で再読込。
- タブ **「すべて」/「未読」**：未読タブでは件数 `UnreadCountBadge`（`GET /api/notifications/unread-count` 由来）。`notification-read` イベントで未読数再取得（個別既読と連携）。
- **一覧**（`GET /api/notifications`）：1ページ **20 件**、`cursor` による**無限スクロール**（`IntersectionObserver`）。未読のみは `unreadOnly=true`。
- **1件タップ**（`NotificationItem`）：未読なら先に `PATCH /api/notifications/:id` で**既読**。続けて**種別と `referenceId` から遷移先**を `getNotificationLink` で解決（例: 新着メッセージ→`/messages/[id]`、応募→`/projects/:id/applications`、審査結果系→`/company` や案件・求人・発注など）。未知タイプは **`/notifications` へ戻る**扱い。
- **空一覧:** 「通知はありません」/「未読の通知はありません」+ ベルアイコン。読込中はスピナー。

**要望**（上のマスタ表 #13 とも同一内容でよい）

- OK（追加要望なし。通知一覧に `/settings/notifications` への導線は**現状未実装**、確認のみ）


### 14 — `/company`

- ログイン＋**電話認証**済み。`company_id` なしは `/dashboard`。会社レコード失敗も `/dashboard`。

**機能説明（実装ベース）**

- **自社**の**閲覧中心**の企業プロフィール。承認済み行に、**審査中/差し戻し**の**プロフィール変更**があればスナップショット上書き表示（`CompanyProfile` + `getCompanyEditableProfileState`）。`?notice=profile_saved` で保存成功の緑枠。審査中はアンバー、差し戻しは赤枠＋理由。`provisional` なら審査中注意。
- **表示:** 見出し「**企業情報**」+ **ステータス**バッジ。ロゴ、基本情報（所在地・連絡先の構造化 or 従来1行、建設業許可、URL群、資本金、設立年、従業員、得意/強み）、対応エリア、**対応業種**チップ、**受注意欲**（**admin** は `ReceivingInterestSelector` で**変更可**、それ以外は**表示のみ**+更新日相対表現）。
- **本人確認** / **反社**セクション（ロールに応じた導線は各コンポーネント内）。**紹介**（主に `ReferralSection`、**admin** 想定の記述あり）。
- **施工実績**ギャラリー。下部 **`/job-postings`**（自社求人管理）**`/jobs`**（公開求人を見る）の2リンク。`**admin` のみ** 下部に **`/company/edit`（企業情報を編集）**。

**要望**（上のマスタ表 #14 とも同一内容でよい）

- OK（追加要望なし。会話で確認）


### 15 — `/company/edit`

- **企業 admin のみ**（`role !== 'admin'` は **`/company` へリダイレクト**）。未ログイン・電話未認証・`company_id` なし・会社なしはそれぞれログイン／登録／ダッシュボードへ。

**機能説明（実装ベース）**

- 見出し「**企業情報編集**」。アンバー枠で**注意**: **ロゴ・施工実績は即時反映**。**再審査が必要なのは**企業名・郵便番号〜番地・電話・メール・登録者名の**いずれかに変更があったときのみ**（建物名や URL・業種のみの変更などは**審査なしで DB 反映**）。
- **`LogoUploader`:** ロゴの差し替え／削除（JPEG・PNG、サイズ上限あり）。**承認済み**の `logoUrl` を表示ベースに。
- **`CompanyEditForm`:** 審査中・差し戻しがある場合は**案内バナー**（再送・上書きの説明、差し戻し理由・最終提出日時）。**基本情報**として企業名、郵便番号（**郵便番号から住所補完**あり）、都道府県〜建物、連絡先、建設業許可、**インボイス登録番号**（`T`+13桁形式のクライアント検証）、各種SNS/URL、**資本金（万円入力）**、設立年・従業員数、**対応エリア**・**対応業種**は **`<select multiple>` 形式のプルダウン**、得意分野・強み。**保存**は `PATCH /api/companies/:id`。**楽観ロック** `editableSnapshotVersion` を同梱。成功時 **`/company?notice=profile_saved`**。409 は「別画面で更新された」系メッセージ。
- **`PhotoGallery`:** 施工実績の**枚数上限**内で追加／削除（`POST/DELETE` 系 API）。JPEG/PNG・8MB 以下。
- 下部 **`/company` へ戻る**リンク。

**要望**（上のマスタ表 #15 とも同一内容でよい）

1. **再審査の対象を限定:** 次の項目に**変更があった場合のみ**再審査とする。それ以外の項目変更では再審査しない。対象: 企業名、郵便番号、都道府県、市町村、番地、メールアドレス、登録者名、代表者名、電話番号。
2. **必須化:** 上記と同じ9項目を**必須項目**にする。
3. **UI:** 対応可能エリア・対応業種（大カテゴリ）・対応業種を**プルダウンで選択**する。

4. **実装状況（コード）:** ①②③および編集ページの注意文を反映。**代表者名**は DB 未整備のため必須・差分対象から**除外**（`companies.representative_name` 等の追加後に対応）。承認待ち revision がある間は、従来どおり差分に触発項目が含まれるため revision 更新フローへ入る。

- **確認:** OK（会話）


### 案件表 #1 — `/projects`

**分岐:** **ログイン済み かつ 電話認証済み かつ `company_id` あり**のときは **自社案件管理**。それ以外（未ログイン・登録途中など）は **公開案件一覧**（誰でも閲覧）。

**A. 自社モード（`ProjectList`）**

- 会社レコードなし → `/dashboard`。
- 見出し「**案件管理**」。**仮登録（`company.status === 'provisional'`）** のときは「本登録後に案件を投稿できます」のみで **`/projects/new` への新規投稿ボタンは出さない**。`active` 等では **「新規投稿」** リンク。
- **ステータスタブ:** すべて / 下書き / 審査中 / 公開 / 差し戻し / 締切 — 件数バッジ付き。クライアント側で一覧を絞り込み。
- **一覧:** 自社 `projects` を `updated_at` 降順で取得した配列を **`ProjectCard`** で表示。カード全体が **`/projects/[id]`** へのリンク。表示項目は **ステータス、募集期日、投稿日（`created_at`）、タイトル（案件名）、作業内容（最大2行省略）、現場住所、業種・工事種別（`required_job_categories`）、報酬条件、建物種別、作業開始日〜作業終了日**（DB に `recruitment_deadline` / `building_type` を追加するマイグレーションあり）。

**B. 公開モード（`PublicPageWrapper`）**

- **タイトル「案件一覧」**、件数表示。`getPublicProjectList` を **`unstable_cache`（1h / tag `public-projects-list`）** で取得。
- **クエリ:** `q`（キーワード）、`area`（都道府県・定義済みのみ）、`category`（職種・定義済みのみ）、`sort`（`newest` / `oldest`）、`page`（ページネーション、20件/ページ）。不正値は無視して既定。
- **`ProjectListingFilters`**（`basePath=/projects`）、カードグリッド **`ProjectListCard`**、**`Pagination`**。0件時はメッセージ＋ **`/projects` でフィルタクリア** のリンク。
- 下部 **登録誘導**（無料登録して応募）→ `/auth/login`。
- **メタデータ:** 自社モード時はタイトル「自社案件一覧」、公開時は「案件一覧」＋ description。

**要望**（マスタ表「案件＋管理」#1 行とも同一内容でよい）

- 自社一覧カードの表示項目を上記のとおりに統一（実装済み）。


### 案件表 #2 — `/projects/search`

**前提:** **`isProtectedRoute`** に含まれる**ログイン前提**画面。`GET /api/projects/search` は **未ログイン 401**、**電話未認証 403**。レート制限あり。

**403 / 401 の画面表示**

- **通常フロー:** ミドルウェアが **電話未認証**のユーザーを **`/auth/register` へリダイレクト**するため、**`/projects/search` の画面自体は表示されない**（API 403 に到達しにくい）。
- **API が 401/403 を返した場合（例: セッション切れ・直接 API 叩き）:** ページ上に **アラート枠**でメッセージ表示。**401** はログイン促し、**403** は電話認証など登録手続き未完の説明。一覧は空のまま。初回以外で「もっと読む」が失敗したときは **続き読み込み失敗**の文に続けて表示。

**一覧カード（`SearchProjectCard`）に出る情報**

- **会社ロゴ**（`company.logo_url` → `companyLogoUrl`、`FallbackImage`、なし時は頭文字プレースホルダー）と **企業名**（一覧項目の**下段**、区切り線付き）
- **募集期日**（`recruitment_deadline`）、**投稿日**（相対表現）、**タイトル（案件名）**（最大2行）、**作業内容**（`description`、最大2行）、**現場住所**、**業種・工事種別**（`JOB_CATEGORIES` ラベル＋コードフォールバック）、**報酬条件**、**建物種別**、**作業開始日〜作業終了日**

**API で返るがカードに出していない主な項目**: `id`（リンクのみ）、`requiredHeadcount`、`status`、`companyId` など。

**機能説明（実装ベース）**

- **クライアントページ**（`max-w-2xl`）。見出し「**案件を探す**」＋説明文（認証済み企業の案件を安全側から、という趣旨）。
- **クエリ正規化:** URL と `canonicalizeProjectSearchParams` の結果がずれると `router.replace` で正規形に揃える（`cursor` は正規化対象外で毎回削除される想定）。
- **`ProjectSearchFilter`:** 折りたたみ「検索条件」。**職種**（テキスト・`required_job_categories` に **1 値 `contains`**）、**エリア**（`location` **部分一致 ilike**）、**認証済み企業のみ**チェック（既定 ON、`verifiedOnly=false` で未認証企業も含む）、**報酬下限・上限**（数値、API 側は **本文 `compensation` から数値抽出**してアプリ層フィルタ。パース不能は通過）、**作業期間**の開始日・終了日（`YYYY-MM-DD` のみ有効）。検索／リセット。
- **「認証済み企業」の定義（`buildProjectVerifiedCompanyOrClause`）:** 本人確認 `verified` **または**（反社 `verified` かつ有効期限内／NULL）**または** `referral_badge` あり。審査対象企業の**猶予日数**定数あり。
- **一覧 API:** **`status === 'published'`** の案件のみ。並び **新着（`created_at` 降順）**、**報酬文字列降順**、**おすすめ順（`information_richness_score` 降順）**（同順位は `id` 降順）。スコアは DB **生成列**（タイトル・説明・住所の文字量、報酬記載、職種・資格の件数、人数・日付・募集期日・建物種別・添付の有無等を合成。マイグレーション `20260423140000_projects_information_richness_score.sql`）。**カーソルページネーション**（`LoadMoreButton`、`nextCursor`）。
- **件数:** `totalCount` は DB の **exact count**（報酬テキストによるアプリ層絞り込み時は**近似**になりうる、API コメント通り）。
- **`SearchProjectCard`:** 全体が **`/projects/[id]`** へのリンク。上記「一覧カードに出る情報」を表示。

**要望**（マスタ表「案件＋管理」#2 行とも同一内容でよい）

- **おすすめ順:** 情報量が多い順（スコア降順）で表示（実装済み）。


### 案件表 #3 — `/projects/new`

**前提（サーバ `page.tsx`）:** `getCurrentUser` で **未ログイン・電話未認証・`company_id` なし**は **`/auth/login` へ `redirect`**。続けて **`companies.status`** を取得し、**`active` 以外**（仮登録等）は **`/projects` へ `redirect`**（一覧側の案内に委ねる）。ミドルウェアでも保護ルートとして扱われる想定。

**画面:** `max-w-2xl`、見出し「**案件投稿**」。本体は **`ProjectForm` `mode="create"`**（`onCancel` なしのためキャンセルボタンは出ない）。

**フォーム項目（ラベル要約）:** 案件名（必須）／作業内容（審査提出時必須）／必要な職種（カンマ区切り・提出時必須）／必要人数（提出時必須・**数字以外は入力不可**の専用入力）／現場住所（提出時必須）／作業開始日・終了日（提出時必須）／募集期日（任意・日付）／建物種別（任意）／報酬条件（提出時必須）／必要な資格（任意・カンマ）／経験年数（任意・数字のみ）。下部に「* 審査提出時に必須」注記。

**入力の保持（リロード対策）:** 通常の**新規作成**（管理画面の代理作成を除く）では、フォーム値・未確定下書き ID・添付一覧を **`sessionStorage`**（キー `enjine:v1:project-create-form`）に**デバウンス保存**。リロード後に復元する。**タブを閉じると `sessionStorage` は消える**。**下書き保存／審査に提出が成功して詳細へ遷移**したときはストレージを**クリア**。

**添付:** **`ProjectAttachmentUpload`** を常時表示。案件 ID がまだ無いときは **「画像・資料を追加」**で、内部から **`requestProjectIdForAttachments`** が動き、フォーム全体のバリデーションが通れば **`persistDraft`**、通らなくても **案件名だけ**なら **`persistMinimalDraftForAttachment`**（`{ title, status: 'draft' }` の `POST`）で ID を確保してからアップロード API へ送る（**下書き保存ボタンを押さずに**初回添付可。代理作成時は `companyId` 同梱）。

**アクション:** **下書き保存** — クライアント検証（審査提出より緩い）後 `POST /api/projects`（`status: 'draft'`）または既存下書きなら `PATCH`、成功時 **`/projects/[id]`** へ遷移。**審査に提出** — 提出用フル検証後、まず下書き同様に永続化し、続けて **`POST /api/projects/[id]/submit`**（下書きのみ可）で **`under_review`** へ。成功時も詳細へ遷移。

**API（通常作成）:** `POST /api/projects` は **`active` 企業のみ**、本文の `status` は **`draft` または省略で `under_review`**（公開の即時作成はユーザー経路では不可）。バリデーションは `validateCreateProjectInput`。

**要望**（マスタ表「案件＋管理」#3 行とも同一内容でよい）

1. **必要人数**は数字以外を入れられないようにする（`ProjectForm` の `NumberField` `digitsOnly`）。
2. **添付ファイル**は下書き保存しなくても追加できる（案件名が有効なら最小 `POST` で下書き行を自動作成し、その ID で `POST .../attachments`）。

- **実装済み**（2026-04-23 会話・コード反映）。


### 案件表 #4 — `/projects/[id]`（動的）

**ID 検証:** `prj_` プレフィックス付き ID でない場合 **`notFound()`**。

**メタデータ:** `generateMetadata` は **`fetchPublicProject`** に基づき SEO 用タイトル等を構築（公開データ前提）。

**分岐（`page.tsx`）**

1. **未ログインまたは電話未認証**  
   - **`fetchPublicProject`** で公開用案件を取得。無ければ `notFound()`。  
   - **`PublicPageWrapper`** + **`ProjectPageContent`**（公開レイアウト）、**JSON-LD**（`buildProjectJsonLd`）を出力。

2. **ログイン済み（電話認証済み）かつ `user.company_id === project.company_id`（自社案件）**  
   - DB から `*` + **`companies`** 結合で1件取得。失敗時 `notFound()`。  
   - **`ProjectDetail`**（`projectRowToResponse`）。**全ステータス**を閲覧可能。  
   - クエリ **`?notice=resubmitted`** で再審査提出の緑枠。  
   - 下部 **`ReviewPrompt`**（`projectId` / `projectStatus`）。

3. **ログイン済み・他社（または自社以外の閲覧）**  
   - 同一クエリで案件取得。  
   - **`status` が `published` または `closed` でない**場合は **`notFound()`**（下書き等は他社に見せない）。  
   - **`PublicProjectDetail`**（`projectDetailToResponse`）+ **`ApplyButton`**（自社 `companies.status`・既存応募 `applications` をサーバで取得して渡す）。  
   - **`ReviewPrompt`** 同様。

**自社 `ProjectDetail`（閲覧モード）**

- 見出し＋**`ProjectStatusBadge`**。差し戻し理由（`rejected`）、審査中メッセージ（`under_review`）。  
- **表示:** 作業内容、必要な職種、人数、所在地、作業期間、報酬、資格、経験年数、投稿日・更新日、添付（画像グリッド・資料リンク）。**募集期日・建物種別**は現状の閲覧 UI には**未表示**（編集フォーム側・一覧カード側では利用）。  
- **操作:** ステータス別 — `draft`: 編集／審査に提出／削除。`rejected`: 再編集／削除。`under_review`: **応募管理ボタンは出さない**（審査完了まで応募管理 URL も `/applications` 側でリダイレクト）。`published`: 編集して再審査へ／応募管理／一時停止／締切／削除。各種 `fetch` → **`/api/projects/:id/submit|close`** または **`DELETE /api/projects/:id`**。成功時 `router.refresh()` または一覧へ。  
- **編集時:** 見出し「案件編集」＋ **`ProjectForm` `mode="edit"`**（キャンセルで閲覧に戻る）。  
- **戻る:** 「← 自社案件一覧に戻る」→ **`/projects`**。

**他社閲覧 `PublicProjectDetail`**

- タイトル・投稿日、作業内容・職種バッジ・人数・所在地・期間・報酬・資格・経験、添付、**`CompanyProfile` `variant="postedBy"`**（見出し「投稿企業」— 会社名・住所・対応業種・HP（外部リンク）・得意分野・強み・こだわり・対応エリア・**会社情報**ボタン → `/companies/[id]`）、応募ボタンスロット、（既定）**`/projects/search` へ戻る**。
- 企業行には `website_url`・`service_area_prefectures` を含めて取得（`projectDetailToResponse` / 公開 `fetchPublicProject` の select 拡張）。

**要望**（マスタ表「案件＋管理」#4 行とも同一内容でよい）

1. **自社・審査中:** 応募管理ボタンを表示しない（`ProjectDetail`。応募一覧 `/projects/[id]/applications` は審査中なら詳細へリダイレクト）。
2. **他社:** 下部の投稿企業欄に、会社名・住所・対応業種・HP・得意分野・強み・こだわり・対応エリア・会社情報ボタン。

- **実装済み**（2026-04-23 会話・コード反映）。


### 案件表 #5 — `/projects/[id]/applications`（動的）

**ID 検証:** `prj_` プレフィックスでない場合 **`notFound()`**。

**前提（`page.tsx` サーバ）:** **未ログイン**または**電話未認証** → `/auth/login` へ **`redirect`**。**`company_id` なし** → `/company/register` へ。`projects` を1件取得し、なければ **`notFound()`**。**`project.company_id !== user.company_id`**（投稿企業以外）→ **`notFound()`**（自社案件の応募一覧専用）。**`project.status === 'under_review'`**（審査中）→ **`redirect` → `/projects/[id]`**（応募管理 URL を直打ちしても案件詳細へ。API `GET /api/projects/:id/applications` も 400）。

**自社案件詳細（`ProjectDetail`）:** ステータスが **`under_review` のときは「応募管理」ボタンを出さない**（`published` のみ導線）。

**データ取得:** 当該 `project_id` の `applications`（**`message` 列**＝応募自由記述、任意）を **`created_at` 降順**。応募者企業（`website_url` / `capital_amount` / `instagram_url` / `facebook_url` 等含む）・`assigned_user_ids` の `users` を in 一括。`applicationListItemToResponse` 後、企業行が取れない応募は**除外**。

**空:** 見出し「**応募管理: （案件タイトル）**」＋「応募はまだありません」。

**応募側（`ApplyForm` / `POST /api/applications`）:** 任意 **応募メッセージ**（2000 文字以内）を保存。

**`ApplicationList`（クライアント）**  
**絞り込み**（再 fetch なし）: すべて / 審査待ち / 承認済み / 見送り。  
**`ApplicationCard`:** **応募メッセージ**、ロゴ・社名、住所、応募日、各種バッジ、**レビュー ★ 平均**、**ホームページ**・**Instagram / Facebook** リンク、**資本金**、**強み・こだわり**・**得意分野**、**対応業種**（タグ／未設定は整形テキスト）、**会社詳細を見る**（`/companies/:id`）、**対応ユーザー**、**承認 / 見送り**（`pending` 時）、**発注書を作成**（`approved` 時）。  
- **`pending`:** **`POST /api/applications/:id/approve` / `reject`**（confirm 後）。失敗は赤枠。  
- **`approved`:** **`/purchase-orders/new?applicationId=...` 発注書を作成する**  
- **戻る:** 案件詳細（`/projects/[id]`）。

**要望**（会話 2026-04-25 → 本節の動きに反映済み）

1. 審査中案件は応募管理導線なし（詳細にボタン非表示＋ URL はリダイレクト）。  
2. 掲載側カードに、応募メッセージ・各社情報・会社ページ・承認/見送り 等。応募内容は `applications.message` 保存。  
3. 応募時の自由記述＝`ApplyForm` 任意テキスト。


### 案件表 #6 — `/admin/projects`

**認証（`app/admin/layout.tsx`）:** 管理ログイン用ヘッダー `x-admin-login-route` を除き **`requireAdmin()`**（管理 JWT クッキー。無ければ例外。通常は**エラーバウンダリ**経由の表示想定）。子は **`AdminShell`**（管理名表示）。

**`page.tsx`（サーバ）:** 初回表示用に **`getAdminProjectsList`** — 初期タブ **`under_review`（審査中）**、検索クエリ空、カーソル `null`。**失敗**時 `initialError` 文言をクライアントに渡す。

**`AdminProjectsPageClient`**

- 見出し「**案件管理**」＋ **「代理作成」** → **`/admin/projects/new`**
- **タブ＋件数**（`getAdminProjectCounts` 由来 / API レスポンスで同期）: **審査中** / **公開中** / **差し戻し** / **全て**（`rejected` は表記「差し戻し」）。
- **検索** 入力: 案件名・企業名。300ms デバウンス後、**`GET /api/admin/projects?status&query&cursor`** で再取得（未マウント時初回はサーバ props）。
- **一覧** テーブル: 案件名（**`/admin/projects/:id` へリンク**）、投稿企業、所在地、作業期間、**「全て」タブ時のみ** ステータス列（審査中/公開/差し戻し/終了/下書きバッジ）、投稿日。  
- **審査中**タブ: ソート基準 **`updated_at` 昇順**（古い未対応を先に回す想定）。他タブ・**全て**: 既定は **`created_at` 降順**（`list.ts` 参照）。  
- **カーソル**付き **「さらに読み込む」**（1 回 **最大 20 件**＋1 行で次判定。`GET` クエリで `limit` **1〜50**、**既定 20**）。**API** の `GET` は **`getCurrentAdmin()`** なしなら 401。  
- **下書き・終了**は **専用タブなし**。**「全て」** または**検索**で当該行に触れる。  
- **同一路由の `POST /api/admin/projects`:** 一覧画面からは**未使用**（**代理作成**は別画面から POST）。

**要望**（マスタ表「案件＋管理」#6 行）

- **追加要望なし** → **OK**（このパス＝**一覧**としては以上）。

**補足:** 案件**詳細**の挙動は**案件表 #8**（同じ会話で全体実装。一覧から `/admin/projects/:id` へ遷移）。


### 案件表 #7 — `/admin/projects/new`

- **本ページ:** `AdminProjectProxyCreatePageClient`。見出し「**案件を代理作成**」・戻る「**案件管理へ戻る**」→ ` /admin/projects` 。  
- **企業:** `AdminCompanyTargetSelector`（`GET /api/admin/companies/search?requireCompanyUser=true`）。`companies` に **logo**（`logo_url`）を含め、候補1行と選択後の枠に**ロゴ**表示。  
- **下書き／公開のみ:** 代理 `POST/ PATCH` の `status` は **`parseAdminProxyProjectStatus` = `draft` / `published` のみ**（`under_review` 連携は無し。文言で明示）。  
- **フォーム:** 通常の `ProjectForm`（`create` + 管理 `adminProxyConfig`）。**案件名**・**作業内容**に **AI 案**（`POST /api/admin/projects/ai/title` / `ai/description`、既存 `GEMINI` or `OpenAI` 系キー。レート 1 日 20/経路 程度）。  
- **下段:** **キャンセル**（企業選択の解除含む）／**下書き保存**（ページ留まり・`status: draft`）／**確認**（最終必須バリデーション＋**下書き同梱**後 **公開前の確認**モーダル）。  
- **モーダル:** 作成内容**プレビュー**、**キャンセル**（戻る）、**公開**（`PATCH` で本文＋`status: published`）→ 管理**案件詳細** ` /admin/projects/:id` へ。  
- **要望欄** — 会話上の一連を上で **OK 扱い**。


### 案件表 #8 — `/admin/projects/[id]`

**認証:** 親 `app/admin/layout.tsx` の `requireAdmin()`（他管理画面と同じ）。

**表示:** `GET /api/admin/projects/:id` — `ProjectResponse` 互換＋`company`（`projectRowToResponse` ベース）。**「内容を編集」**で `ProjectForm`（`contentEdit`）。**`PATCH /api/admin/projects/:id/content`** — 審査中/公開/差し戻し/終了/下書き**いずれも**本文上書き（**公開中の掲載修正で審査中に戻す等はしない**、企業向け PATCH とは区別）。**`listingPaused`／終了**は企業向け API と同様の条件で API 上対応。添付は **管理セッション** 時に `/api/projects/:id/attachments` でも**公開中**含め変更可。

**審査中**のみ: **審査アクション**（承認・差し戻し）＝従来どおり。  

**要望**（#8 行）— **上記のとおり実装済。追加要望なしで OK**（会話 2026-04-25）。


### 16 — `/company/members`

**前提:** 未ログイン → `/auth/login`。電話未認証 → `/auth/register`。JWT に `company_id` がなく、または DB `users` に `company_id` がなければ → `/dashboard`。会社行が取れなければ → `/dashboard`。

**表示:** 企業名＋「メンバー管理」。**管理者（`role === 'admin'`）かつ `referral_code` あり**のときのみ **`InviteSection`**（招待コード・招待リンクの表示・コピー・`POST .../invite/regenerate`）。**`MemberList`** で同一会社の `users` を一覧（アバター／表示名／管理者・メンバー／職種、自分に「(自分)」）。

**機能:** 管理者のみ、他メンバーに対し **`PATCH/DELETE /api/companies/:companyId/members/:userId`** でロール変更・除外。非管理者は閲覧のみ。

**要望**（マスタ表 #16 行とも同一）— **OK**（追加要望なし。会話 2026-04-23）。


### 17 — `/company/referrals`

**前提:** 未ログイン → `/auth/login`。電話未認証 → `/auth/register`。`company_id` なし → `/dashboard`。**企業 `role !== 'admin'`** → **`/company`**（**管理者のみ**この画面を表示）。

**表示:** 見出し「**紹介一覧**」。**`ReferralList`** が `GET /api/companies/:companyId/referrals`（管理者のみ可）で **`referrals`**（自社が紹介元）＋紹介先 **`companies`** を取得。0件時は案内文。あり時はサマリー（全体件数・本登録済件数）とテーブル（企業名・登録日・ステータスバッジ：本登録／仮登録など）。

**機能:** **閲覧のみ**（一覧取得・表示。画面からの追加・編集・削除なし）。

**要望**（マスタ表 #17 行とも同一）— **OK**（追加要望なし。会話 2026-04-23）。


### 18 — `/company/badges`

**前提:** 未ログイン／電話未認証／`company_id` なし／非 **admin**／会社 **`status !== 'active'`** はいずれも **`/company` 等へリダイレクト**（`referrals` と同様の管理者＋本登録企業）。

**表示:** 「バッジ管理」＋説明。**`BADGE_DISPLAY_ORDER`** の7バッジ（本人確認・法人・建設業許可・保険・CCUS・グリーンサイト・反社）をチップ＋取得済／期限切れ／審査中／未取得。**新5バッジ**は未取得・期限切れ時 **`/company/badges/{type}/apply` へのリンク**（申請する／更新する）、審査中は文言のみ。**反社**は審査中は「審査中です」。未取得・不合格・期限切れ再申請時は **`AntiSocialCheckApplyButton` `variant="link"`**（**`/company` の反社申込ボタンと同じ API**）。**申請履歴**テーブル（`badge_applications` あり時）。

**要望**（マスタ表 #18 行とも同一）— **OK**（反社の申請導線を `/company` と揃えて実装。会話 2026-04-23）。


### 19 — `/company/badges/[badgeType]/apply`（動的）

**有効な `badgeType`:** `corporate` / `construction_license` / `insurance` / `ccus` / `greensite` のみ。それ以外は **`/company/badges`** へリダイレクト。

**前提:** 未ログイン／電話未認証／`company_id` なし／非 **admin**／会社 **`status !== 'active'`** は **`/company` 等へリダイレクト**。

**表示・機能:** 「バッジ管理に戻る」リンク。**`BadgeApplyClient`** — `construction_license` は **`ConstructionLicenseForm`**、`insurance` は **`InsuranceForm`**、それ以外3種は **`BadgeApplicationForm`**（`BADGE_FORM_CONFIGS`）。送信は主に **`POST /api/badge-applications`**（multipart）。成功後は完了表示ののち **`/company/badges`** へ自動遷移。

**要望**（マスタ表 #19 行とも同一）— **OK**（追加要望なし。会話 2026-04-23）。


---

## 自由記述（細かいラベル・会話の拾い出し用）

- 要望のメモ、20a〜d / 21a〜d への振り分け、22 のスコープ相談など、表に入りきらない内容はここに追記してよい。

---

## 再開用メモ

- **「案件＋管理」**（表の 1〜8）のメモは下 `### 案件表 #1` … `#8`。**ブロック C #16〜#19**（`members` / `referrals` / `badges` / `badges/.../apply`）は **OK**（下 `### 16`〜`### 19`）。**次**はマスタ表 **ブロック A #1** `/auth/login`（要望欄未記入の小さい # からでも可）。  
- ブロック A（#1〜11）の**要望**が**未記入**なら**表に必ず写す**。
- **全 # 埋まった**（又はスキップ確定）あと、上記マスタ表の体裁を整えて**完成版**とする即可。
