### 55-10. CV時保存への再設計・毎遷移書き込み停止
- **背景/目的**:
  - 現行の attribution 実装は `src/app/layout.tsx` に tracker を常駐させ、ページ遷移ごとに `/api/attributions` へ POST して `first_touch` / `latest_touch` を更新する設計だった。
  - しかし本来の業務要件は「流入経路と登録ユーザーの紐付け」であり、全遷移ごとの DB 書き込みは要件に対して過剰だった。実際に test env / VPS では負荷起点となり、tracker は現在停止している。
  - 本 task は attribution 収集を `毎遷移 write` から `CV 時保存` へ再設計し、匿名セッション中はブラウザ内に保持、登録完了や将来の明示的 CV ポイントでのみ DB へ永続化する流れに寄せる。
- **非ゴール**:
  - attribution 管理画面の全面 redesign
  - 完全なイベント履歴テーブルの追加
  - 広告媒体別の専用 ETL や外部 BI 連携
- **関連する過去plan**:
  - [2026-03-18_task55-2_client-attribution-tracking.md](./2026-03-18_task55-2_client-attribution-tracking.md)
  - [2026-03-19_task55-3_attribution-save-api.md](./2026-03-19_task55-3_attribution-save-api.md)
  - [2026-03-19_task55-4_attribution-user-linking.md](./2026-03-19_task55-4_attribution-user-linking.md)
  - [2026-03-19_task55_attribution-tracking.md](./2026-03-19_task55_attribution-tracking.md)
  - [2026-03-27_task24-1_admin-initial-load-performance.md](./2026-03-27_task24-1_admin-initial-load-performance.md)
- **前提条件・制約**:
  - `attribution_id` Cookie 名と `session_key` 契約は維持してよいが、匿名閲覧中に DB へ保存することは必須ではない。
  - 匿名セッションの保持媒体は Cookie 一択とする。signup 完了時の server-side helper が `cookies()` から `session_key` を読む既存契約を維持し、localStorage 併用は採らない。
  - signup 完了地点は引き続き `/api/companies` と `/api/companies/join` を正とする。
  - 管理画面の集計は「匿名ページビュー解析」ではなく「CV に紐づいた流入集計」を正準に寄せる。
  - 未ログイン公開ページでは ISR / cache を阻害しないことを優先し、DB write を仕込まない。
- **設計方針**:
  - 匿名セッション中は UTM / referrer / landing 情報を Cookie にのみ保持し、ページ遷移ごとの DB 書き込みは行わない。
  - DB 永続化は明示的 CV ポイントでのみ行う。第一段は signup 完了に絞り、必要なら将来 task を分けて応募・問い合わせ・資料請求へ拡張する。
  - 登録完了時は「snapshot persist」と「`attribution_user_links` insert」を同一 helper 境界で扱い、`attributions` row の事前存在を前提にしない。
  - 管理画面の attribution dashboard は、当面「CV に結びついた流入」を母集団とする。匿名全訪問の latest touch 可視化は後退させる。
  - `/api/attributions` の匿名 POST は廃止する。CV 時の保存は `/api/companies` と `/api/companies/join` の signup 完了処理内で完結させる。
- **影響範囲**:
  - `src/components/attribution/AttributionTracker.tsx`
  - `src/app/layout.tsx`
  - `src/lib/attribution.ts`, `src/lib/attribution/registration-link.ts`
  - `/api/companies`, `/api/companies/join`
  - attribution dashboard 集計前提と関連 docs / tests
- **実装ステップ**:
  1. `src/components/attribution/AttributionTracker.tsx` を「Cookie 発行と必要最小限の snapshot 保持」のみ行う実装へ縮退するか、責務が不要なら削除する。`src/app/layout.tsx` から匿名 POST 前提の常駐導線を除去する。
  2. `src/app/api/attributions/route.ts` を廃止し、匿名トラッキング入口として使われない状態にする。関連テストと util も整理する。
  3. `src/lib/attribution/registration-link.ts` を拡張し、signup 完了時に `session_key` から snapshot を解決できない場合でも、Cookie 上の attribution context から `attributions` row を新規永続化してから `attribution_user_links` を作成できる contract にする。
  4. `src/app/api/companies/route.ts` と `src/app/api/companies/join/route.ts` で、signup 完了時に persist + link + cookie clear を一括で扱う。
  5. admin attribution 集計 / empty state / docs を「匿名全訪問」前提から「CV 紐付け済み流入」前提へ更新する。
  6. 公開ページで匿名 POST が発生しないこと、signup 後に attribution persist + link が成立すること、response time が改善することを検証する。
- **リスクとロールバック**:
  - リスク: 匿名段階の経路変化を DB に残さないため、登録前の latest touch 分析精度は落ちる。
    - 対策: まず signup 紐付けという本来要件を優先し、必要なら別 task で CV イベント単位の保存を増やす。
  - リスク: 既存 dashboard が匿名 latest touch 前提の数字を期待していると、件数が落ちる。
    - 対策: task55 親 plan と admin empty state に「CV 基準へ変更」の説明を追加する。
  - ロールバック: tracker 常駐を復活させれば旧方式へ戻せるが、負荷と設計負債が再発するため原則非推奨。
- **テスト計画**:
  - 未ログイン公開ページ遷移で `/api/attributions` POST が発生しないこと
  - signup 完了時に attribution snapshot が保存され、`attribution_user_links` が 1 回だけ作られること
  - attribution cookie が成功時に削除されること
  - attribution dashboard が CV 紐付け済みデータで空状態 / 集計表示を正しく出し分けること
  - 公開ページと認証導線の cache / response time が改善すること
- **未決事項**:
  - signup 以外の CV ポイントをどの順で有効化するか
  - signup 以外の CV 保存を共通 helper 経由で増やすか、CV ごとに専用 route integration を持つか
