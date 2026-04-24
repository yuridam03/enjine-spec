# Task 41-5: 求人掲載・電話番号変更・仮登録制限E2Eテスト

**親Plan**: docs/plans/2026-03-14_task41-e2e-testing.md
**依存**: 41-1（基盤）必須

## 背景/目的

残りのE2Eテスト対象を網羅する:
1. 求人掲載依頼 → 運営承認 → XMLフィード出力検証
2. 電話番号変更 → 再認証フロー
3. 仮登録企業の機能制限テスト

## 非ゴール

- XMLフィードのバリデーション（スキーマ検証は統合テストで実施）
- Stripe決済の実環境テスト
- LINE通知の実送信テスト

## 前提条件・制約

- 求人掲載ステータス: `draft` → `under_review` → `published` / `rejected`
- XMLフィードエンドポイント: `/api/feed/kyujinbox`, `/api/feed/stanby`（公開済み求人を出力）
- 電話番号変更時: `phone_verified` → false、全セッション無効化（ミドルウェアDB確認）
- 仮登録企業（`provisional`）の制限:
  - 案件投稿不可
  - 求人掲載不可
  - 応募不可

## テストファイル構成

```
e2e/job-postings/
├── job-posting-crud.spec.ts   — 求人掲載の作成・編集
├── job-posting-approval.spec.ts — 運営承認・公開
└── xml-feed.spec.ts           — XMLフィード出力検証

e2e/auth/
└── phone-change.spec.ts       — 電話番号変更・再認証

e2e/restrictions/
└── provisional-company.spec.ts — 仮登録企業の機能制限
```

## テストケース詳細

#### job-posting-crud.spec.ts（2ケース）
1. 企業管理者が求人を下書き保存 → 一覧に表示
2. 企業管理者が求人を審査提出 → ステータス `under_review`

#### job-posting-approval.spec.ts（2ケース）
1. 管理者が求人を承認 → `published` + `published_at` 設定
2. 管理者が求人を却下 → `rejected` → 理由入力

#### xml-feed.spec.ts（2ケース）
1. 公開済み求人がある状態で `/api/feed/kyujinbox` にアクセス → XML出力にアイテムが含まれる
2. 公開済み求人がある状態で `/api/feed/stanby` にアクセス → XML出力にアイテムが含まれる

**検証方法**: レスポンスのContent-Typeが `application/xml`、ボディに求人データが含まれること。
XMLパースして以下の必須フィールドの存在を確認:

**求人ボックス（kyujinbox）必須フィールド**:
- `<title>` — 求人タイトル
- `<company_name>` — 企業名
- `<job_location>` — 勤務地
- `<salary>` — 給与
- `<url>` — 求人詳細ページURL
- `<description>` — 仕事内容

**スタンバイ（stanby）必須フィールド**:
- `<title>` — 求人タイトル
- `<company>` — 企業名
- `<location>` — 勤務地
- `<salary>` — 給与情報
- `<link>` — 求人詳細ページURL
- `<description>` — 仕事内容

※ フィールド名はフィード実装に合わせて実装時に確認・調整する。構造ではなく「主要フィールドが空でないこと」を検証。

#### phone-change.spec.ts（3ケース）
1. ユーザーが電話番号変更 → `phone_verified` が false に → `/auth/reverify` にリダイレクト
2. 新しい電話番号でSMS検証完了 → `phone_verified` が true に → ダッシュボードアクセス可
3. 電話番号変更後、旧セッション（別ブラウザコンテキスト）でアクセス → リダイレクト（multi-session invalidation）

**モック戦略**: 電話番号変更APIを呼び出し後、DBから検証コードを取得してブラウザで入力。
Twilio送信はスキップ（テスト環境判定 or DBに直接コード挿入）。

#### provisional-company.spec.ts（3ケース）
1. 仮登録企業ユーザーが案件投稿 → APIエラー（企業承認必須）
2. 仮登録企業ユーザーが求人掲載 → APIエラー（企業承認必須）
3. 仮登録企業ユーザーが応募 → APIエラー（企業承認必須）

## 実装ステップ

1. **e2e/job-postings/job-posting-crud.spec.ts 作成** — 求人CRUD
   - コミットポイント ✓

2. **e2e/job-postings/job-posting-approval.spec.ts 作成** — 求人承認
   - コミットポイント ✓

3. **e2e/job-postings/xml-feed.spec.ts 作成** — XMLフィード検証
   - `page.request.get()` でAPIエンドポイント直接呼び出し
   - XMLパースして要素確認
   - コミットポイント ✓

4. **e2e/auth/phone-change.spec.ts 作成** — 電話番号変更テスト
   - multi-session invalidation の検証（2つのBrowserContext使用）
   - コミットポイント ✓

5. **e2e/restrictions/provisional-company.spec.ts 作成** — 仮登録制限テスト
   - シードデータの provisional 企業（`cmp_SEED...03`）を使用
   - コミットポイント ✓

## リスクとロールバック

| リスク | 対策 |
|--------|------|
| XMLフィードのフォーマット変更 | 構造ではなく必須フィールドの存在のみ検証 |
| 電話番号変更でTwilio呼び出し | DBに検証コード直接挿入で回避 |
| multi-session invalidationのタイミング | ミドルウェアのDB問い合わせは同期的。即時反映 |

**ロールバック**: 新規ファイル追加のみ。

## テスト計画

- 全12ケースがパス
- 求人掲載ライフサイクル（draft → under_review → published）がE2Eで検証済み
- XMLフィードに公開済み求人が出力されることを確認
- 電話番号変更後のmulti-session invalidationがE2Eで検証済み
- 仮登録企業の3つの制限（案件投稿・求人掲載・応募）がE2Eで検証済み
