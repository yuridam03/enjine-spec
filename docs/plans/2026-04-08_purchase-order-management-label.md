### 受発注メニュー名を発注書管理へ変更
- **背景/目的**:
  取引先から「受発注」という表現が抽象的で分かりにくいという指摘があり、少なくとも管理画面/ナビ上のコピーは `発注書管理` へ寄せたい。route や権限を変えず、ユーザーがたどる導線ラベルだけを明確化する。
- **非ゴール**:
  route path 変更、DB enum/notification 文言変更、`purchase_order` ドメイン名の変更、PDF 内の見出し変更はやらない。
- **関連する過去plan**:
  [2026-03-17_task53-4_frontend.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-17_task53-4_frontend.md)
  発注書画面の元 UI 設計。
- **前提条件・制約**:
  route は `/purchase-orders` のまま維持する。
  変更範囲はナビ・ページタイトル・説明文・breadcrumb・管理画面コピーに限定し、API やログ文言は触らない。
  既存の `受注` / `発注` タブ文言はドメイン上意味があるため変えない。
- **設計方針**:
  sidebar / header / page title の `受発注` を `発注書管理` に揃える。
  `発注書一覧` や `新規発注書作成` など具体的なラベルはそのまま残す。
  一覧ページの説明文 `受発注管理とステータス更新をここで扱う。` は `発注書の作成・受領・ステータス更新をここで扱う。` に更新する。
- **影響範囲**:
  [src/components/navigation/AuthenticatedUserHeader.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.tsx)
  必要なら purchase order nav label。
  [src/app/(protected)/purchase-orders/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/page.tsx)
  ページ説明文。
  `purchase-orders` へのリンクを持つ他の navigation component / breadcrumb helper。
  [src/app/(protected)/purchase-orders/page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(protected)/purchase-orders/page.test.tsx)
  copy regression test。
- **実装ステップ**:
  1. navigation components 内の `受発注` 表記を grep し、purchase order 導線に限って `発注書管理` へ置換する。
  2. `purchase-orders/page.tsx` の説明文を `発注書の作成・受領・ステータス更新をここで扱う。` へ更新する。
  3. breadcrumb や admin shortcut に同文言があれば同じく揃える。
  4. purchase order page / navigation snapshot test を更新し、route path が変わっていないことも確認する。
- **リスクとロールバック**:
  他ドメインの `受発注` まで一括置換すると誤爆する。grep 後に purchase order 導線だけへ限定する。
  ロールバックは copy 変更だけなので容易。
- **テスト計画**:
  purchase order ページの heading/description が更新されること。
  ナビリンクが `発注書管理` になり、href は `/purchase-orders` のままであること。
- **未決事項**:
  なし。copy-only task として着手してよい。
