# タスク53-4: PDF出力（受発注管理）

> 親Plan: `docs/plans/2026-03-17_task53-order-management.md`
> 依存: 53-1（DBスキーマ）, 53-2（CRUD API）

## 背景/目的

発注書のPDF生成機能を実装する。IT導入補助金の受発注機能要件として、PDF出力は必須。

## 非ゴール

- 電子署名・タイムスタンプ → 将来タスク
- 請求書のPDF → 別タスク（Task 54）
- PDFテンプレートのカスタマイズUI → 将来タスク

## 前提条件・依存

- 53-1, 53-2 が完了していること
- PDF生成ライブラリ: `@react-pdf/renderer` を新規追加

## 設計方針

### ライブラリ選定: @react-pdf/renderer

**採用理由:**
- React コンポーネントとしてPDFテンプレートを記述 → 保守性が高い
- サーバーサイド（Node.js）でのPDF生成に対応
- 日本語フォント（Noto Sans JP）の埋め込みが可能
- Next.js App Router と相性が良い

**見送った代替案:**
- `jsPDF`: 日本語対応が弱い、テンプレート記述が手続き的
- `puppeteer` + HTML→PDF: 重い（Chromiumが必要）、Vercelデプロイ時のサイズ制限
- `pdfmake`: 日本語フォント対応は可能だが、テンプレート記述がJSON的で可読性が低い

### PDF生成タイミング

- **生成タイミング**: `POST /api/purchase-orders/[id]/pdf` で明示的に生成
- **保存**: Supabase Storage の `purchase-order-pdfs` バケットに保存し、`purchase_orders.pdf_url` を更新
- **取得**: `GET /api/purchase-orders/[id]/pdf` は保存済みPDFの署名URLを返却（再生成しない）
- **再生成**: draft状態で内容変更後に再度POSTすれば上書き保存
- **GETは副作用なし**: 読み取り専用（保存済みPDFがなければ404）

### PDFテンプレート構成

```
┌─────────────────────────────────┐
│          発 注 書               │
│                                 │
│ 発注書番号: PO-202603-00001     │
│ 発行日: 2026年3月17日           │
│                                 │
│ 【受注者】                      │
│ ○○建設 株式会社  御中          │
│                                 │
│ 【発注者】                      │
│ △△工業 株式会社                │
│ 住所: ...                       │
│ 連絡先: ...                     │
│                                 │
│ 工事名: ...                     │
│ 現場: ...                       │
│ 工期: YYYY/MM/DD 〜 YYYY/MM/DD │
│                                 │
│ ┌──┬──────┬──┬──┬────┬───┬───┐ │
│ │No│項目名 │数量│単位│単価  │税率│金額 │ │
│ ├──┼──────┼──┼──┼────┼───┼───┤ │
│ │1 │電気工事│1  │式 │500000│10%│500000│ │
│ └──┴──────┴──┴──┴────┴───┴───┘ │
│                                 │
│ 税率別内訳:                     │
│   10%対象: ¥500,000 消費税¥50,000│
│                                 │
│ 小計: ¥500,000                  │
│ 消費税: ¥50,000                 │
│ 合計: ¥550,000                  │
│                                 │
│ 支払条件: ...                   │
│ 特記事項: ...                   │
└─────────────────────────────────┘
```

## 実装ステップ

### Step 1: ライブラリ導入 + 日本語フォント設定

```bash
npm install @react-pdf/renderer
```

**ファイル:** `src/lib/pdf/font-setup.ts`
- Noto Sans JP フォントの登録（Regular + Bold）
- フォントファイルはプロジェクト内の `public/fonts/` にバンドル（CDN依存を避ける）
- フォント取得失敗時のフォールバック: ビルトインフォントで英数字のみ表示（エラーログ出力）

### Step 2: Storage バケット作成 + 発注書PDFテンプレート

**マイグレーション:** `supabase/migrations/20260317100004_create_purchase_order_pdfs_bucket.sql`

```sql
INSERT INTO storage.buckets (id, name, public)
VALUES ('purchase-order-pdfs', 'purchase-order-pdfs', false);

-- RLS: 発注元 or 受注先の所属ユーザーのみ読み取り可
CREATE POLICY purchase_order_pdfs_select ON storage.objects
  FOR SELECT USING (
    bucket_id = 'purchase-order-pdfs'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text FROM companies
      WHERE id = public.requesting_user_company_id()
    )
  );
```

**ファイル:** `src/lib/pdf/purchase-order-template.tsx`

- React コンポーネントとして発注書PDFのレイアウトを定義
- 入力: PurchaseOrder + PurchaseOrderItem[] + Company情報（発注元・受注先）
- 出力: `@react-pdf/renderer` の Document コンポーネント
- 金額フォーマット: 3桁カンマ区切り + ¥マーク
- 日付フォーマット: YYYY年MM月DD日
- 税率別内訳セクション

### Step 3: PDF生成・取得API

**ファイル:** `src/app/api/purchase-orders/[id]/pdf/route.ts`

**POST /api/purchase-orders/[id]/pdf** — PDF生成・保存
- 認証: 発注元 or 受注先の所属ユーザー
- 発注書 + 明細 + 企業情報をDBから取得
- `@react-pdf/renderer` の `renderToBuffer()` でPDFバイナリ生成
- Supabase Storage にアップロード
  - パス: `{orderingCompanyId}/{orderId}/PO-YYYYMM-XXXXX.pdf`
- `purchase_orders.pdf_url` を更新
- レスポンス: 200 + `{ pdfUrl: "署名URL" }`

**GET /api/purchase-orders/[id]/pdf** — PDF取得（署名URL返却）
- 認証: 発注元 or 受注先の所属ユーザー
- `pdf_url` が null なら 404
- Supabase Storage の `createSignedUrl()` で一時URL生成（有効期限: 1時間）
- レスポンス: 200 + `{ downloadUrl: "署名付きURL" }`
- **副作用なし**: DBもStorageも変更しない

### Step 4: テスト

**テスト:** `src/lib/pdf/__tests__/purchase-order-template.test.ts`
- PDF生成が成功すること（バッファが返ること、サイズ > 0）
- 明細0件でも生成可能（ヘッダーのみの発注書）
- 税率混在時のレイアウト確認（8% + 10%の税率別内訳が含まれること）
- 日本語文字が含まれるPDFの生成成功（フォント登録後）

**API結合テスト:** `src/app/api/purchase-orders/[id]/pdf/__tests__/route.test.ts`
- POST: PDF生成成功 + Storage保存 + pdf_url更新
- GET: 保存済みPDFの署名URL取得
- GET: pdf_url未設定時に404
- 認証: 他社ユーザーで403

**コミットポイント:** Step 4完了後にコミット。

## テスト計画

- PDFテンプレートの単体テスト（生成成功 + バイナリ検証）
- API結合テスト（認証 + 生成 + Storage連携 + 署名URL取得）
- 日本語文字が正しく表示されること（目視確認）
- フォント取得失敗時のフォールバック動作確認
