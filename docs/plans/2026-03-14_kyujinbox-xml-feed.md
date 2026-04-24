# タスク34: 求人ボックスXMLフィード実装

## 背景/目的

求人ボックス（求人検索エンジン）へ公開中の求人情報を連携するためのXMLフィードエンドポイントを実装する。
フィードは求人ボックスのクローラーが定期的に取得し、求人ボックス上に掲載される。
これにより外部からの求職者流入を増やし、プラットフォームの集客力を高める。

**対応要件**: Requirement 16（求人情報の掲載依頼）のうち項目10, 11, 14, 15, 16, 17

## 非ゴール

- スタンバイXMLフィード（タスク35で別途実装）
- 求人掲載依頼のCRUD API・UI（タスク32で実装済み前提）
- 求人審査機能（タスク33で実装済み前提）
- フィードのキャッシュ戦略・CDN設定（タスク42で対応）
- フィード更新の定期監視・アラート（タスク44で対応）

## 関連する過去plan

- `2026-03-12_phase1-foundation.md` — プロジェクト基盤・DB設計
- タスク32, 33 は task.md で完了マークだが、実際のAPI/UIコードは未実装（DBテーブル・型定義のみ存在）

## 前提条件・制約

1. **DBテーブル**: `job_postings` テーブルは存在する（migration 11）。prefix ID `jpst_` 使用
2. **型定義**: `JobPosting` インターフェースが `src/types/domain.ts` に定義済み
3. **タスク32依存**: 求人掲載依頼のCRUD APIは未実装だが、フィード生成はDBから直接読み取るため、テーブルにデータがあれば動作する。テスト時はモックデータで検証可能
4. **求人ボックスXML仕様**: 独自XML形式（RSS/Atomではない）
5. **公開エンドポイント**: フィードは認証不要（クローラーがアクセスするため）
6. **prefix ID移行済み**: 全テーブルでprefix付きID使用
7. **RLS**: `job_postings_select` ポリシーは `status = 'published'` で公開SELECT可。ただしフィード生成は `createAdminClient()`（service role）でRLSをバイパスする
8. **Middleware**: `src/middleware.ts` の matcher は全パスを対象とするが、`/feed/` は `PROTECTED_ROUTES` に含まれないため認証チェックなしで通過する。変更不要

## 設計方針

### 採用案: Next.js App Router の Route Handler でXML生成

**構成:**
- `src/app/feed/kyujinbox.xml/route.ts` — Route Handler（GET）
- `src/lib/feed/kyujinbox.ts` — XML生成ロジック・DB取得
- `src/__tests__/unit/feed/kyujinbox-feed.test.ts` — テスト

**理由:**
- Next.js App Router は `app/sitemap.xml/route.ts` パターンを公式サポートしており、同様に `feed/kyujinbox.xml/route.ts` でクリーンなURL `/feed/kyujinbox.xml` を実現可能
- XMLは構造がシンプルなため、ライブラリ不要でテンプレートリテラルによる文字列生成で十分
- 認証不要の公開エンドポイントなので、middleware のauth処理をスキップ可能

### 見送った案

1. **xmlbuilder2 等のXMLライブラリ導入**
   - フィードのXML構造はフラット（ネストが浅い）でエスケープ対象も限定的
   - 依存ライブラリ追加のコストに見合わない
   - ただしXMLエスケープ関数（`&`, `<`, `>`, `"`, `'`）は自前で実装する

2. **APIルート (`/api/feed/kyujinbox`) + next.config rewrite**
   - 追加設定が必要で複雑。App Router のフォルダ名ドット対応で十分

3. **静的ファイル生成（ISR/SSG）**
   - 求人の更新頻度を考えるとリアルタイムDBクエリが適切
   - キャッシュはタスク42で別途対応

## 影響範囲

### 新規作成ファイル（3ファイル）
| ファイル | 役割 |
|---|---|
| `src/app/feed/kyujinbox.xml/route.ts` | GETエンドポイント。XML Response返却 |
| `src/lib/feed/kyujinbox.ts` | DB取得、XML文字列生成、XMLエスケープ |
| `src/__tests__/unit/feed/kyujinbox-feed.test.ts` | フィード生成のユニットテスト |

### 既存ファイル変更: なし

### DB変更: なし

## DBカラム → XML要素 マッピング表

| XML要素 | DBカラム（job_postings） | DBカラム（companies） | 必須/推奨 | NULL時の扱い |
|---|---|---|---|---|
| `<url>` | `id` → URL生成 | — | 必須 | 不可（PKなので常に存在） |
| `<title>` | `title` | — | 必須 | 不可（NOT NULL） |
| `<company>` | — | `name`（`company_id` でJOIN） | 必須 | 企業欠損時はレコード除外 |
| `<description>` | `description` | — | 必須 | 不可（NOT NULL） |
| `<postDate>` | `published_at` | — | 必須 | `created_at` にフォールバック |
| `<referenceNumber>` | `reference_number` | — | 必須 | 不可（NOT NULL） |
| `<jobType>` | `job_type` → 日本語マッピング | — | 推奨 | 未知値は要素省略 |
| `<salary>` | `salary` | — | 推奨 | 不可（NOT NULL） |
| `<state>` | `state` | — | 推奨 | 不可（NOT NULL） |
| `<city>` | `city` | — | 推奨 | 不可（NOT NULL） |
| `<station>` | `station` | — | 推奨 | NULLなら要素省略 |
| `<experience>` | `requirements` | — | 推奨 | NULLなら要素省略 |
| `<workingHours>` | `working_hours` | — | 推奨 | 不可（NOT NULL） |
| `<imageUrls>/<imageUrl>` | `image_urls` | — | 推奨 | 空配列なら`<imageUrls>`要素自体を省略 |
| `<benefits>` | `benefits` | — | 推奨 | 不可（NOT NULL） |
| `<insurance>` | `insurance` | — | 推奨 | 不可（NOT NULL） |

### JOINキー
- `job_postings.company_id` → `companies.id`（INNER JOIN: 企業が存在しない求人は除外）

### 企業ステータスフィルタ
- `companies.status = 'active'` のみ対象。企業が `provisional` や `suspended` の場合はフィードから除外

## 日時フォーマット

| XML要素 | 値の算出 | フォーマット | タイムゾーン |
|---|---|---|---|
| `<lastBuildDate>` | クエリ実行時の現在時刻 | ISO 8601（`YYYY-MM-DDTHH:mm:ss+09:00`） | JST（+09:00） |
| `<postDate>` | `published_at`（NULLなら`created_at`） | `YYYY-MM-DD` | — |

## テキストフィールドの処理

- `description`, `benefits`, `requirements` 等のテキストフィールドにHTMLタグが含まれる可能性がある
- **方針**: HTMLタグを除去（strip）してプレーンテキスト化した上でXMLエスケープする
- HTMLストリップは正規表現ベースの簡易実装（`/<[^>]*>/g` で除去）で十分
- 制御文字（`\x00`-`\x08`, `\x0B`, `\x0C`, `\x0E`-`\x1F`）はXMLで不正なため除去する

## 実装ステップ

### Step 1: XMLフィード生成ロジック (`src/lib/feed/kyujinbox.ts`)
**コミットポイント: Step 1完了後**

- XMLエスケープユーティリティ関数（`&`, `<`, `>`, `"`, `'` のエスケープ）
- HTMLタグ除去ユーティリティ関数
- XML不正制御文字除去ユーティリティ関数
- `jobType` マッピング関数:
  - `full_time` → `正社員`
  - `contract` → `契約社員`
  - `dispatch` → `派遣社員`
  - `part_time` → `パート・アルバイト`
  - `freelance` → `業務委託`
  - 未知値 / NULL → 要素省略（`undefined` 返却）
- `generateKyujinBoxFeed()` 関数:
  1. `createAdminClient()` でSupabase service roleクライアント取得（RLSバイパス）
  2. `job_postings` テーブルから `status = 'published'` のレコードを取得
  3. `companies` テーブルと `company_id` → `id` でINNER JOIN、`companies.status = 'active'` のみ
  4. NULL `<station>`, NULL `<experience>`, 空 `<imageUrls>` は要素省略
  5. XML文字列を生成して返却

- XML構造（求人ボックス仕様準拠）:
```xml
<?xml version="1.0" encoding="UTF-8"?>
<jobs>
  <publisher>エンジン</publisher>
  <publisherUrl>https://enjine.app</publisherUrl>
  <lastBuildDate>2026-03-14T12:00:00+09:00</lastBuildDate>
  <job>
    <url>https://enjine.app/job-postings/jpst_xxxx</url>
    <title>求人タイトル</title>
    <company>企業名</company>
    <description>仕事内容（プレーンテキスト）</description>
    <postDate>2026-03-01</postDate>
    <referenceNumber>REF-000001</referenceNumber>
    <!-- 推奨項目 -->
    <jobType>正社員</jobType>
    <salary>月給300,000円</salary>
    <state>東京都</state>
    <city>渋谷区</city>
    <station>渋谷駅</station>
    <experience>要件テキスト</experience>
    <workingHours>9:00〜18:00</workingHours>
    <imageUrls>
      <imageUrl>https://...</imageUrl>
    </imageUrls>
    <benefits>福利厚生テキスト</benefits>
    <insurance>加入保険テキスト</insurance>
  </job>
</jobs>
```

### Step 2: Route Handler (`src/app/feed/kyujinbox.xml/route.ts`)
**コミットポイント: Step 2完了後**

- `GET` ハンドラ実装（認証不要）
- `generateKyujinBoxFeed()` を呼び出し
- レスポンスヘッダ設定:
  - `Content-Type: application/xml; charset=utf-8`
  - `Cache-Control: public, max-age=3600, s-maxage=3600` （1時間キャッシュ）
- GZIP対応: Next.js/Vercel は `Accept-Encoding: gzip` に対して自動的にGZIP圧縮を行う。追加実装は不要
- エラーハンドリング: DB取得失敗時は500レスポンス（XML形式のエラーメッセージ）
- Middleware確認: `/feed/kyujinbox.xml` は `PROTECTED_ROUTES` に含まれないため認証チェックなしで通過。変更不要

### Step 3: ユニットテスト (`src/__tests__/unit/feed/kyujinbox-feed.test.ts`)
**コミットポイント: Step 3完了後**

テストケース:
1. **正常系: 公開中求人のXML生成**
   - 必須項目（publisher, publisherUrl, lastBuildDate, url, title, company, description, postDate, referenceNumber）が全て含まれること
   - 推奨項目（jobType, salary, state, city等）が含まれること
2. **公開中求人のみ出力**
   - status が draft, under_review, rejected, closed の求人は出力されないこと
3. **企業ステータスフィルタ**
   - `companies.status` が `provisional` や `suspended` の企業の求人は除外されること
4. **空フィード**
   - 公開中求人が0件の場合、`<jobs>` ルート要素のみのvalidなXMLが返ること
5. **XMLエスケープ**
   - `&`, `<`, `>`, `"`, `'` を含むテキストが正しくエスケープされること
6. **HTMLタグ除去**
   - description等にHTMLタグが含まれる場合、タグが除去されプレーンテキストになること
7. **XML不正制御文字除去**
   - 制御文字が含まれるテキストから不正文字が除去されること
8. **jobType マッピング**
   - 各DB値が日本語表記に正しく変換されること
   - 未知のjobType値の場合、`<jobType>` 要素が省略されること
9. **UTF-8エンコーディング**
   - XML宣言に `encoding="UTF-8"` が含まれること
10. **NULL/空フィールドの省略**
    - `station` が null → `<station>` 省略
    - `requirements` が null → `<experience>` 省略
    - `image_urls` が空配列 → `<imageUrls>` 省略
11. **postDate のフォールバック**
    - `published_at` が null の場合、`created_at` が `YYYY-MM-DD` 形式で出力されること
12. **企業欠損時の除外**
    - company_id に対応する企業が存在しない求人がフィードから除外されること

### Step 4: セルフレビュー & lint/type-check
**コミットポイント: 最終コミット**

- `npm run lint` 通過
- `npm run type-check` 通過（`tsc --noEmit`）
- テスト全通過
- diff 確認（デバッグコード残存なし、スコープ内の変更のみ）

## リスクとロールバック

| リスク | 影響 | 対策 |
|---|---|---|
| タスク32（求人CRUD API）が未実装 | テスト時にDB上にデータがない | テストはモックデータで実施。実際のデータ投入はタスク32完了後 |
| 求人ボックスのXML仕様変更 | フィードが読み込めなくなる | XML構造をlib層に分離しているため、変更は `kyujinbox.ts` のみで完結 |
| 大量の公開求人によるレスポンス遅延 | タイムアウト・メモリ増大 | Cache-Controlで緩和。全件取得（SELECT）の上限は当面不要（初期は数十〜数百件想定）。将来の増加時はストリーミング or ページネーション対応 |
| XMLエスケープ漏れ | 不正なXML出力 | テストケースで主要な特殊文字・HTMLタグ・制御文字をカバー |
| HTMLタグ混入 | 求人ボックス側で表示崩れ | HTMLストリップ処理で除去 |

**ロールバック手順:** フィード関連ファイル3つを削除するのみ。既存コードへの変更はないため安全。

## テスト計画

- **ユニットテスト**: XML生成関数の入出力検証（Step 3で詳述）
- **手動確認**: `curl http://localhost:3000/feed/kyujinbox.xml` でXML取得確認
- **GZIP確認**: `curl -H "Accept-Encoding: gzip" http://localhost:3000/feed/kyujinbox.xml --compressed` でGZIP応答確認
- **XMLバリデーション**: 生成されたXMLが well-formed であることを確認（`xmllint --noout` 等で検証推奨）

## 未決事項

1. **publisher名・publisherUrl**: `エンジン` / `https://enjine.app` を仮値として使用。正式値は運営に確認が必要。環境変数化も検討
2. **求人詳細ページURL**: `/job-postings/{id}` を仮値として使用。公開サイト（タスク36-39）の実装に依存
3. **referenceNumber の表示形式**: DB値（`reference_number` カラム）をそのまま使用する。整形は不要（求人作成時に自動採番済み）
4. **imageUrls のベースURL**: Supabase Storageの公開URLをそのまま使用する想定

## codex-delegate レビュー結果（2026-03-14）

### Verdict: NEEDS WORK → 修正済み

### 対応した指摘事項:
- RLS/service roleの方針明記 → 前提条件に追加
- DBカラム→XML要素のマッピング表追加
- lastBuildDate/postDateの算出根拠・フォーマット明記
- JOINキーとcompany欠損時の扱い明記（INNER JOINで除外）
- jobType未知/NULL時の扱い明記（要素省略）
- HTML/制御文字の処理方針追加
- imageUrls NULL/空配列の扱い明記
- 企業ステータスフィルタ（active企業のみ）追加
- middleware確認結果を前提条件に追加
- テストケースに企業ステータス・HTML除去・制御文字・postDateフォールバック等を追加
