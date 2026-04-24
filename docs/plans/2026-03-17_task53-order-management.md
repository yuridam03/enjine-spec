# タスク53: 受発注管理機能（IT補助金インボイス枠: 受発注）

## 背景/目的

IT導入補助金（インボイス枠）の「受発注」機能要件を満たすため、マッチング成立後の発注書作成・送信・承認フローを実装する。

- 取引先から「IT補助金の条件を満たせる機能が欲しい」との要望（`docs/reference/it-subsidy-2026.md`）
- インボイス枠で補助額50万円超を狙うには「受発注」+「決済」の2機能以上が必須
- 本タスクは「受発注」機能を担当。「決済（請求書）」は別タスクで実装予定

## 非ゴール

- 請求書（インボイス）機能 → 別タスク（Task 54予定）
- 会計機能 → スコープ外
- 決済連携（Stripe等での自動決済）→ スコープ外
- 電子署名・タイムスタンプ → 将来対応
- companies テーブルへの適格請求書発行事業者番号の追加 → 請求書タスクで対応

## 関連する過去plan

| Plan | 関連度 | 要点 |
|------|--------|------|
| `2026-03-13_task19-application-feature.md` | 高 | 応募（application）の作成フロー。purchase_ordersはapplication経由でproject/companyに紐付く |
| `2026-03-13_task20-application-management-matching.md` | 高 | マッチング成立（application.status='approved'）がPO作成の前提条件 |
| `2026-03-13_task21-messaging.md` | 中 | マッチング後のチャット。PO送信通知と並行して使われる |
| `2026-03-13_task15-project-crud-api.md` | 中 | 案件（project）のCRUDパターン。API設計の参考 |

## 前提条件・制約

### 技術的前提
- DB: Supabase (PostgreSQL) — マイグレーション形式は既存の `supabase/migrations/` に従う
- API: Next.js App Router (`src/app/api/`) — 既存の認証パターン (`getCurrentUser()` + `createAdminClient()`) を踏襲
- 型定義: `src/types/domain.ts` に追加、`src/types/database.ts` は `db:generate-types` で自動生成
- PDF生成: 現在ライブラリ未導入 → `@react-pdf/renderer` を追加（サーバーサイドでPDF生成可能、日本語フォント対応）

### ビジネス前提
- 「マッチング」は独立テーブルではなく `applications.status = 'approved'` で表現される
- 発注元 = 案件投稿企業 (`projects.company_id`)、受注先 = 応募企業 (`applications.applicant_company_id`)
- 金額は円単位（整数）。税率ごとの端数処理は切り捨て（FLOOR）
- 発注書番号は自動採番（`PO-YYYYMM-XXXXX`）、変更不可
- 1つのマッチング（approved application）に対して複数の発注書を作成可能（追加発注・変更発注）

### 制約
- requirements.md / design.md からの逸脱禁止
- 既存テーブル（applications, projects, companies）への破壊的変更なし
- 既存APIルートの命名規約・認証パターンに準拠

## 設計方針

### 採用案: 発注書テーブル + 明細テーブルの2テーブル構成

```sql
-- 発注書（ヘッダー）
CREATE TABLE purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,          -- PO-YYYYMM-XXXXX（自動採番）
  application_id UUID NOT NULL REFERENCES applications(id),
  project_id UUID NOT NULL REFERENCES projects(id),
  ordering_company_id UUID NOT NULL REFERENCES companies(id),  -- 発注元（案件投稿企業）
  receiving_company_id UUID NOT NULL REFERENCES companies(id), -- 受注先（応募企業）
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,                         -- 工事名
  description TEXT,                            -- 工事内容・仕様
  work_location TEXT,                          -- 現場住所
  work_period_start DATE,                      -- 工期開始
  work_period_end DATE,                        -- 工期終了
  payment_terms TEXT,                          -- 支払条件（例: 末締め翌月末払い）
  delivery_conditions TEXT,                    -- 納品条件
  special_conditions TEXT,                     -- 特記事項
  subtotal_amount BIGINT NOT NULL DEFAULT 0,   -- 税抜合計（円）
  tax_amount BIGINT NOT NULL DEFAULT 0,        -- 消費税合計（円）
  total_amount BIGINT NOT NULL DEFAULT 0,      -- 税込合計（円）
  status TEXT NOT NULL DEFAULT 'draft',        -- draft/sent/approved/rejected/completed/cancelled
  sent_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by_user_id UUID REFERENCES users(id),
  rejection_reason TEXT,
  pdf_url TEXT,                                -- 生成済みPDFのStorageパス
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 発注書明細
CREATE TABLE purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  description TEXT NOT NULL,                   -- 項目名（例: 電気工事一式）
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,   -- 数量
  unit TEXT NOT NULL DEFAULT '式',             -- 単位（式, 人工, m², 本, etc.）
  unit_price BIGINT NOT NULL DEFAULT 0,        -- 単価（円）
  tax_rate NUMERIC(4,2) NOT NULL DEFAULT 10.00, -- 税率（10.00 or 8.00）
  amount BIGINT NOT NULL DEFAULT 0,            -- 金額 = FLOOR(quantity * unit_price)（円）
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**理由:**
- 発注書と明細を分離することで、複数明細行の柔軟な管理が可能
- 税率ごとの端数処理を明細レベルで正確に計算できる
- 建設業の発注書は通常複数の工種・項目を含むため、1:N構造が自然
- application_id を FK に持つことで、マッチング（承認済み応募）との紐付けを保証

### 見送った案

**案A: 発注書を1テーブル（明細をJSON配列で格納）**
- 理由: 明細の個別検索・集計が困難。税率ごとのグルーピングがSQL上で行えない

**案B: matchings テーブルを新設してそこに紐付け**
- 理由: 現状マッチングは `applications.status='approved'` で表現されており、独立テーブルは冗長。既存設計との乖離が大きい

**案C: 金額をNUMERIC(精度付き小数)で管理**
- 理由: 日本円は小数点以下なし。BIGINTの方がシンプルで計算誤差なし

### ステータスフロー

```
draft（下書き）
  ↓ 送信
sent（送信済）
  ↓ 承認          ↓ 差し戻し
approved（承認）  rejected（差し戻し）
  ↓ 完了            ↓ 修正→再送信
completed（完了）  draft（下書きに戻る）

※ どのステータスからでも cancelled（取消）に遷移可能（ただしcompleted除く）
```

### 税額計算ロジック

```
1. 明細ごと: amount = FLOOR(quantity × unit_price)
2. 税率ごとにグループ化: rate_subtotal = SUM(amount) WHERE tax_rate = X
3. 税率ごとの税額: rate_tax = FLOOR(rate_subtotal × tax_rate / 100)
4. 合計: subtotal = SUM(rate_subtotal), tax = SUM(rate_tax), total = subtotal + tax
```

### DB制約（CHECK制約 + 整合性）

```sql
-- purchase_orders CHECK制約
ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_status
  CHECK (status IN ('draft','sent','approved','rejected','completed','cancelled'));
ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_amounts_non_negative
  CHECK (subtotal_amount >= 0 AND tax_amount >= 0 AND total_amount >= 0);
ALTER TABLE purchase_orders ADD CONSTRAINT chk_po_work_period
  CHECK (work_period_start IS NULL OR work_period_end IS NULL OR work_period_start <= work_period_end);

-- purchase_order_items CHECK制約
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_quantity_positive
  CHECK (quantity > 0);
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_unit_price_non_negative
  CHECK (unit_price >= 0);
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_amount_non_negative
  CHECK (amount >= 0);
ALTER TABLE purchase_order_items ADD CONSTRAINT chk_poi_tax_rate
  CHECK (tax_rate IN (8.00, 10.00));
```

**amount の真実の値**: アプリ層で計算しDBに保存する。INSERT/UPDATE時にアプリ側で `amount = FLOOR(quantity * unit_price)` を必ず計算してからDB書き込み。DB側はCHECK制約で非負のみ保証。合計金額もアプリ層で計算後にPOヘッダに反映。

### 発注書番号の採番（同時実行安全）

`generate_order_number()` RPC は `ADVISORY LOCK` を使って同一月内の採番競合を防ぐ:

```sql
CREATE OR REPLACE FUNCTION generate_order_number()
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE prefix TEXT; seq INT; result TEXT;
BEGIN
  prefix := 'PO-' || to_char(NOW(), 'YYYYMM') || '-';
  PERFORM pg_advisory_xact_lock(hashtext(prefix));  -- 月単位ロック
  SELECT COALESCE(MAX(CAST(SUBSTRING(order_number FROM LENGTH(prefix)+1) AS INT)),0)+1
    INTO seq FROM purchase_orders WHERE order_number LIKE prefix || '%';
  result := prefix || LPAD(seq::TEXT, 5, '0');
  RETURN result;
END; $$;
```

### API設計

| Method | Path | 説明 |
|--------|------|------|
| POST | `/api/purchase-orders` | 発注書作成（下書き） |
| GET | `/api/purchase-orders` | 発注書一覧（自社の発注・受注） |
| GET | `/api/purchase-orders/[id]` | 発注書詳細 |
| PUT | `/api/purchase-orders/[id]` | 発注書更新（下書きのみ、楽観ロック: updated_at条件付き） |
| DELETE | `/api/purchase-orders/[id]` | 発注書削除（下書きのみ） |
| POST | `/api/purchase-orders/[id]/send` | 発注書送信（draft→sent） |
| POST | `/api/purchase-orders/[id]/approve` | 発注書承認（sent→approved） |
| POST | `/api/purchase-orders/[id]/reject` | 発注書差し戻し（sent→rejected） |
| POST | `/api/purchase-orders/[id]/revert` | 差し戻し→下書きに戻す（rejected→draft） |
| POST | `/api/purchase-orders/[id]/complete` | 発注書完了（approved→completed） |
| POST | `/api/purchase-orders/[id]/cancel` | 発注書取消 |
| POST | `/api/purchase-orders/[id]/pdf` | PDF生成・Storage保存 |
| GET | `/api/purchase-orders/[id]/pdf` | PDF取得（署名URL返却） |
| GET | `/api/applications/approved` | PO作成用: 承認済み応募一覧 |

**冪等性方針**: ステータス遷移APIは「既に目的のステータスなら200を返す」（同じ遷移の再実行は成功扱い）。

### RLSポリシー方針

- SELECT: 発注元企業 OR 受注先企業の所属ユーザーのみ
- INSERT: 発注元企業の所属ユーザーのみ（application.status='approved' チェック付き）
- UPDATE: ステータス遷移は `createAdminClient()` (service_role) で実行し、RLSバイパス。RLSのUPDATEポリシーは発注元の所属ユーザーに限定（draft時の内容編集用）。`WITH CHECK` で `ordering_company_id` / `receiving_company_id` の書き換えを防止
- DELETE: 発注元企業の所属ユーザー（draft時のみ）
- purchase_order_items: 親POのRLSに従う。ステータスがdraft以外の場合の更新禁止はアプリ層で制御（APIで status='draft' を必ずチェック）

**管理者の定義**: `users.role = 'admin'`（既存の企業内権限モデルと同一）

## 影響範囲

### 新規作成
- `supabase/migrations/` — purchase_orders, purchase_order_items テーブル + RLS + インデックス
- `src/types/domain.ts` — PurchaseOrder, PurchaseOrderItem 型追加
- `src/app/api/purchase-orders/` — 全APIルート（11エンドポイント）
- `src/lib/purchase-orders/` — ヘルパー関数（税額計算、DB→API変換等）
- `src/app/(protected)/purchase-orders/` — UI（一覧・詳細・作成・編集）
- `src/components/purchase-orders/` — 共通コンポーネント
- PDF生成ユーティリティ

### 既存変更
- `package.json` — PDF生成ライブラリ追加（`@react-pdf/renderer`）
- `src/types/domain.ts` — NotificationType に `purchase_order_sent`, `purchase_order_approved`, `purchase_order_rejected` 追加
- ナビゲーション — 受発注メニュー追加

### 影響なし（変更しない）
- applications テーブル / API
- projects テーブル / API
- companies テーブル / API
- 既存の認証・メッセージ・通知の基盤コード

## サブタスク分割

本タスクは推定20+ファイル、15+ステップのため、5つのサブタスクに分割する。

| # | サブPlan | 概要 | 推定ファイル数 | 状態 |
|---|---------|------|--------------|------|
| 1 | `docs/plans/2026-03-17_task53-1_db-schema-types.md` | DBスキーマ（マイグレーション・RLS・インデックス）+ 型定義 | 4-5 | 未着手 |
| 2 | `docs/plans/2026-03-17_task53-2_crud-api.md` | 発注書CRUD API + 明細管理 + 税額計算ヘルパー | 6-7 | 未着手 |
| 3 | `docs/plans/2026-03-17_task53-3_status-notification-api.md` | ステータス管理API（送信・承認・差戻・完了・取消）+ 通知 | 5-6 | 未着手 |
| 4 | `docs/plans/2026-03-17_task53-4_pdf-generation.md` | PDF出力（ライブラリ導入・テンプレート・API・Storage連携） | 4-5 | 未着手 |
| 5 | `docs/plans/2026-03-17_task53-5_ui.md` | 発注書UI（一覧・詳細・作成フォーム・ステータス管理・PDF DL） | 6-8 | 未着手 |

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| PDF生成ライブラリの日本語フォント問題 | 中 | `@react-pdf/renderer` + Noto Sans JP で検証。ダメなら `puppeteer` + HTML→PDF フォールバック |
| 税額計算の端数誤差 | 高 | 全計算をBIGINT（円単位整数）で行い、FLOORで統一。テストケースで境界値検証 |
| 既存applicationsテーブルへの影響 | 低 | FKのみ追加。既存カラム・RLSへの変更なし |
| マイグレーション失敗 | 低 | 各マイグレーションは冪等性を持たせる。ロールバックは `supabase db reset` |

### ロールバック手順
1. **UIメニュー非表示化**: ナビゲーションから「受発注」リンクを削除（即座に非公開化）
2. **APIルート削除**: `src/app/api/purchase-orders/` ディレクトリを削除
3. **マイグレーションロールバック**: `supabase migration repair --status reverted <version>` で各マイグレーションを巻き戻し。purchase_order_items → purchase_orders の順（FK依存順）
4. **Storage cleanup**: `purchase-order-pdfs` バケット内のファイルを削除後、バケット自体を削除
5. **型定義巻き戻し**: `src/types/domain.ts` からPurchaseOrder関連型・NotificationTypeを削除
6. **ライブラリ**: `package.json` から `@react-pdf/renderer` を削除して `npm install`
7. **コード**: git revert で対応コミットを巻き戻し（上記を一括で行う場合）

### リリース順序

サブタスクは番号順に投入。DB先行（53-1）→API（53-2, 53-3）→PDF（53-4）→UI（53-5）。
DB投入後〜UI投入前はAPIのみ存在しUIがないため、エンドユーザーへの影響なし。
feature flagは不要（新規機能のため既存動線に影響しない）。

## テスト計画

### 単体テスト (Vitest)
- 税額計算ロジック（境界値: 0円、1円未満の端数、税率8%/10%混在）
- 発注書番号の自動採番ロジック
- ステータス遷移の妥当性チェック（不正遷移のブロック）
- DB→API型変換ヘルパー

### 結合テスト (Vitest + Supabase)
- 発注書CRUD（作成→更新→削除）
- ステータスフロー全パターン（正常系 + 異常系）
- RLSポリシー（他社の発注書にアクセスできないこと）
- PDF生成とStorage保存

### E2Eテスト (Playwright) — 将来
- マッチング成立→発注書作成→送信→承認→PDF DL の一連フロー

## 未決事項

| # | 項目 | 判断待ち | 暫定方針 |
|---|------|---------|---------|
| 1 | 発注書のPDFテンプレートデザイン | ユーザー | 建設業標準の発注書レイアウトで仮実装 |
| 2 | 発注書番号の採番ルール | — | `PO-YYYYMM-XXXXX`（月別連番）で実装 |
| 3 | 受注先からの発注書修正可否 | ユーザー | 暫定: 受注先は承認/差戻のみ（修正は発注元が行う） |
| 4 | 完了後の発注書編集可否 | — | 暫定: completed後は読み取り専用（変更は新規発注書で対応） |
| 5 | PDFの電子署名対応 | — | 今回はスコープ外。将来タスクとして記録 |
| 6 | 明細0件の発注書を許容するか | — | 暫定: draft時は0件OK、送信（draft→sent）時に1件以上必須 |
| 7 | approved後のPDFを固定版として保存するか | — | 暫定: 送信（sent）時にPDF生成・Storage保存。以降は保存済みPDFを返却（再生成しない） |
| 8 | 税率の将来追加（軽減税率変更等） | — | 暫定: 8%/10%をCHECK制約で固定。変更時はマイグレーションで制約更新 |
