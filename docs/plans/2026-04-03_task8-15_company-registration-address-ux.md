# 8-15. 登録画面 住所入力UX改善（市区町村必須化・郵便番号補完）

### 8-15. 登録画面 住所入力UX改善（市区町村必須化・郵便番号補完）
- **背景/目的**:
  - `8-1` で company address を structured fields 化した結果、登録フォームは `郵便番号 / 都道府県 / 市区町村 / 番地 / 建物名` に分割された。
  - ただし現状は `都道府県` と `streetAddress` だけが必須で、`市区町村` は任意のままになっているため、`東京都1-1-1` のような不完全住所でも登録できる。
  - さらに `streetAddress` のラベルが「番地」だが、実際には町名+番地をまとめて受ける入力であり、UI文言と保存契約が噛み合っていない。
  - 登録時の離脱を減らしつつ structured address の品質を底上げするため、登録/編集の address UX を見直し、郵便番号からの自動補完を導入する。
- **非ゴール**:
  - `companies` schema の追加変更
  - 日本国外住所への対応
  - legacy importer / backfill ロジックの再実行
  - public 検索や company 表示 UI の redesign
  - 建物名までの完全自動補完
- **関連する過去plan**:
  - [2026-03-13_task7-initial-registration-flow.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task7-initial-registration-flow.md)
  - [2026-03-13_task8-company-crud-api.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task8-company-crud-api.md)
  - [2026-03-31_task8-1_company-structured-address-contact-migration.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-31_task8-1_company-structured-address-contact-migration.md)
  - [2026-03-31_task8-14_company-structured-fields-display-and-disclosure-ui.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-31_task8-14_company-structured-fields-display-and-disclosure-ui.md)
- **前提条件・制約**:
  - create/update API は既に `postalCode / prefecture / city / streetAddress / building` を受けられるため、今回の中心は UI と validation の整合である。
  - 既存 row 編集時は legacy fallback が残っているため、空欄初期化や誤上書きを起こさないこと。
  - 郵便番号補完は「候補住所の高信頼入力支援」に留め、手入力の自由は残す。
  - 補完失敗時に登録不能にしてはいけない。郵便番号 API は補助機能であり、source of truth は最終的なユーザー入力値とする。
- **設計方針**:
  - `city` を登録/編集の必須項目へ引き上げ、`prefecture + city + streetAddress` が最低限の住所セットになるようにする。
  - form だけでなく validation 層でも、structured address を明示送信する create/update payload では `prefecture + city + streetAddress` の欠落を 400 として返し、UI と API の整合を取る。
  - `streetAddress` の表示ラベルは「町名・番地」に変更し、placeholder も `神宮前1-2-3` の実態に合わせる。
  - 郵便番号は 7 桁入力時にサーバー経由で lookup し、取得できた `prefecture / city / town` を form へ反映する。
  - 外部 API は直接クライアントから叩かず、`/api/postal-code/lookup` の薄い proxy route を挟んで timeout / error message / shape 正規化を吸収する。
  - lookup で得られる町域は `city` と `streetAddress` に分けて反映し、既に手入力済みの値を無条件で潰さない。自動入力直後のみ `town` を `streetAddress` 初期値へ入れ、以後はユーザー編集を優先する。
  - 同一郵便番号で候補が複数ある場合は、`prefecture / city` が全候補で一致するときだけ自動反映し、`town` は自動確定しない。候補競合は補助メッセージで手入力へ逃がす。
- **影響範囲**:
  - `src/components/auth/NewCompanyForm.tsx`
  - `src/components/company/CompanyEditForm.tsx`
  - `src/lib/companies/validation.ts`
  - `src/lib/companies/contact-address.ts`
  - 新規 `src/app/api/postal-code/lookup/route.ts`
  - 関連 unit / route tests
- **実装ステップ**:
  1. 郵便番号 lookup route を追加し、外部 API 応答を `prefecture / city / town` へ正規化する。
  2. lookup route の unit test を追加し、正常系・not found・複数候補・upstream error・不正郵便番号を固定する。
  3. `validateCreateCompanyInput` と `validateUpdateCompanyInput` に structured address completeness check を追加し、必要なら field-level error を返せる shape へ拡張する。
  4. `NewCompanyForm` に postal lookup state を追加し、7 桁到達時または blur 時に補完を発火する。
  5. `NewCompanyForm` の validation を `prefecture + city + streetAddress` 必須に修正し、ラベルを「町名・番地」へ変更する。
  6. `CompanyEditForm` にも同じ validation / postal lookup UX を適用し、登録後編集で体験差が出ないようにする。
  7. 既存 helper / tests を更新し、自動補完後 payload と fallback formatter の期待値を揃える。
- **リスクとロールバック**:
  - リスク: 郵便番号 API 遅延で入力体験が悪化する。
    - 対策: debounce ではなく 7 桁確定時のみ発火し、loading/error を軽く表示する。submit はブロックしない。
  - リスク: 自動補完で手入力住所を上書きしてしまう。
    - 対策: 自動補完は未編集欄または直前 lookup 由来の値だけに反映し、ユーザー変更後は上書きしない。
  - リスク: `city` 必須化で既存テストや legacy row 編集が崩れる。
    - 対策: 編集初期値は fallback から `city` を復元し、未復元 row は従来 address 文字列からの parse に依存する。
  - ロールバック: lookup route と form 側 state を戻せば、既存の手入力フローへ戻せる。DB 変更は伴わない。
- **テスト計画**:
  - postal lookup route: success / invalid / not found / multiple results / upstream failure
  - company validation: structured address を送る create/update payload で `city` 欠落を reject し、legacy `address` 単独 payload は互換維持する
  - `NewCompanyForm`: `city` 必須、postal lookup による自動入力、lookup 失敗時も手入力 submit 可能
  - `CompanyEditForm`: `city` 必須、postal lookup による補完、既存値が不必要に上書きされない
  - `npm test -- src/app/api/postal-code/lookup/route.test.ts src/__tests__/unit/companies/validation.test.ts src/__tests__/unit/components/auth/NewCompanyForm.test.tsx src/__tests__/unit/components/company/CompanyEditForm.test.tsx`
- **未決事項**:
  - 郵便番号 lookup の upstream は public API 依存になるため、rate limit / SLA は将来の内製データ化余地を残す。
  - 町域が長いケースで `town + 番地` の初期値表示をどう見せるかは、実データ確認後に微調整の余地がある。
