# タスク54-3: 請求書ステータス遷移 + PDF生成 + 入金管理API

> 親Plan: `docs/plans/2026-03-17_task54-invoice-billing.md`
> 依存: タスク54-2（請求書CRUD API）が完了していること

## 背景/目的

請求書のステータス遷移（発行・取消）、PDF生成・ダウンロード、入金記録の管理APIを実装する。

## 非ゴール

- UI実装（54-4）
- 外部決済連携
- 請求書のメール/LINE送信

## 前提条件・制約

- 54-2のCRUD APIが実装済み
- PDF生成は `@react-pdf/renderer` を使用
- 日本語フォント: Noto Sans JP（サブセット化推奨）
- Vercel サーバーレス関数の制限: 50MB バンドルサイズ、10秒タイムアウト（Pro: 60秒）
- PDF保存先: Supabase Storage `invoices` バケット

## 設計方針

### APIエンドポイント

| メソッド | パス | 概要 |
|----------|------|------|
| POST | `/api/invoices/[id]/issue` | 発行（draft → issued） |
| POST | `/api/invoices/[id]/cancel` | 取消（issued → cancelled） |
| GET | `/api/invoices/[id]/pdf` | PDF生成・ダウンロード |
| POST | `/api/invoices/[id]/payments` | 入金記録追加 |
| POST | `/api/invoices/[id]/confirm-payment` | 入金確認（issued → payment_confirmed） |

### ステータス遷移ルール

```
draft → issued:
  - 前提: 明細が1件以上存在
  - 前提: 企業の invoice_registration_number が設定済み
  - 処理手順（アトミック）:
    1. スナップショット作成（issuer_name, issuer_address, issuer_registration_number,
       client_name_snapshot, client_address_snapshot を companies/invoices から取得しコピー）
    2. PDF生成（スナップショットデータを使用）
    3. PDF を Supabase Storage にアップロード
    4. アップロード成功後に status='issued', issued_at=NOW(), pdf_url=URL を更新
    ※ PDF生成/アップロード失敗時は draft のままにし、エラーを返す
  - 発行後は編集不可

issued → payment_confirmed:
  - 前提: 入金記録の合計 >= total_amount
  - 処理: payment_confirmed_at = NOW()

issued → cancelled:
  - 処理: ステータス変更のみ。PDFは残す（取消の証跡として）
  - 取消後に入金記録が存在する場合: 取消を拒否するか、ワーニングを返す

draft → (削除):
  - 54-2の DELETE で対応済み
```

### PDF生成

```typescript
// src/lib/invoice/pdf.ts
// @react-pdf/renderer を使用

// PDFレイアウト（A4縦）:
// ┌──────────────────────────────────┐
// │  請 求 書                        │
// │                                  │
// │  〇〇株式会社 御中               │
// │                                  │
// │  請求書番号: INV-20260317-0001   │
// │  発行日: 2026年3月17日           │
// │  支払期限: 2026年4月30日         │
// │                                  │
// │  ┌────┬────┬────┬────┬────┐     │
// │  │内容│数量│単価│税率│金額│     │
// │  ├────┼────┼────┼────┼────┤     │
// │  │... │... │... │... │... │     │
// │  └────┴────┴────┴────┴────┘     │
// │                                  │
// │  小計（税抜）:     ¥xxx,xxx      │
// │  消費税（10%）:      ¥xx,xxx     │
// │  消費税（8%）:        ¥x,xxx     │
// │  合計:             ¥xxx,xxx      │
// │                                  │
// │  ─── 発行元 ───                  │
// │  株式会社〇〇                    │
// │  登録番号: T1234567890123        │
// │  住所: 東京都...                 │
// │                                  │
// │  備考:                           │
// │  ...                             │
// └──────────────────────────────────┘
```

### 入金管理

- 入金記録は複数回に分けて登録可能（分割払い対応）
- 入金合計が請求額以上になった時点で `confirm-payment` が実行可能
- confirm-payment は手動操作（自動消込はスコープ外）

## 影響範囲

- `src/app/api/invoices/[id]/issue/route.ts`
- `src/app/api/invoices/[id]/cancel/route.ts`
- `src/app/api/invoices/[id]/pdf/route.ts`
- `src/app/api/invoices/[id]/payments/route.ts`
- `src/app/api/invoices/[id]/confirm-payment/route.ts`
- `src/lib/invoice/pdf.ts` — PDF生成ロジック
- Supabase Storage: `invoices` バケット作成

## 実装ステップ

1. **ステータス遷移API（issue / cancel）**
   - POST `/api/invoices/[id]/issue` — バリデーション + ステータス更新
   - POST `/api/invoices/[id]/cancel` — ステータス更新
   - 遷移ルールの厳格なチェック
   - → コミットポイント

2. **PDF生成ロジック**
   - `src/lib/invoice/pdf.ts` — react-pdf コンポーネント
   - 日本語フォント設定（Noto Sans JP）
   - A4レイアウト、法定記載事項の全項目
   - → コミットポイント

3. **PDF API + Storage**
   - GET `/api/invoices/[id]/pdf` — PDF取得（issued/payment_confirmed/cancelled のみ）
     - pdf_url が存在すればリダイレクト or ストリーム返却
     - pdf_url が消失していれば、スナップショットデータから再生成・再アップロード
     - draft 状態ではプレビュー用PDF（透かし「下書き」入り）を生成（保存しない）
   - Supabase Storage `invoices` バケット作成・設定
   - → コミットポイント

4. **入金管理API**
   - POST `/api/invoices/[id]/payments` — 入金記録追加
   - POST `/api/invoices/[id]/confirm-payment` — 入金確認
   - 入金合計の自動計算・残高チェック
   - → コミットポイント

5. **企業登録番号の保存API**
   - 既存の PATCH `/api/companies/[id]` に `invoice_registration_number` 対応追加
   - T+13桁のバリデーション（サーバーサイド: `/^T\d{13}$/`）
   - 既存の `validateUpdateCompanyInput` バリデーション関数を拡張
   - → コミットポイント

## テスト計画

### ユニットテスト
- ステータス遷移の妥当性（許可/禁止パターン）
- PDF生成の出力確認（react-pdfのレンダリング）
- 入金合計計算

### 結合テスト
- 発行フロー: draft → issue → PDF取得
- 入金フロー: issue → payment追加 → confirm-payment
- 取消フロー: issue → cancel
- 不正遷移の拒否（cancelled → issued 等）
- 登録番号未設定での発行拒否

## リスク

- PDF生成のバンドルサイズ: react-pdf + フォントで大きくなる可能性。サブセット化で対応
- Vercel 関数タイムアウト: PDF生成が重い場合、キャッシュ戦略で回避
- フォントライセンス: Noto Sans JP は SIL Open Font License（商用利用可）
