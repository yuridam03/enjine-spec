# Task 8-14: company structured fields の表示 / 開示 UI 整備 Plan

- **背景/目的**:
  - `8-1`〜`8-13` で `companies` に structured fields を追加し、migration / backfill / remediation / audit / acpctl 入口までは整った。
  - ただし UI 表示側はまだ `company.address` / `company.contactInfo` の集約文字列を主に使っており、structured fields の恩恵が入力・内部品質改善に留まっている。
  - `/company` とマッチ成立後の連絡先開示で structured fields を優先表示し、利用者からも新データ構造が意味を持つ状態にする。
- **非ゴール**:
  - `companies` テーブルの schema 追加や再 migration
  - 住所入力 UI の全面 redesign
  - 公開プロフィール `/companies/[id]` の情報設計刷新
- **関連する過去 plan**:
  - [2026-03-31_task8-1_company-structured-address-contact-migration.md](./2026-03-31_task8-1_company-structured-address-contact-migration.md)
  - [2026-03-31_task8-2_company-structured-fields-test-rollout.md](./2026-03-31_task8-2_company-structured-fields-test-rollout.md)
  - [2026-03-31_task8-4_company-structured-fields-normalization-remediation.md](./2026-03-31_task8-4_company-structured-fields-normalization-remediation.md)
  - [2026-03-31_task43-11_test-environment-final-acceptance.md](./2026-03-30_task43-11_test-environment-final-acceptance.md)
- **前提条件・制約**:
  - structured fields が空の row では、現行互換の `address` / `contactInfo` fallback を維持する。
  - contact disclosure はマッチ成立後だけであり、開示条件自体は変えない。
  - `contact_notes` は存在しない row が多いため、空のときは UI に出さない。
- **設計方針**:
  - 表示用の source of truth は `CompanyResponse` の structured fields を優先し、fallback は helper 層で吸収する。
  - `/company` は「所在地」「連絡先」をただの 1 本文字列ではなく、郵便番号 / 住所構成 / 電話 / メール / 担当者 / 備考の粒度で見せる。
  - マッチ成立後の開示 UI も同様に structured contact を優先し、legacy `contactInfo` のみしかない row では既存表示に戻す。
- **影響範囲**:
  - `src/components/company/CompanyProfile.tsx`
  - `src/components/applications/ApplicationDetail.tsx`
  - `src/lib/companies/helpers.ts`
  - 必要なら company / application helper の response shape
- **実装ステップ**:
  1. `CompanyResponse` と application detail helper で、structured address/contact を表示側が扱いやすい形に揃える。
  2. `/company` の企業情報表示を structured fields 優先に変更し、空項目は非表示または fallback にする。
  3. マッチ成立後の連絡先開示 UI を structured contact 優先に変更し、電話 / メール / 担当者 / 備考を分けて表示する。
  4. 既存 fallback row で表示が壊れないことを unit test で固める。
  5. test 環境 live で `/company` と応募承認後導線を確認する。
- **リスクとロールバック**:
  - リスク: structured fields が一部空の row で表示欠落が起きる。
    - 対策: helper で `structured -> legacy fallback` を統一し、UI では空項目を無理に表示しない。
  - リスク: contact disclosure の情報量が増えて mobile で崩れる。
    - 対策: disclosure card を情報行ベースで組み、長い値は折り返し前提にする。
  - ロールバック: 表示コンポーネントを commit 単位で戻せばよい。DB 変更は伴わない。
- **テスト計画**:
  - `/company` 表示で structured fields あり / fallback row の両方を unit test
  - マッチ成立後の disclosure 表示で structured contact / fallback contact の両方を unit test
  - `npx tsc --noEmit`
  - test 環境 live で `/company` と応募承認済み詳細を smoke verify
- **受け入れ条件**:
  - `/company` で structured fields があれば個別項目として見えること
  - structured fields が無い row でも従来どおり最低限の所在地・連絡先表示が残ること
  - マッチ成立後の disclosure で電話 / メール / 担当者 / 備考を分けて表示できること
  - 既存の開示条件や認可は変わらないこと
