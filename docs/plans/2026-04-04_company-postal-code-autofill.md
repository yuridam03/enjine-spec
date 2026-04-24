### 郵便番号から住所自動入力機能の追加
- **背景/目的**:
  - 取引先要望として、会社情報の登録画面と編集画面で郵便番号から都道府県・市区町村・町名を自動補完したい。
  - 関連 Plan `8-15` で住所入力 UX 改善の設計は整理済みだが、この Notion タスクでは「会社情報登録・編集における郵便番号自動入力」を単独で追跡できる状態へ落とし込む必要がある。
  - 現在のワークツリーには `src/app/api/postal-code/lookup/route.ts`、`src/lib/companies/postal-code.ts`、`NewCompanyForm`、`CompanyEditForm`、関連テストの差分が既に存在するため、実装時は greenfield ではなく既存下書きの精査・仕上げとして扱う。
- **非ゴール**:
  - `companies` テーブルや RPC の追加 schema 変更
  - 日本国外住所への対応
  - 建物名までの完全自動補完
  - 郵便番号 API の内製化や独自マスタ運用
  - public 会社一覧/詳細 UI の改修
- **関連する過去plan**:
  - [2026-04-03_task8-15_company-registration-address-ux.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-03_task8-15_company-registration-address-ux.md)
  - [2026-03-31_task8-1_company-structured-address-contact-migration.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-31_task8-1_company-structured-address-contact-migration.md)
  - [2026-03-13_task8-company-crud-api.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-13_task8-company-crud-api.md)
- **前提条件・制約**:
  - 外部 API は無料で公開されている `zipcloud` を採用する。公式仕様上の検索エンドポイントは `https://zipcloud.ibsnet.co.jp/api/search` で、郵便番号 7 桁検索と複数候補返却に対応している。
  - 外部 API はクライアントから直接叩かず、Next.js route handler を介して timeout・error message・rate limit・レスポンス正規化を吸収する。
  - lookup 失敗時もフォーム送信自体は止めず、source of truth は最終的なユーザー入力値とする。
  - 既存の legacy address fallback を壊さず、既に手入力された `streetAddress` を lookup が無条件で上書きしないこと。
  - 住所自動補完はこのタスクの対象だが、現在ワークツリーに未コミット差分があるため、実装時は既存差分の取り込み方針を先に確認する。
- **設計方針**:
  - 郵便番号 7 桁到達時に `/api/postal-code/lookup` を呼び、ZipCloud の `address1/address2/address3` を `prefecture/city/town` へ変換する。
  - `town` は `streetAddress` の初期値としてのみ使い、ユーザーが編集した後は再 lookup で上書きしない。
  - `prefecture` と `city` についても、手動編集後は古い lookup 応答や後続 lookup が無条件で上書きしないルールを明示し、登録/編集で同じ挙動にする。
  - 同一郵便番号で町域候補が複数ある場合は、`prefecture` と `city` のみ自動反映し、`streetAddress` は警告文付きで手入力へ逃がす。
  - 登録 API と編集 API は structured address completeness を守り、`prefecture + city + streetAddress` の不足を field-level error として返す。
  - UI 文言は「町名・番地」を基準に統一し、登録画面と編集画面で validation copy・postal lookup notice・failure message の体験差を出さない。
- **影響範囲**:
  - `src/app/api/postal-code/lookup/route.ts`
  - `src/lib/companies/postal-code.ts`
  - `src/components/auth/NewCompanyForm.tsx`
  - `src/components/company/CompanyEditForm.tsx`
  - `src/lib/companies/validation.ts`
  - `src/app/api/companies/route.ts`
  - `src/app/api/companies/[id]/route.ts`
  - 関連 unit / route tests
- **実装ステップ**:
  1. 既存の未コミット差分と `8-15` の設計を突き合わせ、影響ファイルごとの `file / keep|rework|discard / rationale / verification` 棚卸し表を PR メモまたはタスク作業メモへ残し、その表を今回タスクの source of truth と rollback 基準として固定する。
  2. `postal-code` lookup route/helper を仕上げ、表示用郵便番号整形と複数町域 handling を安定させた上で、local `/api/postal-code/lookup` の rate limit は 429、ZipCloud upstream の non-200・異常 payload・network error は 502、timeout は 504 として正規化する。
  3. shared validation/helper と field-level error shape を先に揃え、structured address completeness は request に `postalCode / prefecture / city / streetAddress / building` のいずれかが含まれる場合にのみ適用し、legacy の `address` 単独 request は従来どおり許容する。
  4. `NewCompanyForm` と `CompanyEditForm` の郵便番号補完 UX を同時に揃え、補完成功・失敗・複数候補時の notice と local validation copy を統一する。
  5. `CompanyEditForm` と `PATCH /api/companies/[id]` は legacy fallback を維持したまま、`prefecture / city / streetAddress` の manual override 保持と再保存の整合を取る。
  6. route/form/validation のテストを更新して、正常系・複数候補・timeout・upstream failure・rate limit・stale response race・manual override 保持を回帰テストへ固定する。
- **リスクとロールバック**:
  - リスク: 公開 API の遅延や停止で入力体験が悪化する。
    - 対策: lookup は補助機能に限定し、timeout とエラーメッセージを route handler 側で吸収する。
  - リスク: 郵便番号再入力で手打ちの町名・番地を上書きしてしまう。
    - 対策: autofill は空欄または直前の自動補完値だけに限定し、ユーザー編集後は保持する。
  - リスク: legacy row 編集時に `city` や `streetAddress` が欠落し、PATCH が 400 になる。
    - 対策: 編集初期値は fallback parse を通し、未整形データの保存導線を先に確認する。
  - ロールバック: proxy route と form 側の lookup state だけでなく、`src/lib/companies/validation.ts`、`src/app/api/companies/route.ts`、`src/app/api/companies/[id]/route.ts` の structured address completeness 変更を同一 PR/同一コミット単位で戻し、UI と API 契約の厳しさを同時に巻き戻す。DB 変更は伴わない。
- **テスト計画**:
  - `src/app/api/postal-code/lookup/route.test.ts` で invalid / success / multiple towns / not found / timeout(504) / upstream failure(502) / rate limit を確認する。
  - `src/__tests__/unit/companies/validation.test.ts` で structured address 必須条件と field-level error shape を確認する。
  - `src/__tests__/unit/components/auth/NewCompanyForm.test.tsx` で自動補完、複数町域、lookup failure 時の notice、submit 継続可否、古い lookup 応答が新しい入力を上書きしないこと、`prefecture / city / streetAddress` の manual override 保持を個別に確認する。
  - `src/__tests__/unit/components/company/CompanyEditForm.test.tsx` で `prefecture / city / streetAddress` の manual override 保持、複数町域、lookup failure 時の notice、保存 payload、古い lookup 応答の無効化を確認する。
  - `src/__tests__/integration/companies/crud.test.ts` で POST の structured address 不備、PATCH の structured address clear failure、PATCH の building-only update 時の legacy fallback 再利用を必須回帰として固定する。
  - 登録画面と編集画面で同じ failure condition に対して同じ validation copy / postal lookup notice を出すことを目視または component test で確認する。
- **未決事項**:
  - `zipcloud` の公開 API は無料だが利用規約上いつでも制限・停止されうるため、中長期では郵便番号データ内製化の余地を残す。
  - 複数町域候補を UI 上でセレクト表示するか、現状どおり案内文だけに留めるかは、実運用で入力ミスが残る場合の次段改善テーマとする。
