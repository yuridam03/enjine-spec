### 43-9. 差分検証と照合作業
- **背景/目的**:
  - 本番移行では「投入できた」だけでは不十分で、legacy 側と current 側の件数・代表レコード・公開導線が一致していることを確認する必要がある。
  - `43-6`〜`43-8` で core/archive/media が揃った後、差分検証を formalize する。
  - 件数照合・サンプル照合・画面照合・ロールバック判断材料を揃える。
- **非ゴール**:
  - 差分ゼロを数学的に保証すること
  - 監査資料の完全自動生成
- **関連する過去plan**:
  - [2026-03-25_task43-5_legacy-kind-inventory.md](./2026-03-25_task43-5_legacy-kind-inventory.md)
  - [2026-03-25_task43-6_core-migration-hardening.md](./2026-03-25_task43-6_core-migration-hardening.md)
  - [2026-03-25_task43-7_legacy-archive-tables.md](./2026-03-25_task43-7_legacy-archive-tables.md)
  - [2026-03-25_task43-8_media-url-migration.md](./2026-03-25_task43-8_media-url-migration.md)
- **前提条件・制約**:
  - legacy 側は raw export であり、current 側と同じ entity 境界ではない。
  - 一部は placeholder import や archive 保全になるため、「1対1完全一致」ではなく「方針に沿った一致」を確認する。
- **設計方針**:
  - 差分検証を `件数`, `代表サンプル`, `公開画面`, `archive 保全` の4軸で行う。
  - 自動照合できる部分は script 化し、人手判断が必要な部分だけ checklist 化する。
  - 本番 cutover の go/no-go 判定に使えるレポートを作る。
- **影響範囲**:
  - `scripts/legacy/` の compare / reconcile script
  - `docs/reference/` の reconciliation report
  - 本番移行 checklist
- **実装ステップ**:
  1. kind 別 source 件数と current/archive 件数の比較 script を作る。
  2. representative sample を抽出し、legacy -> current の key 対応を確認する。
  3. `companies`, `projects`, `job_postings` など主要画面で実表示を spot check する。
  4. media/URL の missing 件数を含めた report をまとめる。
  5. 未一致項目を `許容差分 / 要修正 / archive 退避済` に分類する。
- **リスクとロールバック**:
  - リスク: 数だけ合っても意味的なズレを見落とす。
    - 対策: representative sample review を必須にする。
  - リスク: 差分 report が散逸して再現不能になる。
    - 対策: repo 内に report 形式を固定する。
  - ロールバック: report をもとに current import のみ差し戻せるよう、archive と切り離して運用する。
- **テスト計画**:
  - 件数比較が再現可能であること
  - representative sample review で重大不整合が無いこと
  - 公開画面で imported core data が閲覧できること
  - media missing/mismatch が一覧化されていること
- **未決事項**:
  - 本番 cutover の合格基準をどこに置くか
  - `users` の auth provider 差分を別 task に分離するか

