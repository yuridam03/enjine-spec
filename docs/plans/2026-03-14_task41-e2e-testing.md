# Task 41: E2Eテスト整備

## 背景/目的

Enjineアプリは認証（LINE + SMS）→ 企業登録 → 案件投稿 → 承認 → 応募 → マッチング → メッセージという複雑なビジネスフローを持つ。
現在、単体テスト83件・統合テスト29件が存在するが、E2Eテストはスモークテスト1件（ホームページ読み込み確認）のみ。
ユーザー視点でのエンドツーエンド検証が欠落しており、リグレッションリスクが高い。

本タスクでは Playwright を活用し、主要ビジネスフローを網羅する E2E テストスイートを構築する。

## 非ゴール

- パフォーマンステスト・負荷テスト
- ビジュアルリグレッションテスト（スクリーンショット差分比較）
- 外部サービスの実環境テスト（LINE/Twilio/Stripe は全てモック）
- モバイルネイティブアプリのテスト
- CI/CD パイプライン構築（別タスクで扱う）

## 関連する過去plan

- `docs/plans/2026-03-12_line-login.md` — LINE認証フロー設計
- `docs/plans/2026-03-13_task5-sms-auth.md` — SMS認証設計
- `docs/plans/2026-03-13_task6-phone-change-reauth.md` — 電話番号変更・再認証
- `docs/plans/2026-03-13_task7-initial-registration-flow.md` — 初期登録フロー
- `docs/plans/2026-03-13_task8-company-crud-api.md` — 企業CRUD
- `docs/plans/2026-03-13_task15-project-crud-api.md` — 案件CRUD
- `docs/plans/2026-03-13_task19-application-feature.md` — 応募機能
- `docs/plans/2026-03-13_task20-application-management-matching.md` — マッチング
- `docs/plans/2026-03-13_task21-messaging.md` — メッセージング
- `docs/plans/2026-03-13_task24-admin-dashboard.md` — 管理画面
- `docs/plans/2026-03-13_task25-company-approval.md` — 企業承認
- `docs/plans/2026-03-13_task26-project-review.md` — 案件審査
- `docs/plans/2026-03-13_stripe-prefix-id.md` — prefix ID移行（全テーブル完了）
- `docs/plans/2026-03-14_job-posting-1_api-backend.md` — 求人掲載API
- `docs/plans/2026-03-14_kyujinbox-xml-feed.md` — XMLフィード

## 前提条件・制約

1. **テスト基盤**: Playwright v1.58.2 がインストール済み。`playwright.config.ts` にChromium + Mobile Chrome設定あり
2. **認証方式**: カスタムJWT（`enjine_session` cookie）+ Supabase DB。Supabase Auth は不使用
3. **外部サービス**: LINE OAuth, Twilio SMS, Stripe（Identity/Payment）— E2Eではモック必須
4. **DB**: ローカル Supabase（port 54331）。`supabase db reset` でシード投入可能
5. **ID形式**: Stripe風 prefix ID（`cmp_`, `usr_`, `prj_` 等）。シードデータは `{prefix}_SEED{018d}` 形式
6. **管理者**: 別JWT（`admin_session_token`）、別ログイン画面（`/admin/login`）
7. **シードデータ**: 企業3社（active×2, provisional×1）、ユーザー5名、案件2件、管理者1名

## 設計方針

### 採用案: API-first E2E + ブラウザ検証のハイブリッド

**方針**: 認証・データセットアップは API 直接呼び出し（高速・安定）、ユーザー操作の検証はブラウザ操作で行う。

**理由**:
- LINE OAuth のブラウザフローはモック困難（外部リダイレクト）。JWT直接発行で回避
- SMS認証もTwilio依存。API モックで検証コードを制御
- データセットアップを毎回ブラウザ操作すると遅い（1フロー5分以上）
- ブラウザ検証は「ユーザーが実際に操作する画面」に集中させる

**認証ヘルパー戦略**:
1. `signJWT()` を直接使い、任意のユーザー状態のJWTを生成
2. `page.context().addCookies()` でJWTをセット
3. テストごとに異なるユーザー状態（未認証/SMS未検証/企業未所属/完全登録済み）を即座に再現

**外部サービスモック戦略**:
- LINE: テスト用にJWT直接発行。LINE OAuth フローはスキップ
- Twilio: SMS送信APIをモック。検証コードはDB直接参照で取得
- Stripe: Checkout/Identity セッション作成をモック。Webhook はテスト用エンドポイントで模擬

### 見送った案

1. **全フローブラウザ操作**: LINE外部リダイレクトのモックが複雑、実行時間が長い
2. **MSW (Mock Service Worker)**: ブラウザ側モックだがサーバーサイドAPI Routesには効かない
3. **Cypress**: 既にPlaywrightが導入済み。移行コスト不要

## 影響範囲

- `e2e/` ディレクトリ: テストファイル追加
- `e2e/helpers/`: 認証・データセットアップヘルパー
- `e2e/fixtures/`: Playwright カスタムフィクスチャ
- `playwright.config.ts`: タイムアウト・プロジェクト設定の調整
- `package.json`: E2Eテスト用スクリプト追加の可能性
- **既存コードへの変更なし**（テスト追加のみ）

## サブタスク分割

実装ステップが多く（推定20+ステップ、30+ファイル）、サブタスクに分割する。

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 1 | docs/plans/2026-03-14_task41-e2e-testing-1_infrastructure.md | E2Eテスト基盤（ヘルパー、フィクスチャ、モック戦略、Playwright設定） | 未着手 |
| 2 | docs/plans/2026-03-14_task41-e2e-testing-2_auth-flow.md | 認証フローE2E（LINE→SMS→企業登録/参加、ミドルウェアガード） | 未着手 |
| 3 | docs/plans/2026-03-14_task41-e2e-testing-3_company-project.md | 企業管理・案件投稿・運営承認・公開フロー | 未着手 |
| 4 | docs/plans/2026-03-14_task41-e2e-testing-4_application-matching-messaging.md | 応募→マッチング→メッセージング・レビュー | 未着手 |
| 5 | docs/plans/2026-03-14_task41-e2e-testing-5_job-phone-provisional.md | 求人掲載・XMLフィード・電話番号変更・仮登録制限 | 未着手 |

## リスクとロールバック

| リスク | 対策 |
|--------|------|
| ローカルSupabase起動が不安定 | テスト前にヘルスチェック。CI環境ではdocker-compose管理 |
| シードデータ依存でテストが脆い | テストごとにデータ作成。シード依存は初期状態のみ |
| JWT直接発行がプロダクションと乖離 | 統合テストでJWT検証済み。E2Eは画面操作に集中 |
| テスト実行時間が長い | 並列実行（`fullyParallel: true`）。テストごとにDB分離不要（読み書き分離で対応） |

**ロールバック**: E2Eテストは新規ファイル追加のみ。既存コードに変更なし。削除するだけで元に戻る。

## テスト計画

### カバレッジ目標

| フロー | テストケース数（目安） |
|--------|----------------------|
| 認証（LINE→SMS→登録） | 8-10 |
| 企業管理・承認 | 6-8 |
| 案件投稿・承認・公開 | 6-8 |
| 検索・応募・マッチング | 6-8 |
| メッセージング | 4-6 |
| 求人掲載・XMLフィード | 4-6 |
| 電話番号変更・再認証 | 3-4 |
| 仮登録企業の制限 | 3-4 |
| **合計** | **40-54** |

### 実行方法

```bash
# ローカル実行
npx supabase start
npm run dev
npm run test:e2e

# 特定テストのみ
npx playwright test e2e/auth/
npx playwright test e2e/projects/ --grep "admin approval"
```

## 未決事項

1. **CI環境でのSupabase起動方法**: GitHub Actionsでのdocker-compose管理は別タスク
2. ~~**テストデータの分離戦略**~~: **解決済み** — テストごとに `generatePrefixedId()` で一意ID生成、電話番号は `090-9999-{4桁乱数}`、LINE IDは `U_test_{nanoid(8)}`。詳細は41-1 §2参照
3. **Stripe Webhookのテスト**: ローカルでwebhookイベントを模擬する方法（stripe-cli or 直接API呼び出し）
4. **LINE Messaging APIの検証**: 通知送信の検証をどこまでE2Eに含めるか（現時点ではDB上の通知レコード作成のみ検証し、LINE送信は対象外）
5. **外部APIモック方式**: `E2E_TEST=true` 環境変数でTwilio送信をスキップする方式を採用。APIルート側に条件分岐を追加する必要あり（既存コードへの最小限の変更）
