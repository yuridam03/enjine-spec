### 会社情報の資本金入力を万円単位に変更
- **背景/目的**:
  会社情報の `capital_amount` は現在 `円` 単位で表示・入力しており、取引先要望の「100 と入れたい」に対して UX が悪い。保存形式は維持しつつ、UI の入出力を `万円` 単位へ変更する。
- **非ゴール**:
  DB 保存単位変更、過去データ migration、会計/請求ロジックへの流用、company 以外の monetary field 変更はやらない。
- **関連する過去plan**:
  [2026-04-04_company-extra-fields.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_company-extra-fields.md)
  `capital_amount` 追加時の前提。
- **前提条件・制約**:
  DB `companies.capital_amount` は引き続き **円整数** を保持する。
  フォーム UI は `万円` 表示に変え、入力は `number` だが小数 2 桁まで許容する。`100` は `1,000,000円` として保存する。
  既存データが `10000` で割り切れない場合も表示できるよう、UI は `万円` 値を小数 2 桁まで表示する。
- **設計方針**:
  変換 helper `yenToManYen` / `manYenToYen` を `src/lib/companies/capital.ts` に追加し、フォームと表示を同じ変換で扱う。
  `CompanyEditForm` の `capitalAmount` state は `万円` 表示値に切り替え、submit 時だけ円整数へ変換する。
  own/public/admin 表示は `${value}万円` へ統一し、整数なら小数を落とす。
  placeholder / help copy は `例: 100` に更新する。
- **影響範囲**:
  [src/components/company/CompanyEditForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/company/CompanyEditForm.tsx)
  入力/validation/placeholder の変更。
  [src/components/company/CompanyProfile.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/company/CompanyProfile.tsx)
  own company 表示。
  public/company/admin company detail の capital 表示面。
  [src/lib/companies/capital.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/companies/capital.ts)
  変換 helper 新設。
  company form / profile test。
- **実装ステップ**:
  1. `yenToManYen` / `manYenToYen` helper を追加し、`1000000 <-> 100`、`1500000 <-> 150`、端数は小数 2 桁まで扱えるようにする。
  2. `CompanyEditForm` 初期値を `capital_amount` の円値から万円表示へ変換し、validation は 0 以上・小数 2 桁以内で受ける。
  3. submit payload 生成時に万円入力を円整数へ戻して API へ送る。
  4. own/public/admin の capital 表示を `万円` へ変え、help copy / placeholder を更新する。
  5. form / display test を更新し、legacy 円値が万円表示へ正しく変換されることを固定する。
- **リスクとロールバック**:
  表示と保存の単位がズレると事故る。変換 helper を 1 箇所に寄せ、フォーム・表示の双方で使い回す。
  ロールバックは UI/helper を戻すだけで DB 値は壊れない。
- **テスト計画**:
  `100` 入力が `1,000,000円` として保存されること。
  既存 `capital_amount=10000000` が `1000万円` 表示になること。
  小数 2 桁を超える入力が弾かれること。
- **未決事項**:
  なし。保存は円、UI は万円で固定してよい。
