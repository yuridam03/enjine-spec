### 43-1. テスト環境補完: SMS送信基盤を Twilio から AWS SNS へ切替
- **背景/目的**:
  - `enjine-test` では一般ユーザーの Google ログイン後、SMS 認証画面までは到達しているが、Twilio 未設定のため登録フローがそこで停止する。
  - 一方で `ongacha-naoki` が利用している AWS アカウント `221082183439` は SMS sandbox 外で、短期のテスト用途として流用可能な見込みがある。
  - 既存の `enjine_app` は Twilio 固定実装なので、テスト環境の登録導線を通すため AWS SNS ベースへ差し替える。
- **非ゴール**:
  - 本番用の SMS 基盤選定を確定すること
  - `751426053512` 側 AWS アカウントの sandbox 解除
  - SMS 文面や送信元ブランドの本番最適化
- **関連する過去plan**:
  - [2026-03-17_task43-deploy-test-environment.md](./2026-03-17_task43-deploy-test-environment.md)
- **前提条件・制約**:
  - テスト環境は VPS 上で動いており、IAM ロールは使えないため `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` の明示設定が必要。
  - 流用元 AWS アカウントは `ongacha-naoki` 用であり、長期運用の正解とは限らない。暫定利用であることを残す。
  - 電話番号検証や DB 保存ロジックは既存のまま維持し、配送事業者部分のみを差し替える。
- **設計方針**:
  - `src/lib/auth/sms.ts` を新設し、`@aws-sdk/client-sns` による `PublishCommand` を使う。
  - 送信時は `AWS.SNS.SMS.SMSType=Transactional` を付与し、`AWS_SNS_SENDER_ID` は設定時のみ付与する。
  - 既存の `sendSmsWithRetry` シグネチャは維持し、呼び出し元 API ルートの変更を最小化する。
  - health check の presence 判定は `TWILIO_*` から `AWS_REGION / AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY` へ置換する。
- **影響範囲**:
  - `src/lib/auth/*`
  - `src/app/api/auth/sms/send/route.ts`
  - `src/app/api/auth/phone/change/route.ts`
  - `src/app/api/health/route.ts`
  - `.env.example`
  - `.env.production.example`
  - `package.json` / `package-lock.json`
  - `src/__tests__/unit/auth/*.test.ts`
  - `src/__tests__/integration/auth/*.test.ts`
- **実装ステップ**:
  1. `@aws-sdk/client-sns` を追加し、Twilio 依存を除去する。
  2. `src/lib/auth/sms.ts` を実装し、AWS SNS publish + retry を提供する。
  3. SMS 送信 API / 電話番号変更 API の import を新 provider へ切り替える。
  4. health check と env テンプレートを AWS SNS 前提へ更新する。
  5. unit / integration test のモック先と期待値を更新する。
  6. テスト環境 `.env.production` に AWS SNS 資格情報を入れ、再 build / 再起動する。
- **リスクとロールバック**:
  - リスク: 流用元アカウントの送信元表示が `enjine_app` のブランドと一致しない。
    - 対策: `AWS_SNS_SENDER_ID` を任意 env として分離し、後で差し替え可能にする。
  - リスク: 流用元 AWS 資格情報が将来失効する。
    - 対策: provider 依存を `src/lib/auth/sms.ts` に閉じ込め、Twilio/別基盤へ戻しやすくする。
  - ロールバック: `src/lib/auth/twilio.ts` ベースへ戻し、`package.json` の依存を巻き戻す。
- **テスト計画**:
  - `sendSmsWithRetry` の成功 / retry / 非 retry を unit test で確認
  - `sms/send` / `phone/change` が既存どおり SMS 送信関数を呼ぶことを integration test で確認
  - `E2E_TEST=true` で SMS 送信をスキップし、平文コード保存を維持することを確認
- **未決事項**:
  - 本番で AWS SNS を正式採用するかは別途判断
  - `AWS_SNS_SENDER_ID` を `enjine_app` 用に別途取得するかは保留
