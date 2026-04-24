# タスク54: インボイス対応請求書発行機能

## 背景/目的

IT導入補助金（インボイス枠）の「決済」機能要件を満たすため、適格請求書（インボイス）の作成・発行機能を実装する。
タスク53（受発注管理 = 「受発注」機能）と合わせて、補助額50万円超の要件（2機能以上）をクリアする。

インボイス制度（適格請求書等保存方式）に準拠し、以下の法定必須記載事項を満たす請求書を発行できるようにする:
1. 適格請求書発行事業者の氏名又は名称及び登録番号（T+13桁）
2. 取引年月日
3. 取引内容（軽減税率の対象品目である旨）
4. 税率ごとに区分して合計した対価の額（税抜又は税込）及び適用税率
5. 税率ごとに区分した消費税額等
6. 書類の交付を受ける事業者の氏名又は名称

参照: `docs/reference/it-subsidy-2026.md`

## 非ゴール

- Stripe等の外部決済連携（入金管理はプラットフォーム内の手動記録のみ）
- 電子インボイス（Peppol）対応
- 会計ソフト連携（freee, マネーフォワード等）
- 請求書の自動送信（メール/LINE）— 将来スコープ
- 受発注管理（タスク53の範囲）
- 消込の自動化
- 源泉徴収税の計算

## 関連する過去plan

- `docs/plans/2026-03-13_task8-company-crud-api.md` — 企業CRUD API（companies テーブル構造）
- `docs/plans/2026-03-13_task9-company-management-ui.md` — 企業管理画面UI
- `docs/plans/2026-03-16_task47-badge-infrastructure.md` — バッジ基盤（company_badges テーブル）
- `docs/plans/2026-03-17_task48-corporate-badge.md` — 法人バッジ（法人番号との関連）
- タスク53（受発注管理）— 未Plan化。発注書→請求書の紐付けで連携予定

## 前提条件・制約

### 技術前提
- Next.js App Router + Supabase (PostgreSQL)
- 既存テーブル: companies, users, projects, applications 等
- **全FK・IDは現行 prefix ID 方針に合わせて TEXT 型**（`src/lib/id.ts` の `ID_PREFIXES` に追加）
- ID プレフィクス規約: `inv_`(請求書), `invitm_`(明細), `pymnt_`(入金記録)
- API ルーティング規約: `/api/invoices/[id]/...`
- DB操作は `createAdminClient()`（service_role）経由。RLSは設定するが、API側で認可チェックを行う
- **注意**: task53 Plan の purchase_orders は `UUID PRIMARY KEY` で設計されているが不整合。task53実装時に prefix ID に修正する前提

### ビジネス前提
- 適格請求書発行事業者登録番号は企業ごとに1つ（companies テーブルに追加）
- 建設業は主に標準税率10%だが、軽減税率8%にも対応する設計とする
- 端数処理: 税率ごとの消費税額を切り捨て（国税庁ルール）
- 請求書番号: 企業ごとの連番（例: `INV-20260317-0001`）
- タスク53の orders テーブルは未作成のため、order_id は nullable TEXT で設計し、後からFK化

### 制約
- requirements.md / design.md からの逸脱禁止
- 既存テーブル（companies）のカラム追加は最小限
- 受発注と請求書は別テーブル（タスク指示）

## 設計方針

### 採用案: 3テーブル構成 + companies カラム追加

```
companies
  + invoice_registration_number TEXT  -- T+13桁（適格請求書発行事業者登録番号）

invoices (請求書)
  id                    TEXT PRIMARY KEY  -- inv_xxx
  company_id            TEXT FK → companies (発行元)
  client_company_id     TEXT FK → companies NULLABLE (取引先がプラットフォーム内)
  client_name           TEXT NOT NULL (取引先名称 — 外部の場合も対応)
  client_address        TEXT (取引先住所)
  project_id            TEXT FK → projects NULLABLE (案件紐付け)
  order_id              TEXT NULLABLE (タスク53の発注書紐付け用。FK化は後日)
  invoice_number        TEXT NOT NULL (企業ごとの連番)
  issue_date            DATE NOT NULL (発行日)
  due_date              DATE (支払期限)
  status                TEXT NOT NULL DEFAULT 'draft'
  subtotal_amount       BIGINT NOT NULL DEFAULT 0 (税抜合計 — 円単位整数)
  tax_amount_8          BIGINT NOT NULL DEFAULT 0 (8%消費税額)
  tax_amount_10         BIGINT NOT NULL DEFAULT 0 (10%消費税額)
  total_amount          BIGINT NOT NULL DEFAULT 0 (税込合計)
  notes                 TEXT (備考)
  pdf_url               TEXT (生成済みPDFのURL)
  -- 発行時スナップショット（issued以降はこれらを正とする）
  issuer_name           TEXT (発行元企業名 — 発行時にコピー)
  issuer_address        TEXT (発行元住所 — 発行時にコピー)
  issuer_registration_number TEXT (発行元登録番号 — 発行時にコピー)
  client_name_snapshot  TEXT (取引先名称 — 発行時にコピー)
  client_address_snapshot TEXT (取引先住所 — 発行時にコピー)
  issued_at             TIMESTAMPTZ (発行確定日時)
  payment_confirmed_at  TIMESTAMPTZ (入金確認日時)
  created_by_user_id    TEXT FK → users
  created_at            TIMESTAMPTZ DEFAULT NOW()
  updated_at            TIMESTAMPTZ DEFAULT NOW()
  UNIQUE(company_id, invoice_number)  -- 企業内で一意

invoice_items (請求書明細)
  id                    TEXT PRIMARY KEY  -- invitm_xxx
  invoice_id            TEXT FK → invoices ON DELETE CASCADE
  description           TEXT NOT NULL (取引内容)
  quantity              NUMERIC(10,2) NOT NULL DEFAULT 1
  unit                  TEXT (単位: 式, 人工, m², etc.)
  unit_price            BIGINT NOT NULL (単価 — 円単位整数)
  tax_rate              INT NOT NULL DEFAULT 10 (税率: 8 or 10)
  amount                BIGINT NOT NULL (小計 = floor(quantity × unit_price))
  sort_order            INT NOT NULL DEFAULT 0
  created_at            TIMESTAMPTZ DEFAULT NOW()

payment_records (入金記録)
  id                    TEXT PRIMARY KEY  -- pymnt_xxx
  invoice_id            TEXT FK → invoices ON DELETE CASCADE
  amount                BIGINT NOT NULL (入金額)
  payment_date          DATE NOT NULL
  payment_method        TEXT NOT NULL DEFAULT 'bank_transfer'
  notes                 TEXT
  recorded_by_user_id   TEXT FK → users
  created_at            TIMESTAMPTZ DEFAULT NOW()
```

### 金額の整数管理
- 全金額を円単位の整数（BIGINT）で管理。浮動小数点を排除し計算誤差を防止。task53 と型を統一
- **行金額の計算**: `amount = floor(quantity × unit_price)` — quantity が小数の場合も切り捨てで整数化
- 消費税の端数処理: 税率ごとに `FLOOR(税抜合計 × 税率)` で切り捨て
- フロントエンドでの表示時にカンマ区切りフォーマット

### 発行時スナップショット
- 発行（draft → issued）時に、発行元・取引先の名称・住所・登録番号を invoices テーブルにコピーする
- issued 以降はスナップショットを正とし、マスタ変更の影響を受けない
- PDF生成・詳細表示はスナップショットを参照する

### ステータス遷移
```
draft（下書き）→ issued（発行済）→ payment_confirmed（入金確認済）
                  ↘ cancelled（取消）
```
- draft: 編集・削除可能
- issued: 編集不可。PDF生成・ダウンロード可能。入金記録の追加可能
- payment_confirmed: 全額入金確認済。変更不可
- cancelled: 取消済。変更不可

### PDF生成
- `@react-pdf/renderer` を使用してサーバーサイドでPDF生成
- A4縦フォーマット、日本語フォント（Noto Sans JP）
- インボイス法定記載事項を全て含むレイアウト
- 生成したPDFはSupabase Storageに保存

### 請求書番号の採番ルール
- フォーマット: `INV-{企業内通し番号5桁}` (例: `INV-00001`, `INV-00002`)
- 企業ごとの連番管理: `companies.last_invoice_seq BIGINT NOT NULL DEFAULT 0` を追加
- 採番: `SELECT ... FOR UPDATE` で `last_invoice_seq` をロック → インクリメント → invoice_number 生成
- UNIQUE(company_id, invoice_number) で企業内一意性を保証
- 日付はフォーマットに含めない（シンプルさ優先、issue_date で検索可能）

### 見送った案

**案B: invoices テーブルに税率別明細を埋め込む（JSONB）**
- 理由: 明細の個別検索・集計が困難。正規化の方がクエリ柔軟性が高い

**案C: 金額をNUMERIC(12,2)で管理**
- 理由: 日本円は小数点以下不要。整数管理の方が端数処理の誤りを防げる

**案D: PDF生成にPuppeteer使用**
- 理由: 依存が重く、サーバーレス環境（Vercel）との相性が悪い。react-pdfの方が軽量

## 影響範囲

### DB変更
- `companies` テーブル: `invoice_registration_number` カラム追加
- 新規テーブル3つ: `invoices`, `invoice_items`, `payment_records`
- インデックス追加（company_id, status, invoice_number）
- RLSポリシー設定

### API変更
- 新規エンドポイント: `/api/invoices/...` (6-8ルート)
- 既存エンドポイント: `/api/companies/[id]` の更新（registration_number の保存）

### UI変更
- 新規ページ: 請求書一覧、作成、編集、詳細（4-5ページ）
- 既存ページ: 企業設定画面に登録番号フィールド追加

### 型定義
- `src/types/domain.ts` にインボイス関連の型追加
- `src/types/database.ts` の再生成

## 分割判断

実装ステップ数: 16+、推定変更ファイル数: 20+
→ **分割必須**（7ステップ以上 かつ 7ファイル以上）

## サブタスク分割

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 1 | docs/plans/2026-03-17_task54-1_invoice-db-schema.md | DBスキーマ（マイグレーション + 型定義） | 未着手 |
| 2 | docs/plans/2026-03-17_task54-2_invoice-crud-api.md | 請求書CRUD API | 未着手 |
| 3 | docs/plans/2026-03-17_task54-3_invoice-status-pdf.md | ステータス遷移 + PDF生成 + 入金API | 未着手 |
| 4 | docs/plans/2026-03-17_task54-4_invoice-ui.md | 請求書UI（一覧・作成・詳細・入金管理） | 未着手 |

## リスクとロールバック

| リスク | 影響 | 対策 |
|--------|------|------|
| タスク53（受発注）との整合性 | order_id の型・FK不一致 | nullable TEXT で設計、task53実装時にFK化 |
| PDF生成のVercel制限 | サーバーレス関数のタイムアウト・メモリ | react-pdf使用、フォントサブセット化で軽量化 |
| 消費税計算の誤り | 法的要件未達 | 税率ごとの切り捨て計算をユニットテストで網羅 |
| 請求書番号の重複 | データ整合性破壊 | DB UNIQUE制約 + トランザクション内で採番 |
| 日本語フォントのバンドルサイズ | ビルド・デプロイ遅延 | Noto Sans JPのサブセット化（必要な文字のみ） |

### ロールバック手順

1. **UIの除去**: 請求書ページ・ナビゲーションリンクを削除
2. **APIの除去**: `/api/invoices/` 配下を削除
3. **Storageの除去**: `invoices` バケット内のオブジェクトを全削除後、バケット削除
4. **DBの巻き戻し**: DOWN マイグレーション実行
   - `DROP TABLE payment_records, invoice_items, invoices;`
   - `ALTER TABLE companies DROP COLUMN invoice_registration_number, DROP COLUMN last_invoice_seq;`
5. **型の再生成**: `supabase gen types typescript` で database.ts 再生成、domain.ts から Invoice 関連型を削除
6. **注意**: issued 済みレコードが存在する場合は、データエクスポート（CSV）を先に行ってからロールバック

## テスト計画

### ユニットテスト
- 消費税計算（10%/8%混在、端数切り捨て）
- 請求書番号採番ロジック
- ステータス遷移の妥当性チェック
- 金額集計（明細→合計の整合性）

### 結合テスト
- 請求書CRUD API（作成→取得→更新→削除）
- ステータス遷移API（draft→issued→payment_confirmed）
- PDF生成・ダウンロード
- 入金記録の追加・入金確認

### E2Eテスト（将来）
- 企業設定で登録番号入力 → 請求書作成 → 発行 → PDF確認 → 入金記録 → 入金確認

## 未決事項

1. **タスク53との連携詳細**: orders テーブルのスキーマが未確定。order_id のFK化タイミング
2. **PDF テンプレートのデザイン**: 建設業向けの請求書フォーマット詳細（ロゴ配置、印影等）
3. **請求書のメール/LINE送信**: 将来スコープとして検討（現時点ではPDFダウンロードのみ）
4. **管理者画面での請求書閲覧**: 運営が全企業の請求書を閲覧できるかは要件未定義
5. **インボイス登録番号の外部検証**: 国税庁APIでの登録番号有効性チェック（将来対応）
