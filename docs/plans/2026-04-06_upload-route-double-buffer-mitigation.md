### upload 3ルート multipart/formData + arrayBuffer 二重保持対策
- **背景/目的**:
  - `src/app/api/companies/[id]/photos/route.ts`、`src/app/api/job-postings/[id]/photos/route.ts`、`src/app/api/projects/[id]/attachments/route.ts` が `request.formData()` 後に `file.arrayBuffer()` を呼び、multipart 解析後の `File` と別にファイル全量の `ArrayBuffer` を保持している。
  - 2026-04-06 の `enjine-test` stall は真犯人未確定だが、upload 並列時の RSS 増加候補としてこの 3 ルートを先に潰す価値が高い。
  - Node では `Buffer.from(arrayBuffer)` 自体は `ArrayBuffer` を共有するため三重コピーではないが、`file.arrayBuffer()` が 2 本目の全量ペイロードを増やしている点は変わらない。
- **非ゴール**:
  - 今回の Plan で outage の真因を断定しない。stall capture の結果待ちは継続する。
  - `src/app/api/companies/[id]/logo/route.ts`、`src/app/api/chat-rooms/[id]/messages/route.ts`、`src/lib/badges/document-service.ts` など隣接する upload 実装の横展開は別タスクに分ける。
  - multipart を request body から逐次 parse する全面ストリーミング化はこの Plan では扱わない。
- **関連する過去plan**:
  - `docs/plans/2026-04-04_nginx-upload-size-limit.md`
  - `docs/plans/2026-04-04_project-attachment.md`
- **前提条件・制約**:
  - ローカル依存は `@supabase/supabase-js@^2.99.1`。同梱の `@supabase/storage-js` では `upload(path, fileBody, ...)` の `fileBody` が `ArrayBuffer | Buffer | Blob | File | NodeJS.ReadableStream | ReadableStream<Uint8Array> | ...` を受け付ける。
  - `storage-js` の `uploadOrUpdate()` 実装は `File/Blob` を受けると Supabase 向けリクエストを `FormData` 化し、`ReadableStream`/`NodeJS.ReadableStream` は `duplex: 'half'` 付きの raw body として送る。
  - Supabase 公式 docs では standard upload は `multipart/form-data` ベースで、目安として `6MB` 超は resumable upload 推奨。ただし今回の 3 ルートは既存の server-side relay と DB rollback/RPC を維持する前提のため、upload 方式そのものを signed/resumable に変えるのは別タスクとする。
  - 対象 3 バケットの `file_size_limit` はすべて `8388608` byte (`8MB`)。`companies` と `job-postings` は JPEG/PNG、`projects` は JPEG/PNG/PDF。
  - 現状の 3 ルートは `file.type` ベースの MIME 検証のみで、`messages` ルートのような magic byte 検証は未導入。今回の Plan ではメモリ削減を優先し、検証強化は行わない。
  - `content-length` は proxy や chunked transfer で欠落しうるため、header guard は最適化であり、最終判定は従来どおり `file.size` を正とする。
- **設計方針**:
  - 比較結果:

    | 方針 | 追加調査結果 | 受理時ピークメモリ見積もり | 判断 |
    | --- | --- | --- | --- |
    | A: `content-length` ガードのみ | 実装最小。`content-length` があれば `formData()` 前に落とせる | 有効リクエストは現状と同じで概ね `multipart 1本 + arrayBuffer 1本` | 単独採用しない |
    | B: `upload(path, file, ...)` | 現行 `storage-js` の公開 API で公式 README 例あり | 概ね `multipart 1本 + FormData/境界ぶんの小オーバーヘッド`。明示的な 2 本目の全量コピーを削除 | 採用 |
    | C: request.body から multipart を逐次 parse | ingress 側も chunk 単位まで落とせるが外部 parser 導入が必要 | 最小 | 今回は見送る |
    | D: `file.stream()` を `upload()` へ渡す | 現行 `storage-js` の型/実装上は可能 | B より egress 側オーバーヘッドは小さい見込みだが、ingress 側は `formData()` の時点で同じ | 今回は見送る |
  - 推奨は **A+B の組み合わせ**。
  - 具体策:
    - 今回の変更セットでは `CONTENT_LENGTH_SLACK_BYTES = 1_048_576` (`1MiB`) に固定し、3 ルートと対応テストで同一値を使う。
    - 3 ルートとも auth / ownership / 件数上限など既存の事前判定を通した直後、`request.formData()` の直前で `content-length` を読む。
    - `content-length` が有限な正数で、`MAX_FILE_SIZE + 1MiB` を超える場合は 3 ルート共通で `{ error: 'File size must be 8MB or less' }` の JSON body を `413` で返す。
    - `1MiB` は multipart 境界・ヘッダ余白用の transport slack であり、ファイル実サイズの上限は引き続き `8MB` に固定する。`8MB + 1MiB` は既存 `nginx client_max_body_size 10M` の内側に収まる。
    - `content-length` が absent / 非数値 / `0` 以下なら early guard はスキップし、従来どおり `request.formData()` 後の `file.size` 判定へフォールバックする。
    - `file.arrayBuffer()` と `Buffer.from(...)` を削除し、`supabase.storage.from(bucket).upload(path, file, { contentType: file.type })` へ置き換える。
    - direct caller は `src/components/company/PhotoGallery.tsx`、`src/components/job-postings/JobPostingImageUpload.tsx`、`src/components/projects/ProjectAttachmentUpload.tsx` を確認済みで、いずれも `401/403` 以外は共通 JSON error として扱うため `413` 導入だけでは caller 変更不要。もし caller 側 test が `400` 固定で結合していれば同一 change set で修正する。
    - 今回は共通 helper を増やさず、3 ルートのローカル変更に留めて影響ファイル数を `6` 本以内に収める。
  - 採用しない理由:
    - D は現行 version で使えるが、`request.formData()` が先に全量 parse 済みである以上、B に対する増分効果は限定的。
    - C は最も効くが、外部ライブラリ導入、multipart parser 選定、テスト基盤の書き換えまで波及する。
- **影響範囲**:
  - 実装: `src/app/api/companies/[id]/photos/route.ts`、`src/app/api/job-postings/[id]/photos/route.ts`、`src/app/api/projects/[id]/attachments/route.ts`
  - テスト: `src/__tests__/integration/companies/upload.test.ts`、`src/__tests__/integration/job-postings/photos-api.test.ts`、`src/__tests__/integration/projects/attachments-api.test.ts`
  - direct caller UI (`PhotoGallery`、`JobPostingImageUpload`、`ProjectAttachmentUpload`) は挙動確認のみで、今回の change set には含めない想定。
  - 既存の DB schema、Storage bucket 設定、nginx `client_max_body_size 10M` は変更しない。
- **実装ステップ**:
  1. `companies` 写真 upload ルートで、company fetch / 上限チェックの直後かつ `request.formData()` の直前に `content-length` guard を追加し、finite かつ正数のときだけ `MAX_FILE_SIZE + CONTENT_LENGTH_SLACK_BYTES` と比較する。閾値超過時は `{ error: 'File size must be 8MB or less' }` を `413` で返し、caller が `400` 固定分岐していないことを確認したうえで、通常系では `upload()` の第2引数を `File` に切り替える。
  2. `job-postings` 写真 upload ルートへ同じ guard 位置・同一 `413` body・同一 fallback ルール・同一 `CONTENT_LENGTH_SLACK_BYTES` を適用し、既存 RPC rollback 挙動を維持したまま `upload()` の第2引数を `File` に切り替える。
  3. `projects` 添付 upload ルートへ同じ guard 位置・同一 `413` body・同一 fallback ルール・同一 `CONTENT_LENGTH_SLACK_BYTES` を適用し、metadata 保存失敗時の storage cleanup を維持したまま `upload()` の第2引数を `File` に切り替える。
  4. test harness を整え、`job-postings/photos-api.test.ts` と `projects/attachments-api.test.ts` の request helper が custom header を受け取り `{ request, formDataSpy }` を返せるようにする。early guard / `formData()` 非到達の確認には header-only mocked request を使い、fallback / `file.size` / zero-byte の確認には real multipart body request を使う前提を固めたうえで、`src/__tests__/integration/companies/upload.test.ts` に `413` guard、境界値、absent / 非数値 / `0` 以下 fallback、`File` 引数、upload 後 RPC 失敗時 `storage.remove([path])`、および oversized header でも写真上限など既存事前判定が先に勝つ回帰 test を追加する。
  5. `src/__tests__/integration/job-postings/photos-api.test.ts` に、step 4 と同じ 2 種類の request パターンを使って、`413` guard、境界値、absent / 非数値 / `0` 以下 fallback、`File` 引数、RPC 失敗時 `remove([path])`、および oversized header でも company mismatch / image limit など既存事前判定が先に勝つ回帰 test を追加する。
  6. `src/__tests__/integration/projects/attachments-api.test.ts` に、step 4 と同じ 2 種類の request パターンを使って、`413` guard、境界値、absent / 非数値 / `0` 以下 fallback、`File` 引数、metadata update 失敗時 `remove([path])`、および oversized header でも invalid project ID / ownership mismatch など既存事前判定が先に勝つ回帰 test を追加する。
- **リスクとロールバック**:
  - `content-length` が無い request や parse できない request は早期 reject できない。これは既存 `file.size` 判定で吸収する。
  - transport slack が小さすぎると、有効な `8MB` 近傍 upload を `413` で誤判定する。発生時は slack を拡張して再 deploy する。
  - `upload(path, file, ...)` が runtime 差異で失敗した場合は、今回の code-only deploy と対になる 3 route file + 3 integration test file を revert すれば元に戻せる。DB migration、bucket 設定、nginx 設定の rollback は不要。
  - 監視観点では `413` 件数、upload route の latency、`enjine-test` の RSS peak を deploy 後に比較する。
- **テスト計画**:
  - 単体/統合:
    - `npm run test -- src/__tests__/integration/companies/upload.test.ts src/__tests__/integration/job-postings/photos-api.test.ts src/__tests__/integration/projects/attachments-api.test.ts`
    - 追加する assertion:
      - `content-length` 超過 request が `{ error: 'File size must be 8MB or less' }` の `413` で落ち、`request.formData()` が呼ばれない
      - `content-length === MAX_FILE_SIZE + CONTENT_LENGTH_SLACK_BYTES` は通り、`+1` は `413` で落ちる
      - `content-length` が absent / 非数値 / `0` 以下の request は early guard をスキップし、既存 `file.size` validation にフォールバックする
      - zero-byte upload は early guard をスキップした後も既存どおり `400` の `File size must be 8MB or less` を返す
      - `supabase.storage.upload()` の第2引数が `File` であり、`Buffer`/`ArrayBuffer` を期待しない
      - upload 成功後に RPC/DB 更新が失敗した時、各 route が `storage.remove([path])` を呼んで cleanup する
      - oversized `content-length` を付けても、auth/ownership/count-limit/not-found など `request.formData()` 前の既存事前判定が先に short-circuit する
  - 手動確認:
    - `2MB`〜`5MB` の JPEG/PNG/PDF が従来どおり成功する
    - `8MB` 近傍の valid file で `content-length` が threshold 直下の request は成功する
    - threshold 直上の request は `{ error: 'File size must be 8MB or less' }` の `413` で reject される
    - `8MB` 超のファイルは `413` または既存 `8MB` validation の JSON error で reject され、フロントのエラーハンドリングが壊れない
    - 失敗系でも storage rollback と DB rollback が維持される
  - メモリ観測:
    - 次回 stall capture 時に upload route 実行中の RSS 変化を比較し、`arrayBuffer()` 削除後でも高止まりするなら C を再検討する
- **未決事項**:
  - 将来 `magic byte` 検証をこの 3 ルートへ導入する場合は、`messages` ルートの `validateFileMagicBytes()` を再利用し、`file.slice(0, 8).arrayBuffer()` の prefix 読みだけに限定する。全量 `arrayBuffer()` へ戻す設計は避ける。
