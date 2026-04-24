### 対応業種未設定時は求人上で未登録と表示する
- **背景/目的**:
  現在、company の対応業種が空のときは job posting 側ではセクション自体が消えるため、利用者から見ると「未設定」なのか「非表示仕様」なのか分からない。取引先要望どおり、求人画面では明示的に `未登録` と表示する。
- **非ゴール**:
  company 側の必須化、business category 入力導線の変更、company 詳細ページの表示変更はやらない。
- **関連する過去plan**:
  [2026-04-04_business-category-field.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_business-category-field.md)
  対応業種フィールド導入の元設計。
- **前提条件・制約**:
  DB schema 変更は不要。
  対象は **求人に紐づく company 情報の表示面** に限定する。company profile 自体は現状維持。
  `businessCategoryLargeCodes` / `businessCategorySmallCodes` が両方空なら `未登録` と判定する。
  現状の public/admin/self job posting data には company 業種コードが十分に流れていないため、表示面に必要な最小限の response shape 追加は許容する。
- **設計方針**:
  public 求人詳細・自社求人詳細・admin 求人詳細の company 情報セクションに `未登録` fallback を追加する。
  既に chip 群を出している箇所はそのまま使い、empty case だけ text fallback へ寄せる。
  一覧カードは今回の対象外とし、新規に対応業種表示は追加しない。
  company 情報取得と response shape は、detail surfaces に必要な業種コードだけ最小限追加する。
- **影響範囲**:
  [src/components/public/JobPostingPageContent.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/JobPostingPageContent.tsx)
  public detail の fallback。
  [src/lib/public/job-posting.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/public/job-posting.ts)
  public detail に company 業種コードを流す。
  [src/app/job-postings/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/job-postings/[id]/page.tsx)
  自社 detail へ company 業種コードを補完する。
  [src/lib/job-postings/helpers.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/job-postings/helpers.ts)
  自社 detail response shape に optional 業種コードを追加する。
  [src/app/admin/job-postings/[id]/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/admin/job-postings/[id]/page.tsx)
  admin detail の fallback。
  [src/app/api/admin/job-postings/[id]/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/admin/job-postings/[id]/route.ts)
  [src/lib/admin/job-postings/helpers.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/admin/job-postings/helpers.ts)
  admin detail に company 業種コードを流す。
  [src/components/job-postings/JobPostingDetail.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/job-postings/JobPostingDetail.tsx)
  自社 detail の fallback。
  関連 component test / detail page test。
- **実装ステップ**:
  1. job posting detail surfaces 用に company business category group の empty 判定 helper を追加する。
  2. public detail の company select に業種コードを追加し、group 表示か `未登録` fallback を出す。
  3. self detail は page 側で company 業種コードを補完し、detail component で group 表示か `未登録` fallback を出す。
  4. admin detail API / helper に業種コードを追加し、page 側で group 表示か `未登録` fallback を出す。
  5. detail test を更新し、empty company で `未登録`、category あり company で chip のみ表示されることを固定する。
- **リスクとロールバック**:
  company profile 側まで誤って `未登録` を出すと scope 超過になる。job posting surfaces に限定する。
  ロールバックは表示分岐を戻すだけ。
- **テスト計画**:
  public/detail/admin で empty category 時に `未登録` が出ること。
  category あり時に `未登録` が出ないこと。
- **未決事項**:
  一覧カードへ対応業種を新規表示する要件は今回は含めない。detail surfaces の fallback のみで固定。
