### 55-4-2. 登録完了API統合・回帰テスト
- **背景/目的**:
  signup attribution helper を実際の登録完了地点へ差し込み、新規企業作成・招待参加の両ルートで同じ紐づけ契約を成立させる。既存登録フローを壊さず、Cookie 後始末と回帰テストまで閉じる。
- **非ゴール**:
  OAuth callback route の仕様変更、SMS verify route での attribution link、login 時の `link_type='login'` 保存は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-19_task55-4_attribution-user-linking.md`
  `docs/plans/2026-03-19_task55-4-1_signup-attribution-link-service.md`
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`
- **前提条件・制約**:
  provider 非依存性を守るため、callback route ではなく `/api/companies` と `/api/companies/join` の成功パスだけで helper を呼ぶ。
  既存 route は JWT cookie 再発行をしているため、attribution cookie 削除を追加しても session cookie 設定を壊さないこと。
  referral 記録や join RPC の既存エラー処理を優先し、attribution link の想定外 error でも登録完了自体は落とさない。company 作成/参加は既に完了済みのため、`console.error` を残して成功レスポンスを返し、Cookie は削除せず調査可能性を残す。
- **設計方針**:
  `/api/companies` は company 作成と referral 記録成功後、DB の user-company 関係が確定した後に helper を実行する。company 作成失敗時は絶対に link しない。helper が `error` を返した場合はログだけ残してレスポンスは成功させる。
  `/api/companies/join` も RPC 成功後のみ helper を実行する。join 失敗時・stale JWT 時の 409 では Cookie を消さない。helper `error` 時も同様にログだけ残して成功レスポンスを返す。
  route test は既存 integration test を拡張し、helper の呼び出しと cookie delete を観測する。callback test は必要最小限で「signup link を callback に混ぜていない」ことだけを守る。
- **影響範囲**:
  `src/app/api/companies/route.ts`
  `src/app/api/companies/join/route.ts`
  `src/__tests__/integration/companies/crud.test.ts`
  `src/__tests__/integration/companies/join.test.ts`
  必要なら `src/__tests__/integration/auth/{line,google,apple}-callback*.test.ts`
- **実装ステップ**:
  1. `/api/companies` に helper を組み込み、company 作成成功後のみ signup attribution link を試行し、`linked` / `noop` 時は `attribution_id` Cookie を削除、`error` 時はログのみで Cookie を残す。コミットポイント: 新規企業作成フロー統合。
  2. `/api/companies/join` に同じ helper を組み込み、join 成功後のみ同じ契約で動かす。`error` 時はログのみで成功レスポンスを返す。コミットポイント: 招待参加フロー統合。
  3. `src/__tests__/integration/companies/crud.test.ts` を拡張し、helper success/no-op と cookie delete、helper `error` 時の log-only 継続、helper 未実行条件（unauthorized / phone未認証 / company作成失敗）を固定する。コミットポイント: create route 回帰テスト固定。
  4. `src/__tests__/integration/companies/join.test.ts` を拡張し、helper success/no-op、helper `error` 時の log-only 継続、join failure 時に cookie を消さないことを固定する。コミットポイント: join route 回帰テスト固定。
  5. callback 影響が読みにくい場合のみ既存 auth integration test に「callback は `/auth/register` 遷移までで link helper を呼ばない」確認を足す。コミットポイント: provider-independent 境界の回帰防止。
  6. `npm run test -- companies` と必要最小限の auth integration test、`npm run type-check` を実施する。コミットポイント: route 統合検証完了。
- **リスクとロールバック**:
  helper を create/join の成功パスに入れると、想定外 error の扱い次第で登録完了率を下げうる。Plan では `error log + success response + cookie keep` に固定し、test でもこの境界を守る。
  cookie delete を常に実行すると join/create 失敗時の再試行導線が死ぬ。成功パス限定で消すことを test で固定する。
- **テスト計画**:
  `crud.test.ts` で company 作成成功時の cookie delete と link helper 呼び出し payload、helper `error` 時の log-only 継続を確認する。
  `join.test.ts` で join 成功時のみ cookie delete、helper `error` 時は cookie keep、409/404/400 では delete しないことを確認する。
  auth callback 回帰 test を足す場合は provider ごとに 1 ケースずつに絞り、責務境界だけを見る。
- **未決事項**:
  helper 想定外 error の監視先が `console.error` だけで十分かは未決。運用で不足するなら後続タスクで Sentry 等の集約先を検討する。
