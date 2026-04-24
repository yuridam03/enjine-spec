### 会社情報保存後に表示反映されず完了状態も分かりにくい不具合修正
- **背景/目的**:
  会社情報を編集して保存しても、保存後に edit 画面へ残るため完了感がなく、`/company` 側では approved row しか見えず反映されたのか分からない。保存成功後の導線と、自社 view での revision snapshot 表示を揃えて「保存できた」「今は再審査中」が分かるようにする。
- **非ゴール**:
  公開会社ページの表示変更、company revision schema の再設計、会社情報審査ロジックそのものの変更はやらない。
- **関連する過去plan**:
  [2026-04-06_company-profile-revision-review-flow.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-06_company-profile-revision-review-flow.md)
  会社情報修正時の再審査フロー本体。
- **前提条件・制約**:
  会社編集の source of truth は `getCompanyEditableProfileState` であり、自社 edit page では pending/rejected snapshot を既に読める。今回は `/company` 側にも同じ snapshot を見せる。
  公開ページは approved row のままとし、未承認 snapshot を他社へ見せない。
  保存後着地先は `/company?notice=profile_saved` に固定する。
- **設計方針**:
  `CompanyEditForm` は save success 後に `router.replace('/company?notice=profile_saved')` を行う。
  `/company` page は approved row 取得後に `getCompanyEditableProfileState` を呼び、同一 company admin には editable snapshot を overlay した `CompanyResponse` を渡す。
  `CompanyProfile` は `notice=profile_saved` の success banner と、revision status に応じた `再審査中 / 差し戻し対応中` バナーを表示する。
- **影響範囲**:
  [src/components/company/CompanyEditForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/company/CompanyEditForm.tsx)
  [src/app/company/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/company/page.tsx)
  [src/components/company/CompanyProfile.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/company/CompanyProfile.tsx)
  company page / edit page / company profile tests。
- **実装ステップ**:
  1. `CompanyEditForm` の save success 後 redirect を `/company?notice=profile_saved` に変更する。
  2. `/company` page で editable snapshot を取得し、自社 admin view だけ overlay した `CompanyResponse` を `CompanyProfile` へ渡す。
  3. `CompanyProfile` に success banner と revision status banner を追加する。
  4. 既存の public company page が approved row のままであることを regression する。
  5. 保存後 redirect / notice / snapshot overlay が揃って出ることを test で固定する。
- **リスクとロールバック**:
  自社 view と public view の境界を誤ると未承認情報が漏れる。`/company` のみ overlay、公ページは現状維持で固定する。
  ロールバックは redirect と `/company` overlay を元に戻せばよい。
- **テスト計画**:
  保存後 `/company?notice=profile_saved` へ redirect すること。
  `/company` が pending/rejected snapshot を反映して表示すること。
  public company page が approved row のままであること。
  success banner / revision banner が正しく出ること。
- **未決事項**:
  なし。自社 `/company` のみ snapshot overlay で固定する。
