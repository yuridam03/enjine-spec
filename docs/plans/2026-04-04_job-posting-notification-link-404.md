### 求人承認通知のリンク先404エラー修正
- **背景/目的**: `src/lib/notifications/helpers.ts` の `getNotificationLink` は `job_posting_approved` / `job_posting_rejected` を `/company/job-postings/...` へ解決しているが、実際に存在するのは自社求人向けの `src/app/job-postings/page.tsx` と `src/app/job-postings/[id]/page.tsx` だけで、通知タップ時に常時 404 になる。通知から自社求人詳細または自社求人一覧へ遷移できる状態に戻す。
- **非ゴール**: 通知文面・通知生成タイミング・管理者向け審査 API・通知 UI コンポーネント自体の仕様変更は行わない。`job_posting_approved` / `job_posting_rejected` 以外のリンク規則も変更しない。invalid ID・他社 ID・削除済み求人など、本来の権限制御や `notFound()` による 404 は今回の対象外とする。
- **関連する過去plan**: `docs/plans/2026-03-13_task22-in-app-notification.md` の通知リンク設計と、`docs/plans/2026-03-14_task33-job-review-admin-1_backend.md` の求人承認/差し戻し通知生成を前提にする。
- **前提条件・制約**: 通知リンク生成の実使用箇所は `src/components/notifications/NotificationItem.tsx` の `router.push(getNotificationLink(...))`。求人通知の `referenceId` には審査 API から `jobPosting.id` が渡される。通知リンクは DB に保存された URL ではなく `type + referenceId` から画面側で都度導出されるため、DB schema・通知 payload・API・backfill の変更は不要。`/company/job-postings` 配下の画面は存在しないため、ID あり/なしの両方で既存ルートへ寄せる必要がある。
- **設計方針**: `getNotificationLink` の求人通知分岐だけを `/job-postings/${referenceId}` と `/job-postings` に修正する。回帰防止として、既存の通知 helper テスト群で `job_posting_approved` / `job_posting_rejected` の期待値を route 実態に合わせて更新し、他通知タイプの期待値は維持する。実装時は `NotificationItem` が引き続き helper を経由して `router.push()` していることをコードレビューで確認し、不要な component test 追加までは広げない。
- **影響範囲**: `src/lib/notifications/helpers.ts` のリンク解決ロジック、`src/lib/notifications/helpers.test.ts` の単体テスト、`src/__tests__/unit/notifications/helpers.test.ts` の総当たり期待値、および間接的に `src/components/notifications/NotificationItem.tsx` からの遷移結果に影響する。
- **実装ステップ**:
  1. `src/lib/notifications/helpers.ts` で `job_posting_approved` / `job_posting_rejected` の戻り値を、`referenceId` ありなら `/job-postings/${referenceId}`、なしなら `/job-postings` へ変更する。
  2. `src/lib/notifications/helpers.test.ts` に求人通知ケースを追加し、`job_posting_approved` / `job_posting_rejected` の詳細遷移と一覧フォールバックの両方を固定する。
  3. `src/__tests__/unit/notifications/helpers.test.ts` の求人通知ケースを実ルートに合わせて更新し、通知 helper の包括テストと整合させる。
  4. `npm run test -- src/lib/notifications/helpers.test.ts src/__tests__/unit/notifications/helpers.test.ts` を実行し、求人通知のリンク解決が `/job-postings` 系へ揃うことを確認したうえで、`src/components/notifications/NotificationItem.tsx` が引き続き `getNotificationLink` 経由で遷移していることをコードレビューで確認する。
- **リスクとロールバック**: ルート文字列の変更自体は局所的だが、片方のテストだけを更新すると重複テスト間で期待値が食い違う。問題が出た場合は `getNotificationLink` の求人通知分岐と関連テスト 2 ファイルを変更前へ戻せばロールバックできる。
- **テスト計画**: `npm run test -- src/lib/notifications/helpers.test.ts src/__tests__/unit/notifications/helpers.test.ts` を実行し、`job_posting_approved` / `job_posting_rejected` の ID あり/なしケースが `/job-postings` 系へ解決されることを確認する。合わせて `src/components/notifications/NotificationItem.tsx` の click ハンドラが `getNotificationLink` を経由していることをコードレビューで確認する。
- **未決事項**: なし。`src/app/job-postings/page.tsx` と `src/app/job-postings/[id]/page.tsx` の存在から、求人通知の正規ルートは `/job-postings` 系で確定できる。
