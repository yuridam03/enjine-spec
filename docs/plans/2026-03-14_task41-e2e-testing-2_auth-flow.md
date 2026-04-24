# Task 41-2: 認証フローE2Eテスト

**親Plan**: docs/plans/2026-03-14_task41-e2e-testing.md
**依存**: 41-1（E2Eテスト基盤）完了後に着手

## 背景/目的

ユーザー認証の全フロー（LINEログイン → SMS認証 → 企業登録/参加）を
E2Eテストで検証する。ミドルウェアによるルーティングガード（未認証/未検証/未登録）も含む。

## 非ゴール

- LINE OAuth の実環境テスト（JWTモックで代替）
- Twilio SMSの実送信テスト
- 管理者認証フロー（41-3で実施）

## 前提条件・制約

- 41-1の認証ヘルパー・DBヘルパー・フィクスチャが利用可能
- LINE OAuthフローはブラウザ操作せず、JWT直接発行で代替
- SMS認証コードはDB直接参照で取得
- ミドルウェアの振り分けロジック（`src/middleware.ts`）:
  - 未認証 → `/auth/login` リダイレクト
  - SMS未検証 → `/auth/register` リダイレクト
  - 企業未所属 → `/auth/register` リダイレクト（/search除く）
  - 完全登録済み → 各ページアクセス可

## 設計方針

### テストファイル構成

```
e2e/auth/
├── login.spec.ts          — ログインページ表示・リダイレクト
├── sms-verification.spec.ts — SMS送信・検証フロー
├── registration.spec.ts   — 企業新規登録・招待コード参加
└── middleware-guard.spec.ts — ルーティングガード検証
```

### テストケース詳細

#### login.spec.ts（2ケース）
1. 未認証ユーザーがダッシュボードにアクセス → `/auth/login` にリダイレクト
2. 認証済みユーザーがログインページにアクセス → `/dashboard` にリダイレクト

#### sms-verification.spec.ts（3ケース）
1. SMS未検証ユーザーが `/auth/register` でSMS送信 → 検証コード入力 → 検証成功 → 次のステップへ
2. 無効なコード入力 → エラーメッセージ表示
3. 電話番号重複 → エラーメッセージ表示

**SMS検証のモック戦略**:
- SMS送信API（`/api/auth/sms/send`）を呼び出し
- DBから `sms_verification_codes` テーブルを直接参照してコード取得（ハッシュ前の値はDB挿入時に控える or テスト用にハッシュ済みコードを直接挿入）
- 実際には: テスト環境では `TWILIO_ACCOUNT_SID` を `test_` prefix にして送信をスキップ、またはAPIルートでテスト環境判定して送信スキップ

**代替案（採用）**: テストではDBに直接SMS検証コードを挿入し、ブラウザでコード入力・検証を行う。Twilio呼び出しを完全に回避。

**SMS検証コード挿入スキーマ**（テーブル: `sms_verification_codes`）:
```sql
INSERT INTO sms_verification_codes (phone_number, code, expires_at, verified)
VALUES (
  '+8190XXXXXXXX',           -- E.164形式の電話番号
  '$2b$12$...',              -- bcryptハッシュ済みコード（平文6桁を bcrypt.hash() で生成）
  NOW() + INTERVAL '5 minutes',  -- 有効期限
  false                      -- 未検証
);
```
- `code` カラムはbcryptハッシュ格納。テストヘルパーで平文コード（例: `123456`）とそのハッシュを同時生成
- 検証API（`/api/auth/sms/verify`）はbcrypt比較するため、ハッシュ挿入が必須
- テストヘルパー関数: `insertSmsCode(phone, plainCode)` → DB挿入 + 平文コードを返却

#### registration.spec.ts（3ケース）
1. SMS検証済み・企業未所属ユーザーが新規企業を作成 → ダッシュボードへ遷移
2. SMS検証済み・企業未所属ユーザーが招待コードで既存企業に参加 → ダッシュボードへ遷移
3. 無効な招待コード → エラーメッセージ表示

#### middleware-guard.spec.ts（4ケース）
1. 未認証 → 保護ルート全てで `/auth/login` リダイレクト
2. SMS未検証 → 保護ルートで `/auth/register` リダイレクト
3. 企業未所属 → `/search` はアクセス可、他の保護ルートは `/auth/register` リダイレクト
4. 完全登録済み → 全保護ルートアクセス可

## 実装ステップ

1. **e2e/auth/login.spec.ts 作成** — ログイン・リダイレクトテスト
   - コミットポイント ✓

2. **e2e/auth/sms-verification.spec.ts 作成** — SMS検証フローテスト
   - DBヘルパーで検証コードを直接挿入するユーティリティ追加
   - コミットポイント ✓

3. **e2e/auth/registration.spec.ts 作成** — 企業登録・参加テスト
   - テスト用企業・招待コードをDBヘルパーで事前作成
   - コミットポイント ✓

4. **e2e/auth/middleware-guard.spec.ts 作成** — ミドルウェアガードテスト
   - 各認証状態でのルーティング検証
   - コミットポイント ✓

## リスクとロールバック

| リスク | 対策 |
|--------|------|
| SMS送信API がテスト環境でTwilio呼び出し | テスト用にDBにコード直接挿入して回避 |
| ミドルウェアのDB問い合わせ（phone_verified確認）が遅い | テスト用JWTとDB状態を一致させる |
| 招待コードの生成ロジック変更 | DBヘルパーで直接挿入し、ロジック依存を最小化 |

**ロールバック**: 新規ファイル追加のみ。

## テスト計画

- 全12ケースがパスすること
- 各認証状態（未認証/SMS未検証/企業未所属/完全登録済み）のルーティングが正しいこと
- SMS検証フローがブラウザ操作で完結すること
