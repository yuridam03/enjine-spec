### 43-2. テスト環境補完: SMS認証を env でスタブ化
- **背景/目的**:
  - `enjine-test` では登録導線の確認が主目的で、SMS 事業者や sandbox 状態に引きずられると確認が止まる。
  - 上長判断として、VPS テスト環境では電話番号認証を env でスルーできる状態にし、配送基盤の都合と切り離したい。
- **非ゴール**:
  - 本番環境で SMS 認証を無効化すること
  - SMS 配送基盤の正式決定
  - UI 上にテスト専用メッセージを常設すること
- **関連する過去plan**:
  - [2026-03-17_task43-deploy-test-environment.md](./2026-03-17_task43-deploy-test-environment.md)
  - [2026-03-25_task43-1_sms-delivery-switch-to-aws-sns.md](./2026-03-25_task43-1_sms-delivery-switch-to-aws-sns.md)
- **設計方針**:
  - `SMS_VERIFICATION_BYPASS=true` のときだけ、SMS 送信 API は配送をスキップして成功を返す。
  - 同モードでは SMS 検証 API は 6 桁フォーマットだけ確認し、最新の未使用コードが存在すれば一致判定をスキップして通す。
  - bypass はあくまでテスト環境専用で、env が無い通常環境の挙動は変えない。
  - health check は bypass 有効時も `sms` を正常扱いにする。
- **影響範囲**:
  - `src/lib/auth/*`
  - `src/app/api/auth/sms/send/route.ts`
  - `src/app/api/auth/sms/verify/route.ts`
  - `src/app/api/health/route.ts`
  - `.env.example`
  - `.env.production.example`
  - `src/__tests__/integration/auth/*.test.ts`
- **実装ステップ**:
  1. SMS bypass 判定ヘルパーを追加する。
  2. send API に bypass 分岐を入れ、外部送信をスキップする。
  3. verify API に bypass 分岐を入れ、フォーマット確認だけで検証を通す。
  4. health check と env テンプレートに bypass 設定を追加する。
  5. integration test を追加して通常系と bypass 系の両方を確認する。
- **リスクとロールバック**:
  - リスク: 本番 env に bypass が入ると認証が形骸化する。
    - 対策: フラグ名を明示的にし、テスト環境だけに設定する。
  - ロールバック: `SMS_VERIFICATION_BYPASS` を unset し、build / restart する。
- **テスト計画**:
  - send API が bypass 時に `sendSmsWithRetry` を呼ばないこと
  - verify API が bypass 時に任意の 6 桁コードで通ること
  - bypass 無効時の既存テストが壊れないこと
