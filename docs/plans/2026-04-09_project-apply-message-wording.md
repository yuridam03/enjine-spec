### 案件応募導線を「メッセージ送信」表現へ寄せる
- **背景/目的**:
  取引先から、案件詳細の `応募する` という文言は実態に対して硬く、ユーザーの心理的ハードルも高いと指摘された。実際のフローは応募後にチャット/メッセージ起点で進むため、公開導線と通知文言を `メッセージを送る / メッセージが届きました` 系へ統一する。
- **非ゴール**:
  application ドメイン名、API path、DB `applications` テーブル、通知 type `new_application` の rename は行わない。
  承認後フローや LINE 通知 type 自体も変えない。
- **関連する過去plan**:
  [2026-04-08_chat-room-default-representative-only.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-08_chat-room-default-representative-only.md)
  案件応募からチャット開始に近い導線整理。
- **前提条件・制約**:
  内部ロジックは `application` のまま維持し、変更は copy に限定する。
  公開案件詳細・応募モーダル・通知テンプレート・通知 API 生成文言の 4 箇所を揃える。
  既存の `応募済み` 状態表示は、今回 `送信済み` 系へ直すかまで含める。
- **設計方針**:
  公開案件詳細の CTA `この案件に応募する` を `この案件にメッセージを送る` に変更する。
  `ApplyButton` の primary CTA `応募する` を `メッセージを送る` に変更する。
  `ApplyModal` の title と submit ラベルを `この案件にメッセージを送る` / `メッセージを送信する` に変更する。
  `new_application` の通知 title/body は `新しい応募があります` / `応募しました` から `新しいメッセージが届きました` / `メッセージが届きました` 系へ変更する。
  LINE template も同じ方向に揃える。
  ただし notification type 名は `new_application` のまま維持する。
- **影響範囲**:
  [src/components/public/ProjectPageContent.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/public/ProjectPageContent.tsx)
  [src/components/applications/ApplyButton.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/applications/ApplyButton.tsx)
  [src/components/applications/ApplyModal.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/applications/ApplyModal.tsx)
  [src/app/api/applications/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/applications/route.ts)
  [src/lib/notifications/templates.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/notifications/templates.ts)
  [src/lib/notifications/line-templates.ts](/Users/uenoyama/claude_projects/enjine_app/src/lib/notifications/line-templates.ts)
  関連 test:
  [src/__tests__/unit/projects/project-detail-page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/__tests__/unit/projects/project-detail-page.test.tsx)
  `ApplyButton` / `ApplyModal` の unit test 追加 or 既存 test 更新
  notification template unit tests
- **実装ステップ**:
  1. 公開案件詳細 CTA を `この案件にメッセージを送る` に変更する。
  2. `ApplyButton` の primary CTA と未所属文言を `メッセージ送信` 前提で調整する。
  3. `ApplyModal` の title / submit label / error fallback を `メッセージ送信` 前提で揃える。
  4. `/api/applications/route.ts` で作る `new_application` title/body を `新しいメッセージが届きました` / `案件にメッセージが届きました。応募管理から内容を確認してください。` に変更する。
  5. `src/lib/notifications/templates.ts` と `src/lib/notifications/line-templates.ts` の `new_application` 文言を同方向へ揃える。
  6. 既存の `応募済み（審査中）` など状態ラベルはこの task では変更しない。今回の scope は「送信前 CTA と受信通知」に限定する。
- **リスクとロールバック**:
  文言だけ先に変えて状態ラベルまで触ると scope が膨らむ。`応募済み` ステータスは次 task に分ける。
  通知 title/body を変えるため、既存 test の期待値崩れを全件回収する必要がある。
- **テスト計画**:
  - 公開案件詳細の CTA 文言 regression
  - `ApplyButton` / `ApplyModal` の button/title 文言 regression
  - `notifications/templates` / `line-templates` の `new_application` 文言 unit test
  - `/api/applications/route.ts` integration test で保存される `title/body` が新文言になること
- **未決事項**:
  `応募済み（審査中）` など post-submit 状態ラベルは今回触らない。別 task に分離する。
