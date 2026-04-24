### 55-7. 流入分析集計基盤・ファネル指標
- **背景/目的**:
  55 の分析基盤フェーズとして、`users.id` を internal user 主キーにした attribution 集計基盤を整える。媒体別・キャンペーン別・検索ワード別の集計と、「流入 -> 登録 -> マッチング成立」のファネル母数を同じ query contract から生成できる状態にする。
- **非ゴール**:
  admin route 実装、CSV/JSON export の HTTP 応答、管理画面 UI 追加、55-1/55-2 の schema 変更は含めない。
- **関連する過去plan**:
  `docs/plans/2026-03-19_task55_attribution-tracking.md`
  `docs/plans/2026-03-18_task55-1_attribution-schema.md`
  `docs/plans/2026-03-18_task55-2_client-attribution-tracking.md`
  `docs/plans/2026-03-19_task55-3_attribution-save-api.md`
  `docs/plans/2026-03-19_task55-4_attribution-user-linking.md`
  `docs/plans/2026-03-13_task20-application-management-matching.md`
- **前提条件・制約**:
  `internal_user_id` は `users.id` の別名として扱い、集計 DTO でもこの命名を採用する。
  55-3 の保存 API と 55-4 の signup link 保存が先に入っていることを前提にする。fixture/test data もその契約に合わせる。
  signup の基準日は原則 `attribution_user_links.linked_at (link_type='signup')` を使い、欠損時は `users.created_at` 補完ではなく除外/警告扱いにする。数字の一貫性を優先するためだ。
  マッチング成立は、`applications.assigned_user_ids @> ARRAY[user_id]` かつ `status='approved'` を満たす応募のうち、`updated_at asc, created_at asc, id asc` で最初の 1 件を採用する。並列更新時も判定順を固定するためだ。
  基盤は service_role query 専用 helper に閉じ、page や component から生 SQL を持ち込まない。
- **設計方針**:
  `src/lib/admin/attribution/filters.ts` に期間、source、campaign、search keyword、touchpoint 基準の filter schema を定義し、overview/detail/export 全部で共有する。
  `src/lib/admin/attribution/queries.ts` では raw row 取得を担い、`src/lib/admin/attribution/transformers.ts` で aggregate/funnel/detail DTO に変換する 2 段構成にする。
  集計は first touch を唯一の母集団とし、latest touch は detail DTO でのみ返す。overview と user detail の数字ぶれを防ぐためだ。
- **影響範囲**:
  `src/lib/admin/attribution/filters.ts`
  `src/lib/admin/attribution/queries.ts`
  `src/lib/admin/attribution/transformers.ts`
  `src/lib/admin/attribution/types.ts`
  `src/__tests__/unit/admin/attribution-filters.test.ts`
  `src/__tests__/unit/admin/attribution-transformers.test.ts`
- **実装ステップ**:
  1. `src/lib/admin/attribution/types.ts` を追加し、overview KPI、channel breakdown、campaign breakdown、search keyword breakdown、user journey detail、funnel summary の admin DTO を定義する。`internal_user_id` を外部契約名として固定する。コミットポイント: admin analytics 契約固定。
  2. `src/lib/admin/attribution/filters.ts` を追加し、日付範囲、source_type、utm_campaign、search_keyword、matchedOnly などの filter 正規化を実装する。overview/API/export で同一入力を使い回せる状態にする。コミットポイント: filter schema 固定。
  3. `src/lib/admin/attribution/queries.ts` を追加し、`attributions` + `attribution_user_links` + `users` + `applications` を service_role で読む helper を実装する。first touch row、latest touch row、signup link、approved application を分けて取得し、query 境界を 1 箇所に閉じる。コミットポイント: raw query 固定。
  4. `src/lib/admin/attribution/transformers.ts` を追加し、raw rows から overview/funnel/detail DTO を生成する。媒体別・キャンペーン別・検索語別の集計、登録済み数、マッチング成立数、コンバージョン率、ユーザー別 journey をここで算出する。approved application が複数ある場合も前段のソート規則どおり最初の 1 件だけを採用する。コミットポイント: 集計ロジック固定。
  5. `src/__tests__/unit/admin/attribution-filters.test.ts` と `src/__tests__/unit/admin/attribution-transformers.test.ts` を追加し、first touch 集計、signup link 欠損、approved application 判定、approved application 複数件時の最小ソート順採用、同一 user の複数 attribution 取り扱い、検索語 null の扱いを固定する。コミットポイント: 仕様テスト固定。
  6. 対象 unit test と `npm run type-check` を実行し、admin analytics helper 群の型整合と分岐網羅を確認する。コミットポイント: 集計基盤検証完了。
- **リスクとロールバック**:
  `assigned_user_ids` 配列で matching 判定するため、応募時に user 指定が空だとファネル終端に乗らない。仕様どおりなら許容だが、運用上の期待差は残る。
  raw query と transformer の責務が混ざると export/API/UI 全部が崩れる。責務分離を崩した変更は避ける。
  ロールバック時は admin attribution helper 群と対応 unit test を一括で削除すれば戻せる。
- **テスト計画**:
  first touch だけを overview 集計母数に使うケースを確認する。
  `signup` link がない user が登録数に含まれないことを確認する。
  `applications.status='approved'` かつ `assigned_user_ids` に user が含まれる時だけ matching 成立扱いになり、複数候補がある場合は `updated_at asc, created_at asc, id asc` の最初の 1 件だけを採用することを確認する。
  同一 campaign/source のカウント、検索語 null の除外/集約ルール、コンバージョン率の丸め規則を固定する。
- **未決事項**:
  conversion rate の小数表示桁数を UI/API どちらで丸めるかは未決。基盤では raw ratio を返し、表示側で整形する案を優先する。
