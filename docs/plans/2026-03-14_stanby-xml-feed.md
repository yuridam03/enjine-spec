# Task 35: スタンバイXMLフィード実装

## 背景/目的

公開中の求人情報からスタンバイ連携用のXMLフィードを自動生成する。
スタンバイが定期的にクロールできるエンドポイント `/feed/stanby.xml` を提供し、
求人情報の外部連携による集客チャネルを確立する。

## 非ゴール

- 求人掲載依頼機能（タスク32）の実装 — 既にDB・型定義は完了済み
- 求人ボックスXMLフィード（タスク34）の実装 — 別タスク
- フィードの自動更新スケジューラー — design.md では「求人公開/更新/終了時に再生成」だが、本タスクではエンドポイントアクセス時にリアルタイム生成する方式を採用（キャッシュ戦略はタスク42で対応）
- 管理画面でのフィードプレビュー機能

## 関連する過去plan

- `docs/plans/2026-03-13_task15-project-crud-api.md` — API route パターン参照
- タスク34（求人ボックスXMLフィード）— 未実装だが同種の機能。共通XML utility を本タスクで作成し、タスク34でも再利用可能にする

## 前提条件・制約

- **タスク32依存**: `job_postings` テーブルは migration 済み（`20260312000011`）。型定義（`src/types/domain.ts`）も完了。ただし求人CRUD APIは未実装のため、テストではデータ引数渡しの純関数で検証する
- **prefix ID移行済み**: `job_postings.id` は `jpst_` prefix 形式（`jpst_[A-Za-z0-9]{22}`）
- **companies テーブル join**: 企業名（`<company>`）・住所（`<companyaddress>`）取得のため `companies` テーブルとの JOIN が必要
- **スタンバイ仕様**: requirements.md Requirement 16 AC13 に定義された必須15項目 + 推奨・任意項目
- **DBアクセス**: 公開エンドポイント（認証不要）のため、`createAdminClient()`（service role）を使用してRLSをバイパスする。既存パターン: `src/lib/supabase/admin.ts`

### スタンバイXMLフィード仕様

**XMLルート構造:**
```xml
<?xml version="1.0" encoding="UTF-8"?>
<jobs>
  <job>
    <url>...</url>
    <referencenumber>...</referencenumber>
    <!-- ... 他の要素 ... -->
  </job>
  <!-- 公開中の求人ごとに <job> を繰り返す -->
</jobs>
```

**必須15項目:**
| 要素名 | DB カラム | 備考 |
|--------|-----------|------|
| `<url>` | 生成（求人詳細ページURL） | `{BASE_URL}/jobs/{reference_number}` |
| `<referencenumber>` | `reference_number` | 作成時に自動採番、以降変更不可 |
| `<title>` | `title` | **35文字以内に制御**（JavaScript の `.length` = UTF-16コードユニット基準。サロゲートペア含む絵文字は2カウント） |
| `<company>` | `companies.name` (JOIN) | |
| `<state>` | `state` | 都道府県 |
| `<city>` | `city` | 市区町村 |
| `<description>` | `description` | CDATA セクションでラップ（`]]>` が含まれる場合は分割: `]]]]><![CDATA[>`） |
| `<salary>` | `salary` | **給与区分+金額+円** フォーマット検証 |
| `<jobtype>` | `job_type` | 雇用形態（日本語マッピング後） |
| `<benefits>` | `benefits` | 福利厚生 |
| `<insurance>` | `insurance` | 加入保険 |
| `<preventsmoke>` | `prevent_smoke` | 受動喫煙防止措置 |
| `<timeshift>` | `working_hours` | 勤務時間 |
| `<holiday>` | `holiday` | 休日 |
| `<contractperiod>` | `contract_period` | 契約期間 |

**推奨項目（値が存在する場合のみ出力）:**
| 要素名 | DB カラム |
|--------|-----------|
| `<education>` | `education` |
| `<station>` | `station` |
| `<imageurls>` | `image_urls` (配列 → カンマ区切り文字列。空配列の場合は要素自体を省略) |
| `<companyaddress>` | `companies.address` (JOIN) |

**任意項目（値が存在する場合のみ出力）:**
| 要素名 | DB カラム |
|--------|-----------|
| `<trialperiod>` | `trial_period` |
| `<businesscontents>` | `business_contents` |
| `<jobinformation>` | `job_information` |
| `<expdate>` | `expires_at` (ISO 8601 形式: `YYYY-MM-DD`) |

未対応（DBに該当データなし）: `<store>`, `<trafficaccess>`, `<category>`, `<applyurl>`

## 設計方針

### 採用案: Next.js Route Handler でリアルタイム XML 生成

**構成:**
```
src/
  app/
    feed/
      stanby.xml/
        route.ts          # GET handler — DBフェッチ → 純関数呼び出し → XML レスポンス
  lib/
    feed/
      xml-utils.ts        # 共通 XML ユーティリティ（escapeXml, wrapCdata 等）
      stanby-generator.ts # スタンバイ固有のフィード生成ロジック（純関数）
```

**理由:**
- Next.js App Router の Route Handler を使い `/feed/stanby.xml` でアクセス可能にする
- 既存の API route パターン（`src/app/api/`）とは別に `src/app/feed/` に配置（フィードは公開エンドポイントで認証不要）
- リアルタイム生成方式を採用し、常に最新の公開求人を返す
- XML ユーティリティは `src/lib/feed/xml-utils.ts` に分離し、タスク34（求人ボックス）でも再利用可能にする

### アーキテクチャ: DBアクセスとXML生成の分離

- `generateStanbyFeed(jobs: StanbyJobData[], baseUrl: string): string` — **純関数**。DBアクセスなし。データ配列を受け取り XML 文字列を返す
- Route handler (`route.ts`) が DB クエリを実行し、結果を `generateStanbyFeed()` に渡す
- **テスト容易性**: 純関数のためモックデータで直接テスト可能。DB依存なし

### 見送った案: 静的ファイル生成 + cron 更新

- 求人の公開/更新/終了のたびに静的XMLファイルを再生成する方式
- **見送り理由**: 求人CRUD API（タスク32）が未実装のため、更新トリガーの実装が困難。リアルタイム生成で十分なパフォーマンスが見込め、キャッシュ最適化はタスク42で対応する

### XML 生成方式: テンプレートリテラル + エスケープ関数

- 外部XMLライブラリは追加しない（依存を増やさない）
- `escapeXml()` 関数で `&`, `<`, `>`, `"`, `'` をエスケープ
- `description` は CDATA セクションでラップ（長文テキストのエスケープ漏れ防止）
- `wrapCdata(text)` で `]]>` の安全な分割処理も行う
- テンプレートリテラルで XML 構造を構築

### title 35文字制御

- DB に格納されている `title` が35文字を超える場合、フィード出力時に先頭35文字に切り詰める（末尾に `…` は付けない — フィード仕様に準拠）
- 文字数カウントは JavaScript の `String.length`（UTF-16コードユニット基準）
- DB 側のデータは変更しない（フィード生成時のみの制御）

### salary フォーマット検証

- `salary` フィールドが「給与区分+金額+円」形式であることをフィード生成時にログ警告する
- 形式不正でもフィード出力は行う（データ欠損よりも出力を優先）
- 正規表現: `/^(年収|月給|時給|日給).+円$/`
- salary が空文字列の場合もそのまま出力（必須項目のため空タグは出さない — DB制約で NOT NULL）

### 必須項目が不正/欠損の場合の挙動

- `job_postings` テーブルの必須カラムは全て `NOT NULL` 制約あり。`companies.name` / `companies.address` も `NOT NULL`
- したがって JOIN 結果で必須フィールドが NULL になることは DB制約上ありえない
- 万が一 NULL が返った場合: その求人の `<job>` 要素全体をスキップし、`console.warn` でログ出力する

### GZIP 対応

- `Accept-Encoding: gzip` ヘッダーがある場合、レスポンスを GZIP 圧縮して返す
- Next.js / Vercel のデフォルト圧縮機能に委譲する（明示的な圧縮コードは不要）

### UTF-8 エンコーディング

- XML 宣言で `<?xml version="1.0" encoding="UTF-8"?>` を指定
- Content-Type ヘッダーで `application/xml; charset=utf-8` を返す

### キャッシュ戦略

- Route handler で `export const dynamic = 'force-dynamic'` を指定（常に最新データ取得）
- レスポンスヘッダーに `Cache-Control: public, s-maxage=3600, stale-while-revalidate=600` を設定
- CDN/Vercel Edge でキャッシュし、1時間ごとに再検証。stale-while-revalidate で即応答
- タスク42でさらなる最適化を検討

### jobType マッピング

DB の `job_type` 値（`full_time`, `contract` 等）をスタンバイ向けの日本語表記に変換:
| DB値 | スタンバイ出力 |
|------|---------------|
| `full_time` | 正社員 |
| `contract` | 契約社員 |
| `dispatch` | 派遣社員 |
| `part_time` | パート・アルバイト |
| `freelance` | 業務委託 |

想定外の値が来た場合: DB の元値をそのまま出力し、`console.warn` でログ出力する

### BASE_URL

- 環境変数 `NEXT_PUBLIC_SUPABASE_URL` は存在するが、アプリ URL 用ではない
- 新たに `NEXT_PUBLIC_APP_URL` 環境変数を使用する（例: `https://enjine.app`）
- 未設定時のフォールバック: `http://localhost:3000`

## 影響範囲

- **新規ファイル（4件）:**
  - `src/app/feed/stanby.xml/route.ts`
  - `src/lib/feed/xml-utils.ts`
  - `src/lib/feed/stanby-generator.ts`
  - `src/__tests__/unit/feed/stanby-feed.test.ts`
- **既存ファイル変更: なし**
- **DB変更: なし**

## 実装ステップ

### Step 1: 共通 XML ユーティリティ作成
- `src/lib/feed/xml-utils.ts` に以下を実装:
  - `escapeXml(text: string): string` — `&`, `<`, `>`, `"`, `'` のエスケープ
  - `wrapCdata(text: string): string` — CDATA セクションでラップ（`]]>` の安全分割含む）
  - `wrapTag(name: string, value: string | null, useCdata?: boolean): string` — null の場合は空文字列を返す（タグ自体を省略）
- **コミットポイント**

### Step 2: スタンバイフィード生成ロジック
- `src/lib/feed/stanby-generator.ts` に以下を実装:
  - `StanbyJobData` インターフェース定義（route handler から渡されるデータ型）
  - `truncateTitle(title: string, maxLength: number): string` — 35文字切り詰め
  - `mapJobType(jobType: string): string` — 日本語マッピング（想定外値は元値保持 + warn）
  - `validateSalaryFormat(salary: string): boolean` — 正規表現チェック（warn のみ）
  - `generateStanbyFeed(jobs: StanbyJobData[], baseUrl: string): string` — **純関数**。完全な XML 文字列を返す
- DBクエリ仕様（route handler で実行）:
  ```sql
  SELECT jp.id, jp.reference_number, jp.title, jp.description,
         jp.state, jp.city, jp.station, jp.salary, jp.job_type,
         jp.benefits, jp.insurance, jp.prevent_smoke, jp.working_hours,
         jp.holiday, jp.contract_period, jp.education, jp.trial_period,
         jp.business_contents, jp.job_information, jp.image_urls,
         jp.expires_at,
         c.name AS company_name, c.address AS company_address
  FROM job_postings jp
  INNER JOIN companies c ON jp.company_id = c.id
  WHERE jp.status = 'published'
    AND (jp.expires_at IS NULL OR jp.expires_at > NOW())
  ORDER BY jp.published_at DESC
  ```
- **コミットポイント**

### Step 3: フィードエンドポイント作成
- `src/app/feed/stanby.xml/route.ts` に GET handler 実装
- `export const dynamic = 'force-dynamic'`
- `createAdminClient()` で DB クエリ実行（service role で RLS バイパス）
- `generateStanbyFeed()` を呼び出し、XML 文字列を取得
- レスポンスヘッダー:
  - `Content-Type: application/xml; charset=utf-8`
  - `Cache-Control: public, s-maxage=3600, stale-while-revalidate=600`
- **コミットポイント**

### Step 4: テスト作成
- `src/__tests__/unit/feed/stanby-feed.test.ts`（純関数のため DB モック不要）
- テストケース:
  - `escapeXml()` — 特殊文字5種のエスケープ
  - `wrapCdata()` — 通常テキスト、`]]>` を含むテキスト
  - `truncateTitle()` — 境界値テスト（34, 35, 36文字）、空文字列
  - `mapJobType()` — 全5パターン + 想定外値
  - `validateSalaryFormat()` — 正規表現マッチ/不一致（「月給300000円」OK、「300000」NG）
  - `generateStanbyFeed()`:
    - 正常データで必須15要素の存在確認
    - 推奨・任意項目の null 時の省略確認
    - 空配列で有効な空フィード XML 生成
    - `image_urls` 空配列時の `<imageurls>` 省略
    - `expires_at` の ISO 8601 日付フォーマット
  - XML well-formed チェック（DOMParser でパース可能か）
- **コミットポイント**

### Step 5: セルフレビュー & 最終確認
- lint / type-check 通過確認
- テスト全通過確認
- diff 通読
- codex-delegate code-reviewer 実行

## リスクとロールバック

| リスク | 影響 | 対策 |
|--------|------|------|
| 求人CRUD API（タスク32）未実装のため本番データなし | フィードが空で返る | 空フィードでも有効なXMLを返す。テストは純関数にモックデータ渡しで検証 |
| title 35文字制御でデータ損失 | 求人タイトルが不完全に | DB データは変更しない。フィード出力時のみ切り詰め |
| salary フォーマット不正 | スタンバイ側で取り込みエラー | ログ警告のみ。出力は継続（データ欠損防止優先） |
| 大量求人時のレスポンス遅延 | タイムアウト | 現段階では問題なし。タスク42でキャッシュ戦略を実装 |
| NEXT_PUBLIC_APP_URL 未設定 | URL が localhost になる | フォールバック値を設定。デプロイ時に環境変数必須 |

**ロールバック:** Route handler ファイルを削除するだけで機能無効化可能。DB変更なし。

## テスト計画

- **単体テスト（Vitest）:**
  - `escapeXml()` — 特殊文字（`&`, `<`, `>`, `"`, `'`）のエスケープ
  - `wrapCdata()` — 通常テキスト、`]]>` 含有テキストの安全分割
  - `truncateTitle()` — 35文字以内の切り詰め（境界値: 34, 35, 36文字、空文字列）
  - `mapJobType()` — 全5パターンの日本語マッピング + 想定外値
  - `validateSalaryFormat()` — 正規表現マッチ/不一致
  - `generateStanbyFeed()` — 完全な XML 出力の構造検証（純関数テスト）
  - 空リスト時の有効 XML 生成
  - 推奨・任意項目の null 時の省略確認

- **XMLバリデーション:**
  - Well-formed XML チェック（DOMParser でパース。外部ライブラリ不要 — jsdom は vitest 環境で利用可能）
  - 必須15要素の存在確認
  - UTF-8 宣言の確認

## 未決事項

- `<imageurls>` の出力形式: カンマ区切り文字列 or 複数 `<imageurl>` 要素 — スタンバイ仕様書の確認が必要（暫定: カンマ区切り）

## codex-delegate レビュー対応

### レビュー結果: NEEDS WORK → 修正済み

| 指摘 | 対応 |
|------|------|
| XMLルート構造の定義不足 | `<jobs><job>...</job></jobs>` 構造を明示。XML宣言も記載 |
| DBアクセス方式の未決定 | `createAdminClient()` (service role) 使用を明記 |
| 必須項目 NULL 時の挙動 | DB の NOT NULL 制約を確認済み。万が一の NULL は job スキップ + warn |
| 日付フォーマット未定 | `<expdate>` は ISO 8601 (`YYYY-MM-DD`) に決定 |
| テストのDB依存 | `generateStanbyFeed()` を純関数化。データ引数渡しでテスト |
| クエリ詳細の曖昧さ | SELECT カラム・WHERE 条件・ORDER BY を SQL で明示 |
| キャッシュ戦略の曖昧さ | `dynamic = 'force-dynamic'` + `Cache-Control` ヘッダーを明示 |
| XML検証方法 | DOMParser（jsdom経由）でパース検証。外部ライブラリ追加なし |
| title 文字カウント基準 | UTF-16 コードユニット（`String.length`）と明記 |
| job_type 想定外値 | 元値保持 + `console.warn` |
| image_urls 空配列 | `<imageurls>` 要素自体を省略 |
| description の `]]>` | CDATA 分割処理 (`wrapCdata`) を追加 |
| expires_at フィルタ | WHERE 条件に `expires_at IS NULL OR expires_at > NOW()` を追加 |
