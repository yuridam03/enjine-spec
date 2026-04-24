### 会社情報の「写真」項目名を「施工実績」に変更
- **背景/目的**:
  - 企業プロフィール系 UI では会社写真セクションの見出しが `写真` になっているが、業務上は施工事例として扱いたいという要望がある。
  - 自社の `/company` 表示、企業編集画面の写真管理、公開企業ページで同じ概念に別ラベルが混在しないようにそろえる。
- **非ゴール**:
  - 画像保存先、API パス、DB カラム、型名 (`photoUrls` など) のリネーム
  - 求人写真や案件写真など、会社情報以外の `写真` 文言変更
  - 企業一覧フィルタの `写真あり / 写真なし` の検索ファセット見直し
- **関連する過去plan**:
  - `docs/plans/2026-03-14_company-public-page.md` - 公開企業ページの情報設計
  - `docs/plans/2026-03-31_task8-14_company-structured-fields-display-and-disclosure-ui.md` - `/company` の企業情報表示整備
- **前提条件・制約**:
  - 今回の変更対象は「会社情報の項目名・見出し系コピー」であり、画像という実体を指す補助文言まで一律置換しない。
  - `src/app/company/edit/page.tsx` は `PhotoGallery` 呼び出し元なので、親ページ側に重複ラベルがないかを確認した上で、主変更は子コンポーネント側に閉じ込める。
  - 公開企業ページの `PublicCompanyPhotoGallery` も同じ company photo source (`photoUrls`) を使うため、会社情報の見出しとして扱うなら同一 run でそろえる。
- **設計方針**:
  - copy spec を先に固定する。今回の exact copy は `写真 -> 施工実績`、`写真はまだ登録されていません -> 施工実績はまだ登録されていません`、`写真を追加 -> 施工実績を追加`、`この写真を削除しますか？ -> この施工実績画像を削除しますか？`、`写真を削除 -> 施工実績画像を削除`、`写真ファイルを選択 -> 施工実績画像ファイルを選択`、self/edit alt `施工実績画像 ${index + 1}`、public helper `${companyName} の施工実績`、public alt `${companyName} の施工実績画像 ${index + 1}` とする。
  - `CompanyProfile` と `PublicCompanyPhotoGallery` の画像 alt は `施工実績画像 N` 系へ統一し、視覚 UI と a11y で語彙を分裂させない。
  - `PhotoGallery` の操作導線も `施工実績画像` に寄せ、見出しだけが `施工実績` に変わる中途半端な状態を避ける。
  - Step 6 の `grep` を deterministic にするため、scoped files 内のコードコメントと test expectation も `写真` を残さない前提で更新する。
- **影響範囲**:
  - `src/components/company/CompanyProfile.tsx`
  - `src/components/company/PhotoGallery.tsx`
  - `src/app/company/edit/page.tsx`
  - `src/components/public/PublicCompanyPhotoGallery.tsx`
  - `src/__tests__/unit/components/company/CompanyProfile.test.tsx`
  - `src/__tests__/unit/components/company/PhotoGallery.test.tsx`
  - `src/components/public/PublicCompanyPhotoGallery.test.tsx`
  - `src/__tests__/unit/public/company-page-render.test.tsx`
- **実装ステップ**:
  1. exact copy spec を実装の source of truth とし、各対象ファイルでどの文字列をどの最終文言へ変えるかを 1:1 で対応付ける。
  2. `CompanyProfile.tsx` のセクション見出し・画像 alt・関連コメントを copy spec に合わせて変更し、self profile 上の company photo 表示を `施工実績` / `施工実績画像` 系にそろえる。
  3. `PhotoGallery.tsx` を中心に、企業編集画面で見える見出し・空状態・追加 CTA・削除確認・`aria-label`・file input label・複数枚画像 alt・関連コメントを copy spec に合わせて更新し、`company/edit/page.tsx` に company photo 用の親見出し・補助文言を追加しないことも確認する。
  4. `PublicCompanyPhotoGallery.tsx` の公開企業ページ見出し・補助文言・画像 alt を同じ語彙にそろえ、company profile 系の外向け表示でも `写真` 文言を残さない。
  5. 既存 unit/render test の期待文言を更新する。`CompanyProfile.test.tsx` には `photoUrls` ありケースを新設して renamed heading / alt を検証し、`photoUrls: []` ケースでは `施工実績` 見出しが表示されないことも確認する。`PhotoGallery.test.tsx` では heading・empty state・add CTA・file input label・delete `aria-label`・`global.confirm` の文言・複数枚 alt の連番を assert する。`PublicCompanyPhotoGallery.test.tsx` と `company-page-render.test.tsx` も見出し / 補助文言 / alt の期待値を同一語彙へ更新し、空白 `photoUrls` を除外した後でも alt 番号が `1, 2` で維持されることを確認する。
  6. `npm run test -- src/__tests__/unit/components/company/CompanyProfile.test.tsx src/__tests__/unit/components/company/PhotoGallery.test.tsx src/components/public/PublicCompanyPhotoGallery.test.tsx src/__tests__/unit/public/company-page-render.test.tsx` を実行した後、`if grep -n "写真" src/app/company/edit/page.tsx src/components/company/CompanyProfile.tsx src/components/company/PhotoGallery.tsx src/components/public/PublicCompanyPhotoGallery.tsx src/__tests__/unit/components/company/CompanyProfile.test.tsx src/__tests__/unit/components/company/PhotoGallery.test.tsx src/components/public/PublicCompanyPhotoGallery.test.tsx src/__tests__/unit/public/company-page-render.test.tsx; then echo "unexpected 写真 remaining"; exit 1; fi` を実行し、comments / user-facing string literals / test expectations を含めて scoped files の `写真` 残存が 0 件であることを確認する。
- **リスクとロールバック**:
  - リスク: `施工実績` と `写真` が混在し、編集画面と公開画面でコピーがずれる。
    - 対策: self profile / edit / public gallery を同一 scope で一括更新し、テスト期待値も同時にそろえる。
  - リスク: 視覚 UI は `施工実績` でも a11y 文言だけ `写真` が残り、利用体験が分裂する。
    - 対策: alt / `aria-label` / confirm も copy spec に含め、scoped grep の完了条件を 0 件に固定する。
  - リスク: `PhotoGallery` の複数枚 alt や confirm 文言が test で押さえ切れず、rename 漏れが残る。
    - 対策: `PhotoGallery.test.tsx` で複数枚 alt の連番と `global.confirm` 呼び出し文言まで検証対象に含める。
  - ロールバック: `CompanyProfile` / `PhotoGallery` / `PublicCompanyPhotoGallery` と対応 test の UI copy 差分だけを戻す。DB / API / storage rollback は不要。
- **テスト計画**:
  - `src/__tests__/unit/components/company/CompanyProfile.test.tsx`
  - `src/__tests__/unit/components/company/PhotoGallery.test.tsx`
  - `src/components/public/PublicCompanyPhotoGallery.test.tsx`
  - `src/__tests__/unit/public/company-page-render.test.tsx`
  - `npm run test -- src/__tests__/unit/components/company/CompanyProfile.test.tsx src/__tests__/unit/components/company/PhotoGallery.test.tsx src/components/public/PublicCompanyPhotoGallery.test.tsx src/__tests__/unit/public/company-page-render.test.tsx`
  - `if grep -n "写真" src/app/company/edit/page.tsx src/components/company/CompanyProfile.tsx src/components/company/PhotoGallery.tsx src/components/public/PublicCompanyPhotoGallery.tsx src/__tests__/unit/components/company/CompanyProfile.test.tsx src/__tests__/unit/components/company/PhotoGallery.test.tsx src/components/public/PublicCompanyPhotoGallery.test.tsx src/__tests__/unit/public/company-page-render.test.tsx; then echo "unexpected 写真 remaining"; exit 1; fi`
- **未決事項**:
  - 企業一覧検索の `写真` フィルタまで今回合わせるかは要件外として扱う。公開導線全体の全面統一が必要なら別タスクで切り出す。
