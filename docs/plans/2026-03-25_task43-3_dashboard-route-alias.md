### 43-3. テスト環境補完: `/dashboard` ルートを復元
- **背景/目的**:
  - `enjine-test` では OAuth ログインと SMS 認証を通過すると、企業設定完了後の遷移先として `/dashboard` が参照される。
  - しかし現行コードには `/dashboard` の実体ページが存在せず、ログイン後や登録完了後に `This page could not be found.` が発生する。
  - UI 設計上の企業ダッシュボード本体は `/company` にあるため、既存の redirect 契約を壊さず `/dashboard` を alias として復元する。
- **非ゴール**:
  - 企業ダッシュボード UI 自体を作り直すこと
  - `/dashboard` を新しい本流画面として拡張すること
  - `company` / `projects` まわりの権限設計を変更すること
- **関連する過去plan**:
  - [2026-03-17_task43-deploy-test-environment.md](./2026-03-17_task43-deploy-test-environment.md)
  - [2026-03-16_task45-5_company-dashboard-ui.md](./2026-03-16_task45-5_company-dashboard-ui.md)
- **前提条件・制約**:
  - `middleware.ts` や social login callback など複数箇所が `/dashboard` を既定遷移先として参照しているため、参照先を全面置換するより alias 復元の方が安全。
  - 企業未所属ユーザーは従来どおり `/auth/register` に戻し、完全登録済みユーザーだけ `/company` へ流す。
  - テスト環境は既に稼働中のため、修正後は VPS へ即反映してブラウザ確認できる状態にする。
- **設計方針**:
  - `src/app/dashboard/page.tsx` を追加し、`getCurrentUser()` の状態に応じて
    - 未ログイン: `/auth/login`
    - 電話未認証または企業未所属: `/auth/register`
    - 完全登録済み: `/company`
    へ redirect する薄い alias ページにする。
  - 既存の `/dashboard` 参照は温存し、画面到達点だけを補完する。
  - route 実装に対する unit test を追加して、意図しない redirect 変更を防ぐ。
- **影響範囲**:
  - `src/app/dashboard/page.tsx`（新規）
  - `src/__tests__/unit/auth/` または `src/app/dashboard/` 配下の route test（新規）
  - VPS 上の build artifact
- **実装ステップ**:
  1. `/dashboard` 参照箇所と `company` ページの責務を確認し、alias 挙動を固定する。
  2. `src/app/dashboard/page.tsx` を追加し、状態別 redirect を実装する。
  3. unit test を追加し、未ログイン / 未完了登録 / 完全登録済みの 3 ケースを検証する。
  4. `type-check` と対象 test を通す。
  5. VPS に反映して `https://enjine-test.yumeno-marketing.jp/dashboard` の 404 解消を確認する。
- **リスクとロールバック**:
  - リスク: `/company` 側で `company_id` が無い場合に再び `/dashboard` へ戻すため、条件を誤ると redirect loop になる。
    - 対策: `/dashboard` 側では `company_id` 不在時に必ず `/auth/register` へ戻す。
  - リスク: middleware と page の判断差異で意図しない遷移になる。
    - 対策: test で `phone_verified` / `company_id` の組み合わせを固定する。
  - ロールバック: 追加した `/dashboard` route を削除し、参照先置換方針へ切り替える。
- **テスト計画**:
  - `dashboard/page` の redirect unit test
  - `npm run type-check`
  - VPS 反映後に `/dashboard` 直アクセスで `404` が消えることを確認
- **未決事項**:
  - 将来的に `/dashboard` を canonical path に戻すか、`/company` を正として残すかは別途判断
