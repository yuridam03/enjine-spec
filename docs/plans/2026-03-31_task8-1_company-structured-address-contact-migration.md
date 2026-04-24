# Task 8-1: 企業住所・連絡先の構造化移行 Plan

**日付:** 2026-03-31
**タグ:** company, schema, api, ui, migration, legacy-import
**ステータス:** Draft（codex レビュー待ち）

---

## 背景 / 目的

現行の `companies` は `address` と `contact_info` をどちらも単一の自由入力文字列で保持している。

- 初回登録フローは `所在地` と `連絡先` を 1 項目で入力する前提で設計された
- マッチング成立後の連絡先開示も `companies.contact_info` 1 項目をそのまま見せる前提で実装されている
- 公開一覧 / 検索も `companies.address` のフリーテキスト検索に依存している

一方で legacy 元データでは、少なくとも以下の粒度は持っていた。

- 住所: `prefectures` + `address`
- 連絡先: `phoneNumber` + `email` + 代表者名

つまり current 側で情報を潰しており、その結果として以下の負債が出ている。

- 住所の表記ゆれを吸収しにくい
- 連絡先のバリデーションができない
- マッチング後にどの粒度を開示しているのか制御しにくい
- importer で元の構造を失う
- 今後の検索 / 請求 / CRM 連携 / 本番運用で再利用しづらい

本 task では、既存互換を壊さずに `companies.address` / `companies.contact_info` を段階的に構造化フィールドへ移行する。
加えて、「なるべく完全に近い structured data を持つ」ことを目的に、単なる分割ではなく
**raw source を失わずに normalize する設計**を採る。

## 非ゴール

- 既存 `address` / `contact_info` カラムの即時削除
- 全既存データの完全自動分解保証
- 公開一覧や検索ロジックの全面 redesign
- マッチング仕様の再定義
- legacy archive の再モデリング

## 関連する既存 plan

- [2026-03-13_task7-initial-registration-flow.md](./2026-03-13_task7-initial-registration-flow.md)
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
- [2026-03-13_task9-company-management-ui.md](./2026-03-13_task9-company-management-ui.md)
- [2026-03-13_task18-company-user-search.md](./2026-03-13_task18-company-user-search.md)
- [2026-03-13_task20-application-management-matching.md](./2026-03-13_task20-application-management-matching.md)
- [2026-03-14_public-listing-sitemap.md](./2026-03-14_public-listing-sitemap.md)
- [2026-03-26_core-migration-mapping.md](../reference/2026-03-26_core-migration-mapping.md)

## 前提条件・制約

- test / staging 環境は importer で再構築する前提なので、UI/API だけでなく legacy import も新カラムを埋める必要がある
- 既存の `companies.address` / `companies.contact_info` を参照している画面・API・PDF・matching レスポンスは多いため、即時削除ではなく互換維持が必要
- public 検索 / 一覧は当面 `address` フリーテキストに依存してもよいが、新カラム導入後は structured -> legacy fallback で読める形にする
- `create_company_and_assign_admin` RPC を含む company 作成経路を壊さないこと
- 「自動補正しすぎて元情報を失う」ことは避ける。曖昧なケースでは、無理に埋め切るより raw / fallback を保持する
- full legacy company export（3699 件）を spot 集計した限り、主要 source の nullish 件数は約半数ある
  - `prefectures`: 1992 nullish / 1707 string
  - `address`: 1992 nullish / 1707 string
  - `phoneNumber`: 1986 nullish / 1712 string
  - `email`: 2111 nullish / 1584 string
  - `representativeLastName`: 1987 nullish / 1712 string
  - `representativeFirstName`: 1987 nullish / 1712 string
- したがって受け入れ条件は「全 row を完全 structured 化」ではなく、「source がある row を high-confidence で structured 化し、source がない row は fallback / review に落とす」で設計する

## 設計方針

### 1. 旧カラムは残し、新カラムを追加する

`companies` に以下の nullable カラムを追加する。

- `postal_code`
- `prefecture`
- `city`
- `street_address`
- `building`
- `contact_phone`
- `contact_email`
- `contact_person`
- `contact_notes`

当面は `address` / `contact_info` も残す。

### 2. 新カラムを正、旧カラムを互換フィールドへ寄せる

- 新フォーム / 新API は structured fields を正として受け取る
- 保存時に structured fields から `address` / `contact_info` を組み立てる
- 既存 row は structured fields が空でも読めるよう、表示時は legacy fallback を維持する

### 3. importer でも構造を維持する

legacy import では以下を同時に埋める。

- `prefectures` -> `prefecture`
- `address` -> `street_address` または fallback address body
- `phoneNumber` -> `contact_phone`
- `email` -> `contact_email`
- 代表者名 -> `contact_person`

そのうえで互換用に `address` / `contact_info` も従来どおり生成する。

### 4. raw / normalized / fallback を分ける

「なるべく完全」を狙うため、扱う情報を次の 3 層に分ける。

1. **raw source**
   - legacy archive や入力直後の値
   - 自動補正前の事実として扱う
2. **normalized structured fields**
   - `prefecture`, `city`, `contact_phone`, `contact_email` など
   - 高信頼で補正できる範囲だけ埋める
3. **backward-compatible fallback**
   - `address`, `contact_info`
   - 既存画面・既存API・既存PDF互換のため維持する

current `companies` では structured fields を正に寄せるが、
imported row の raw source 自体は legacy archive 側から追える状態を維持する。

### 5. normalize は conservative に行う

自動補正は「本来のあるべき形へ近づける」が、低信頼の推定は確定値として保存しない。

- 電話番号
  - 全角 -> 半角
  - 不要文字除去
  - ハイフン正規化
  - 桁数チェック
- メール
  - trim
  - 小文字化
  - 明らかな不正形式の除外
- 住所
  - 都道府県の正規化
  - 郵便番号抽出
  - 市区町村・番地・建物名の高信頼分離
- 担当者名
  - 空白正規化
  - 電話番号 / メール断片の除外

曖昧なケースは
- partial structured のみ保存
- 既存 `address` / `contact_info` fallback を残す
- review 用 warning に載せる
のいずれかで扱う。

### 6. 開示ロジックは互換維持しつつ structured 優先へ寄せる

matching 後の連絡先開示は当面この順で扱う。

1. `contact_phone` / `contact_email` / `contact_person` / `contact_notes` から整形
2. 構造化値が空なら `contact_info`

これにより既存データは壊さず、新規データは粒度のある表示へ移行できる。

## 実装対象

- DB migration
  - `companies` 追加カラム
  - 必要なら補助 index / generated fallback 更新
- company 作成 RPC
  - `create_company_and_assign_admin`
- validation / helpers
  - `src/lib/companies/validation.ts`
  - `src/lib/companies/helpers.ts`
- create / update API
  - `/api/companies`
  - `/api/companies/[id]`
- 企業登録 / 編集 UI
  - `NewCompanyForm`
  - `CompanyEditForm`
- 企業表示 / 管理 / matching / PDF
  - `CompanyProfile`
  - admin companies list/detail
  - `ApplicationDetail`
  - purchase order / invoice 周辺の company snapshot
- legacy importer
  - `scripts/legacy/core_migration_mapping.mjs`
  - normalization summary / warning artifact
  - 関連 docs / tests

## 実装ステップ

1. full legacy company export の field audit を先に固定し、null rate / malformed rate / representative sample を artifact 化する
2. `companies` に structured address / contact カラムを追加する migration を作成する
3. `create_company_and_assign_admin` RPC を拡張し、新カラムも受け取れるようにする
4. company validation を `legacy text + structured fields` 併用に更新する
   - 新入力では structured fields を受ける
   - 旧API互換のため `address` / `contactInfo` だけでも保存可能にして、内部で structured fallback を作る
5. helper 層に以下を追加する
   - structured address formatter
   - structured contact formatter
   - legacy -> structured fallback mapper
   - normalize phone / email / address / person helpers
   - warning / confidence を返す normalization result helper
6. `NewCompanyForm` と `CompanyEditForm` を分割入力へ変更する
   - 住所: 郵便番号 / 都道府県 / 市区町村 / 番地 / 建物名
   - 連絡先: 電話 / メール / 担当者名 / 備考
   - 旧 row の編集では legacy 値を壊さないよう初期値変換を入れる
7. `/api/companies` と `/api/companies/[id]` の create/update を structured 優先へ変更し、保存時に `address` / `contact_info` を再生成する
8. `CompanyProfile`, admin companies, matching 開示, PDF 表示を structured 優先 + legacy fallback に変更する
9. importer を更新し、legacy source から structured カラムも埋める
   - どの source field から何を埋めたかを trace できる形にする
   - low-confidence row 数を summary に出す
10. test env に importer を再適用して、既存 row の fallback と新 row の structured 表示を確認する
11. low-confidence row と source-missing row を棚卸しし、手動 review が必要なケースを別 artifact へ出す

## テスト計画

- migration / RPC
  - 新カラム追加後も company 作成 RPC が壊れない
- unit
  - structured address formatter
  - structured contact formatter
  - legacy fallback formatting
  - validation の互換性
  - normalize phone / email / prefecture / postal code の代表ケース
  - low-confidence 判定が過剰補正しないこと
- API
  - structured fields で create / update できる
  - legacy payload でも create / update が壊れない
  - response が structured fields を返す
- UI
  - 新規登録フォームで structured 入力できる
  - 既存 company の編集画面が legacy row でも開ける
  - matching 成立後の連絡先表示が structured 優先になる
- importer
  - baseline field audit artifact が出る
  - legacy `prefectures`, `address`, `phoneNumber`, `email`, 代表者名が structured columns へ入る
  - 互換用 `address` / `contact_info` も従来どおり生成される
  - normalization summary / warning artifact が出る

## 受け入れ条件

- 新規 / 更新 company は structured address / contact を保存できる
- 既存 row は `address` / `contact_info` fallback により表示崩れしない
- matching / PDF / admin / public の company 表示が壊れない
- importer 再実行後、source が存在する row は structured columns が high-confidence で埋まり、source 欠損 row は null + fallback で残せる
- `companies.address` / `companies.contact_info` を直に自由入力している設計から段階的に脱却できる
- high-confidence な補正は自動反映され、低信頼ケースは raw source を失わず review 可能である

## リスクとロールバック

- リスク: 既存の `address` / `contact_info` 依存箇所が広く、見落とすと表示欠落が起こる
  - 対策: formatter helper を共通化し、構造化値がなくても legacy fallback を返す
- リスク: 既存データの自動分解精度は限定的
  - 対策: importer では「分かるものだけ structured に入れる」、不明分は legacy text を維持する
- リスク: 過剰な normalize により誤った structured 値を確定してしまう
  - 対策: conservative normalize + warning / confidence を採用し、低信頼ケースは review 対象に落とす
- ロールバック: 新カラムを読まない旧コードへ戻しても、`address` / `contact_info` を維持しているため表示は継続できる

## 将来の拡張候補

- `address` / `contact_info` を generated / read-only fallback に寄せる
- public 検索を `prefecture`, `city` ベースへ改善する
- contact disclosure の粒度を role / company status ごとに制御する
- 住所正規化や郵便番号補完 API を導入する
- normalization warning を admin review queue に載せる
