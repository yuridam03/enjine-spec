# Task 41-4: 応募・マッチング・メッセージングE2Eテスト

**親Plan**: docs/plans/2026-03-14_task41-e2e-testing.md
**依存**: 41-1（基盤）必須、41-3（案件公開フロー）推奨

## 背景/目的

公開案件への応募 → マッチング成立 → チャットルーム作成 → メッセージ送受信 → レビュー投稿
という主要ビジネスフローをE2Eで検証する。
2社間のやり取りを模擬するため、複数ユーザーコンテキストの切り替えが必要。

## 非ゴール

- リアルタイムメッセージ通知（WebSocket/SSE）のテスト
- LINE通知の実送信テスト
- ファイル添付のテスト

## 前提条件・制約

- 応募にはUNIQUE制約: `(project_id, applicant_company_id)`
- 応募ステータス: `pending` → `approved` / `rejected`
- マッチング成立時にチャットルーム自動作成（`approve_application` RPC）
- レビューは案件クローズ後のみ。UNIQUE: `(project_id, reviewer_company_id)`
- メッセージ既読管理: `read_by_user_ids` 配列

## テストファイル構成

```
e2e/applications/
├── apply.spec.ts            — 応募フロー
└── matching.spec.ts         — マッチング成立フロー

e2e/messaging/
└── chat.spec.ts             — メッセージ送受信・既読

e2e/reviews/
└── review.spec.ts           — レビュー投稿
```

## テストケース詳細

#### apply.spec.ts（3ケース）
1. 企業Bが企業Aの公開案件に応募 → 応募一覧に表示 → 通知作成
2. 自社案件への応募を試みる → エラー
3. 同一案件への重複応募 → エラー

#### matching.spec.ts（3ケース）
1. 案件オーナー（企業A）が応募を承認 → マッチング成立 → チャットルーム作成
2. 案件オーナーが応募を却下 → ステータス `rejected`
3. マッチング成立後、チャットルーム一覧に表示される（両社側で確認）

#### chat.spec.ts（3ケース）
1. 企業Aユーザーがメッセージ送信 → 企業Bユーザーのチャット一覧に表示
2. 企業Bユーザーがメッセージを既読にする → 既読ステータス更新
3. チャットルーム一覧で最新メッセージ・未読件数が正しい

#### review.spec.ts（3ケース）
1. 案件クローズ後、企業Aが企業Bにレビュー投稿 → 評価・コメント保存 → 平均評価更新
2. 案件クローズ前のレビュー試行 → エラー
3. 同一案件への重複レビュー → エラー

## テストデータセットアップ

各テストスイートの`beforeAll`で**DBヘルパー**を使い以下を準備（UI操作は行わない）:
1. テスト用企業A（active）+ 管理者ユーザー → `authenticatedPage` に企業AユーザーのJWTをセット
2. テスト用企業B（active）+ 管理者ユーザー → `secondCompanyPage` に企業BユーザーのJWTをセット
3. 企業Aの公開案件（status: published）
4. テスト終了後に全データクリーンアップ

**2社間テストの実現方式**:
- Playwright `browser.newContext()` で独立した2つのBrowserContextを作成
- 各コンテキストに異なるユーザーのJWT cookieを `context.addCookies()` でセット
- `authenticatedPage`（企業A）と `secondCompanyPage`（企業B）を同一テスト内で交互に操作
- cookie・localStorage・sessionStorageは完全に分離されるため、セッション混在の心配なし

## 実装ステップ

1. **e2e/applications/apply.spec.ts 作成** — 応募テスト
   - DBヘルパーで2社+公開案件をセットアップ
   - コミットポイント ✓

2. **e2e/applications/matching.spec.ts 作成** — マッチングテスト
   - 応募作成→承認→チャットルーム確認
   - コミットポイント ✓

3. **e2e/messaging/chat.spec.ts 作成** — メッセージングテスト
   - 2ユーザーコンテキスト切り替え（別ブラウザコンテキスト）
   - コミットポイント ✓

4. **e2e/reviews/review.spec.ts 作成** — レビューテスト
   - 案件クローズ→レビュー投稿→平均評価確認
   - コミットポイント ✓

## リスクとロールバック

| リスク | 対策 |
|--------|------|
| 2ユーザーの同時操作が複雑 | Playwrightの複数BrowserContext使用 |
| チャットルーム自動作成のRPCが失敗 | DBヘルパーで事前検証 |
| レビュー投稿後の平均評価計算（トリガー）の遅延 | DBトリガーなので即時反映。waitFor使用 |

**ロールバック**: 新規ファイル追加のみ。

## テスト計画

- 全12ケースがパス
- 2社間の完全フロー（応募→承認→チャット→レビュー）がE2Eで検証済み
- データ整合性（UNIQUE制約、ステータス遷移）がE2Eで検証済み
