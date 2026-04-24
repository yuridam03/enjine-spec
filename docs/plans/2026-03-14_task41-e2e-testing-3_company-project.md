# Task 41-3: 企業管理・案件投稿・運営承認E2Eテスト

**親Plan**: docs/plans/2026-03-14_task41-e2e-testing.md
**依存**: 41-1（E2Eテスト基盤）完了後に着手。41-2とは並列可能。

## 背景/目的

企業管理（CRUD、メンバー管理）、案件投稿（作成→下書き→提出）、
運営承認（管理者ダッシュボードから承認/却下）、公開・検索フローをE2Eで検証する。

## 非ゴール

- 企業の本人確認（Stripe Identity）— 41-5で部分的にカバー
- 反社チェック（Stripe Payment）— 41-5で部分的にカバー
- 応募・マッチング（41-4で実施）

## 前提条件・制約

- 管理者ログインは `admin_session_token` cookie。管理者シードデータ: `admin@enjine.local` / `admin123456`
- 案件ステータス遷移: `draft` → `under_review` → `published` / `rejected`
- 企業ステータス: `provisional` → `active`（承認後）
- 仮登録企業（`provisional`）は案件投稿不可

## テストファイル構成

```
e2e/company/
├── company-management.spec.ts  — 企業情報編集・メンバー管理
└── company-approval.spec.ts    — 運営による企業承認フロー

e2e/projects/
├── project-crud.spec.ts        — 案件作成・編集・削除
├── project-approval.spec.ts    — 運営承認・公開フロー
└── project-search.spec.ts      — 公開案件の検索・フィルタ
```

## テストケース詳細

#### company-management.spec.ts（3ケース）
1. 企業管理者が企業情報を編集 → 保存 → 反映確認
2. 企業管理者が招待コードを生成 → コード表示確認
3. 企業管理者がメンバー一覧を確認 → メンバー情報表示

#### company-approval.spec.ts（3ケース）
1. 管理者ダッシュボードで仮登録企業一覧を確認
2. 管理者が企業を承認 → ステータスが `active` に変更 → 通知作成
3. 管理者が企業を却下 → ステータス変更 → 理由入力

#### project-crud.spec.ts（3ケース）
1. 企業管理者が案件を下書き保存 → 下書き一覧に表示
2. 企業管理者が案件を審査提出 → ステータス `under_review`
3. 仮登録企業のユーザーが案件作成を試みる → エラー（企業承認必須）

#### project-approval.spec.ts（3ケース）
1. 管理者ダッシュボードで審査待ち案件一覧を確認（**UI操作**: adminPageで `/admin` にアクセス）
2. 管理者が案件を承認 → `published` + `published_at` 設定 → 検索可能に（**UI操作**: 承認ボタン押下）
3. 管理者が案件を却下 → `rejected` → 理由入力（**UI操作**: 却下ボタン + 理由フォーム入力）

**データセットアップ方式**: テスト前にDBヘルパーで企業（active）+ ユーザー + 案件（under_review）を直接作成。UI操作は管理者の承認/却下操作のみに集中する。

#### project-search.spec.ts（2ケース）
1. 公開案件一覧ページにアクセス → シードデータの案件が表示
2. フィルタ条件（職種・エリア等）で検索 → 結果が絞り込まれる

## 実装ステップ

1. **e2e/company/company-management.spec.ts 作成** — 企業管理テスト
   - コミットポイント ✓

2. **e2e/company/company-approval.spec.ts 作成** — 企業承認テスト
   - 管理者ログインヘルパー使用
   - コミットポイント ✓

3. **e2e/projects/project-crud.spec.ts 作成** — 案件CRUDテスト
   - コミットポイント ✓

4. **e2e/projects/project-approval.spec.ts 作成** — 案件承認テスト
   - 企業作成→案件作成→管理者承認の一連フロー
   - コミットポイント ✓

5. **e2e/projects/project-search.spec.ts 作成** — 検索テスト
   - シードデータの公開案件を使用
   - コミットポイント ✓

## リスクとロールバック

| リスク | 対策 |
|--------|------|
| 管理者UIの変更でセレクタが壊れる | data-testid を優先使用 |
| 案件ステータス遷移の競合（並列テスト） | テストごとに新規案件を作成 |
| 仮登録企業テストがシードデータ依存 | `cmp_SEED...03`（provisional）を使用 or 新規作成 |

**ロールバック**: 新規ファイル追加のみ。

## テスト計画

- 全14ケースがパス
- 企業承認フロー（provisional → active）がE2Eで検証済み
- 案件ライフサイクル（draft → under_review → published/rejected）がE2Eで検証済み
