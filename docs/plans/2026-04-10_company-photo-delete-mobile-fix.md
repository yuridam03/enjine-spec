### 施工実績画像を指定して削除できるようにする
- **背景/目的**:
  施工実績画像の削除 API とボタン自体はあるが、delete affordance が hover 依存なので touch 端末では実質見えず、「削除できない」と認識されている。モバイルでも確実に削除操作へ到達できるようにする。
- **非ゴール**:
  施工実績 uploader の全面刷新、複数選択削除、並び順変更、API schema 変更はやらない。
- **関連する過去plan**:
  [2026-04-04_company-photo-label-to-construction-records.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-04-04_company-photo-label-to-construction-records.md)
  施工実績ラベルまわりの既存改修。
- **前提条件・制約**:
  DELETE API はすでにあるため server 側変更は不要。UI 可視性の改善だけで閉じる。
  desktop では hover 演出を維持してよいが、pointer coarse/touch または narrow viewport では delete button を常時表示する。
- **設計方針**:
  `PhotoGallery` の delete button class を見直し、`group-hover:opacity-100` のみで隠す構造をやめる。
  CSS は `sm:` あるいは `@media (hover: hover)` 相当で desktop hover と mobile 常時表示を分ける。
  button 文言/aria-label/confirm ダイアログは現状維持する。
- **影響範囲**:
  [src/components/company/PhotoGallery.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/company/PhotoGallery.tsx)
  必要なら新規で [src/components/company/PhotoGallery.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/company/PhotoGallery.test.tsx)
- **実装ステップ**:
  1. `PhotoGallery` の delete button 可視条件を touch/narrow viewport で常時 visible に変更する。
  2. desktop hover の演出を必要最小限で残す。
  3. 既存 DELETE fetch と confirm ダイアログがそのまま動くことを test で固定する。
  4. 画像枚数上限や upload 中 overlay を壊していないことを regression する。
- **リスクとロールバック**:
  常時表示にしすぎると desktop で見た目がうるさい。pointer coarse 条件だけ常時 visible に寄せる。
  ロールバックは className を戻すだけでよい。
- **テスト計画**:
  touch 相当条件で delete button が DOM 上 visible になること。
  button click が既存 DELETE API を叩くこと。
  upload/delete loading state が壊れないこと。
- **未決事項**:
  なし。API は既存流用、UI 可視性だけ直す。
