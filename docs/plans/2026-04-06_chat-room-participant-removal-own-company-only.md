### チャットルーム参加者除外を自社メンバーに限定
- **背景/目的**:
  チャットルーム参加者の除外権限が現在は `role === 'admin'` で広く許可されており、企業内管理者が他社メンバーまで除外できる。取引先依頼に基づき、企業ユーザー側の除外権限を「自社メンバーのみ」に統一し、UI と API の判定差分も解消する。
- **非ゴール**:
  参加者追加 API の権限制御変更、運営管理画面側の除外フロー変更、チャット参加者モデルや RPC の仕様変更、企業の最後のメンバー除外ガードの緩和は今回の対象外とする。
- **関連する過去plan**:
  `docs/plans/2026-03-13_task21-messaging.md` の参加者管理仕様では DELETE が「admin ロール、または対象ユーザーと同企業」で整理されているため、今回の Plan ではこの前提を企業ユーザー画面向けに上書きする。
- **前提条件・制約**:
  システム運営の他社除外権限は admin 画面側の別系統で担保されており、`src/app/api/chat-rooms/[id]/participants/[userId]/route.ts` では他社除外を一律禁止する。`Cannot remove the last member of a company from the chat room` の既存ガードは維持し、UI 側で見えなくしても API 側で必ず拒否する。`ParticipantList` の `currentUserRole` はこの判定変更後に未使用化する可能性が高い。
- **設計方針**:
  `src/components/messages/ParticipantList.tsx` の `canManage` は「自分自身ではない」かつ `currentUserCompanyId === participant.companyId` の場合のみ true とし、`admin` ロール特例を削除する。`src/app/api/chat-rooms/[id]/participants/[userId]/route.ts` では呼び出し者がチャット参加者であることを確認したうえで、対象ユーザーの `company_id` と `user.company_id` が一致しない限り 403 を返す。最後の自社メンバー除外ガードは権限チェック通過後のまま維持する。実装時に `ParticipantList` から `currentUserRole` が不要になれば、呼び出し元 `src/app/messages/[chatRoomId]/page.tsx` の state / props も合わせて整理する。
- **影響範囲**:
  `src/components/messages/ParticipantList.tsx`、`src/app/messages/[chatRoomId]/page.tsx`（未使用 props 整理を行う場合）、`src/app/api/chat-rooms/[id]/participants/[userId]/route.ts`、`src/__tests__/integration/chat-rooms/messages.test.ts`、および `ParticipantList` の表示権限を検証する新規 unit test ファイルが主対象になる。
- **実装ステップ**:
  1. `src/__tests__/integration/chat-rooms/messages.test.ts` に DELETE ルートの回帰テストを追加し、同一会社メンバーの除外成功、他社メンバー除外の 403、最後の自社メンバー除外の 400 を先に固定する。
  2. `src/app/api/chat-rooms/[id]/participants/[userId]/route.ts` の DELETE 権限チェックから `user.role === 'admin'` のバイパスを除去し、`user.company_id === targetUser.company_id` のみで許可する。
  3. `ParticipantList` 向けの unit test を追加し、自分自身は除外不可、同一会社の他メンバーだけ除外ボタン表示、他社メンバーには current user が admin でも除外ボタン非表示、を固定する。
  4. `src/components/messages/ParticipantList.tsx` の `canManage` を同一会社限定へ変更し、未使用になった `currentUserRole` の props / state があれば `src/app/messages/[chatRoomId]/page.tsx` と合わせて削除する。
  5. 追加した対象テストを実行し、UI/API の判定が同一条件に揃っていることを確認する。
- **リスクとロールバック**:
  既存運用で企業内 admin による他社除外を前提にしていた場合、今回の変更で UI ボタン非表示と API 403 が発生する。その場合は対象ファイルをセットで巻き戻せば元に戻るが、運営画面側の別導線が本当に独立していることを実装前に軽く再確認する。`currentUserRole` 削除を伴う場合はメッセージ画面の取得処理に副作用がないかをテストで吸収する。
- **テスト計画**:
  `src/__tests__/integration/chat-rooms/messages.test.ts` で DELETE ルートの認可と最後の自社メンバー保護を検証し、`ParticipantList` の新規 unit test で除外ボタン表示条件を検証する。必要に応じて `/messages/[chatRoomId]` の手動確認で、同一会社参加者には除外が見え、他社参加者には見えないことをブラウザ上でも確認する。
- **未決事項**:
  他社除外時の API エラーメッセージは既存の `Insufficient permissions` を維持する想定だが、明示文言変更が必要かは未確認。`ParticipantList` 以外に `currentUserRole` をメッセージ画面で参照する予定がないなら削除でよいが、将来用途のため残すかは実装時に判断する。参加者追加 API の `admin` 特例は今回スコープ外だが、取引先要件が除外だけで十分かは別タスク化余地がある。
