### 8-2. 企業住所・連絡先構造化のtest環境反映
- **背景/目的**:
  - `8-1` で `companies.address` / `companies.contact_info` の後方互換を維持しつつ、structured fields 追加、company create/update API 拡張、フォーム分割、legacy importer 対応まで repo 実装は完了した。
  - ただし、test 環境にはまだ migration 適用と build / restart が入っておらず、`8-1` の挙動を live で確認できない。
  - 本 task では、test DB に migration を適用し、test 環境へ新 build を載せたうえで、既存 row fallback と新 structured 入力の両方が崩れないことを確認する。
- **非ゴール**:
  - 本番環境への rollout
  - 3699件 full importer の再リハーサル
  - low-confidence row の手動クリーニング
  - `address` / `contact_info` の削除
- **関連する過去plan**:
  - [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - [2026-03-17_task43-deploy-test-environment.md](./2026-03-17_task43-deploy-test-environment.md)
  - [2026-03-30_task43-10_test-env-process-ownership-unification.md](./2026-03-30_task43-10_test-env-process-ownership-unification.md)
  - [2026-03-30_task43-11_test-environment-final-acceptance.md](./2026-03-30_task43-11_test-environment-final-acceptance.md)
  - [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
- **前提条件・制約**:
  - test 環境 runtime は `systemd + User=enjine_deployer + port 3037` を正とする
  - DB migration は以下 3 本をこの順序で適用する
    - `20260331093000_add_structured_company_fields.sql`
    - `20260331093100_update_create_company_rpc_structured_fields.sql`
    - `20260331093200_backfill_structured_company_fields.sql`
  - migration 適用後は app build / restart が必要
  - 既存 live row の多くは structured columns が空の可能性があるため、fallback 表示の確認を必須にする
- **設計方針**:
  - rollout は `DB -> app deploy -> live verification` の 3 段階で扱う
  - `8-1` の acceptance を test 環境で再現できる最低限の checklist を持つ
  - 新規 structured 入力だけでなく、旧 row fallback の read path も確認する
  - 重大不具合が出た場合はこの task で無理に仕様変更せず、follow-up を切る
- **実装ステップ**:
  1. 現在の test 環境 runtime を確認する
     - `scripts/acp/acpctl test-env-runtime verify --remote`
  2. test DB に migration を順次適用する
     - structured columns 追加
     - `create_company_and_assign_admin` RPC 更新
     - 既存 `companies` row への conservative backfill
  3. test 環境へ `8-1` 実装済み build を反映し、`enjine-test` を restart する
  4. DB smoke check を行う
     - `companies` に新カラムが存在する
     - 既存 row で `prefecture / street_address / contact_phone / contact_email / contact_person` が一部 backfill されている
  5. live UI / API で create path を確認する
     - 新規企業登録フォームが分割入力で表示される
     - 登録 payload / 保存結果に structured fields が反映される
  6. live UI / API で update path を確認する
     - `/company` 編集画面が legacy row でも値を表示する
     - 保存後も `address / contact_info` fallback が壊れない
  7. read path を確認する
     - `/company` 表示
     - company public detail
     - 承認済み application detail の contact disclosure
  8. importer readiness を確認する
     - mapping test / dry-run 相当の smoke で structured columns を出していること
  9. evidence を整理し、`43-11` の受け入れ確認へ引き継ぐ
- **チェックリスト（必須）**:
  - DB
    - `companies` に新 structured columns が存在する
    - `create_company_and_assign_admin` が新引数で動作する
    - backfill 後に既存 row の一部が structured columns を持つ
  - company create/edit
    - 新規登録フォームが `郵便番号 / 都道府県 / 市区町村 / 番地 / 建物名 / 電話 / メール / 担当者名 / 備考` で表示される
    - 既存 company 編集画面が legacy row でも空欄だらけにならない
    - 保存後に `address` / `contact_info` 互換表示が壊れない
  - read path
    - `/company` が正常表示される
    - public company detail が正常表示される
    - 承認後の連絡先開示が structured 優先 + fallback で機能する
  - runtime
    - `scripts/acp/acpctl test-env-runtime verify --remote` が通る
- **証跡**:
  - migration 実行ログ
  - `scripts/acp/acpctl test-env-runtime verify --remote`
  - `docs/screenshots/2026-03-31_task8-1-1_company-rollout/`
  - 必要なら対象 row の DB snapshot
- **リスクとロールバック**:
  - リスク: migration 適用後に company create RPC が壊れる
    - 対策: DB smoke check と新規 company create を最優先で確認する
  - リスク: 既存 row が structured 空のままで edit form が空欄化する
    - 対策: fallback 表示を live で確認する
  - リスク: build だけ反映され、DB migration が未適用の不整合状態になる
    - 対策: `DB -> build/restart -> verify` の順序を固定する
  - ロールバック: app は直前 build へ戻せるが、migration は additive なので read path を旧コードへ戻しても致命傷にならないことを前提にする
- **テスト計画**:
  - local では unit/integration/tsc を通す
  - test 環境では DB smoke + live create/edit/read smoke を行う
  - 既存 row と新規 row をそれぞれ 1 件ずつ確認する
- **完了条件**:
  - test DB migration が適用済み
  - test 環境で新 build が稼働している
  - company create/edit/read の主要導線が確認済み
  - `8-1` を `43-11` の受け入れ確認へ渡せる状態になっている
