### 63. UIUX修正: バイナリ/ハッシュ値表示・画像読み込み不可・JSON-LD生表示
- **背景/目的**:
  - test env では importer 側の是正で long hex 汚染の既知パターンを除去したが、UI は不正値や壊れた payload が来ても壊れないようにしておく必要がある。
  - P0 の表示不具合はデータ起因と UI 実装起因が混在しているため、`67` の全量再投入後にも残る「表示ガード不足」をここで潰す。
- **非ゴール**:
  - importer / data migration 自体の全量再実行
  - P1 以降のレイアウト改善全般
- **関連する過去plan**:
  - [2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md](./2026-03-27_task67_firestore-supabase-bulk-importer-cutover-rehearsal.md)
  - [2026-03-26_task62_legacy-core-migration-self-heal-runner.md](./2026-03-26_task62_legacy-core-migration-self-heal-runner.md)
- **前提条件・制約**:
  - `67` でデータ側 root cause を先に収束させる前提だが、UI は residual bad data に対して defensive であるべき。
  - JSON-LD の生表示は UI 実装不具合として扱い、データ品質とは切り分ける。
- **設計方針**:
  - テキスト表示前に suspicious payload を検知し、表示用 fallback へ落とす。
  - 画像 URL は broken / unsupported 時の fallback UI を用意する。
  - JSON-LD は DOM へ text node として出さず、`application/ld+json` script に閉じ込める。
  - guard 実装後に広域 sweep を再実行し、表示漏れと data 漏れを切り分ける。
- **影響範囲**:
  - 案件一覧 / 詳細
  - 求人詳細
  - 企業詳細 / ロゴ表示
  - SEO / metadata / structured data 出力
- **実装ステップ**:
  1. P0 対象ページの render path を洗い出し、data sanitizer / fallback policy を決める。
  2. suspicious text guard を共通 util 化する。
  3. broken image fallback を company / job detail へ入れる。
  4. JSON-LD 出力を見直し、生表示しないことを担保する。
  5. representative route の visual/regression check を行う。
  6. guard 反映後に広域 sweep を再実行し、引っかかった値を `UI guard 漏れ` と `data residual` に分類する。
- **リスクとロールバック**:
  - リスク: 本来表示すべき値まで過剰に伏せる。
    - 対策: guard は known suspicious pattern に絞る。
  - ロールバック: fallback 導入前の component 差分単位で戻せるように分割コミットする。
- **テスト計画**:
  - bad payload fixture で UI が崩れず fallback 表示されること
  - JSON-LD が画面テキストに現れないこと
  - representative page が PC/mobile で表示可能であること
  - guard 反映後の広域 sweep で、表示崩れにつながる suspicious text が public route 上に露出しないこと
  - sweep で残件が出た場合、`63` の修正対象か importer/data 側の残件かを切り分けた一覧を残すこと
- **未決事項**:
  - suspicious text guard を server component 側でやるか、shared util に寄せるか
