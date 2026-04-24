# Task 40: セキュリティ強化

**日付:** 2026-03-14
**タグ:** security, hardening, headers, validation, rls, rate-limit
**ステータス:** Plan作成済

---

## 背景 / 目的

Requirement 12（セキュリティ）の全Acceptance Criteriaを満たすため、アプリケーション全体のセキュリティを強化する。現状のセキュリティ監査結果に基づき、以下の領域を改善する：

- セキュリティヘッダー（HSTS, CSP, X-Frame-Options等）が未設定
- 入力値バリデーションが全81 APIルート中18ルート（22%）にしか適用されていない
- レート制限がSMS/認証系のみで、一般CRUDルートに未適用
- RLSポリシーは概ね適切だが、最終レビューが必要

### 現状のセキュリティ評価

| 領域 | リスク | 現状 |
|------|--------|------|
| HTTPS/SSL | 中 | Cookie設定は適切。セキュリティヘッダー未設定 |
| LINE OAuth | 低 | トークン非保存。エフェメラル処理で安全 |
| RLS | 低 | 包括的なポリシー設定済み。企業隔離も適切 |
| 入力バリデーション | 中〜高 | 22%のルートのみ明示的バリデーションあり |
| CSRF | 低 | OAuth2フロー正しい。JWT+SameSiteで暗黙的保護 |
| レート制限 | 中 | SMS/認証保護済み。一般ルート未保護 |
| セキュリティヘッダー | 中 | CSP, HSTS, X-*ヘッダー未設定 |
| JWT | 低 | 適切な有効期限、env管理、HS256 |
| SMS認証 | 低 | ハッシュ化、タイミングセーフ比較、レート制限済み |

## 非ゴール（今回やらないこと）

- LINE OAuthトークンの暗号化保存（**現状トークンはDBに保存していない**ため対応不要。line_user_idのみ保存）
- CSRF専用トークンの導入（JWT + SameSite=Lax で十分な保護あり）
- WAFやCloudflare等の外部サービス導入
- ペネトレーションテスト
- SOC2/ISO27001等のコンプライアンス対応
- JWT refresh token の実装（別タスク）
- Redis ベースの分散レート制限（本番スケール対応時に検討）

## 関連する過去plan

- `2026-03-12_phase1-foundation.md` — RLSポリシー設計、Supabaseクライアント構成
- `2026-03-12_line-login.md` — LINE OAuth OIDC実装、JWT設計
- `2026-03-13_task5-sms-auth.md` — SMS認証セキュリティ（ハッシュ、レート制限、タイミングセーフ比較）
- `2026-03-13_task6-phone-change-reauth.md` — 電話番号変更の再認証フロー
- `2026-03-13_task24-admin-dashboard.md` — 管理者認証（別JWT、bcrypt）
- `2026-03-13_stripe-prefix-id.md` — prefix ID移行済み（UUIDバリデーション→prefixIdバリデーション済み）

## 前提条件・制約

- prefix ID移行済み（全テーブル）
- LINE OAuthトークンはDB非保存（エフェメラル処理）→ 暗号化保存の要件は該当なし
- SMS認証コードはSHA-256ハッシュ保存 + タイミングセーフ比較済み
- 本番デプロイ先はVercelを想定（HTTPS自動、ただしヘッダー設定は自前）
- requirements.md / design.md からの逸脱禁止

## 設計方針

### 採用案

**1. セキュリティヘッダー: `next.config.ts` の `headers()` に統一**
- `next.config.ts` の `headers()` 設定でセキュリティヘッダーを付与（middleware.tsでは付与しない）
- CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy
- 理由: Next.jsの標準機能で実装可能。追加依存なし。middlewareとの二重管理を避ける

**2. 入力バリデーション: zodスキーマによる統一バリデーション**
- 現在のカスタムバリデーション関数をzodスキーマに統一
- 全APIルートにzodバリデーションを適用
- 理由: 型安全、宣言的、エラーメッセージ自動生成、業界標準

**3. RLSポリシー: 既存ポリシーの網羅的レビュー + 不足箇所の補完**
- 全テーブルのRLSポリシーを再検証
- UPDATE WITH CHECK制約の確認（lessons.md記載の学び）
- admin操作のアクセス制御確認

**4. レート制限: 既存のインメモリ実装を拡張**
- 一般CRUDルートにもレート制限を適用
- admin/webhookルートの保護強化
- 理由: Redis不要で実装可能。単一サーバーフェーズでは十分

### 見送った案

**案A: helmet.jsの導入**
- Express用のセキュリティヘッダーライブラリ
- 見送り理由: Next.js App Routerでは直接使えない。middleware.tsで同等の機能を実現可能

**案B: 全APIルートにCSRFトークン導入**
- 見送り理由: SameSite=Lax + httpOnly JWT で十分。追加の複雑性に見合わない

**案C: Upstash Redis レート制限**
- 見送り理由: 現段階では単一サーバーで運用。本番スケール時に検討

## 影響範囲

| カテゴリ | 推定ファイル数 | 詳細 |
|---------|-------------|------|
| セキュリティヘッダー | 2-3 | middleware.ts, next.config.ts |
| 入力バリデーション | 40+ | 全APIルート + zodスキーマファイル群 |
| RLSポリシー | 1-3 | マイグレーションファイル |
| レート制限 | 10+ | rate-limit.ts + 適用先APIルート |
| テスト | 5+ | バリデーション・ヘッダー・レート制限のテスト |

**推定合計: 60+ファイル、10+ステップ → 分割必須**

## サブタスク分割

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 1 | docs/plans/2026-03-14_task40-security-hardening-1_headers-https.md | セキュリティヘッダー・HTTPS強制・CSRF確認 | 未着手 |
| 2 | docs/plans/2026-03-14_task40-security-hardening-2_input-validation.md | 入力値バリデーション・サニタイズの全APIチェック・zod導入 | 未着手 |
| 3 | docs/plans/2026-03-14_task40-security-hardening-3_rls-ratelimit.md | RLSポリシー最終レビュー・レート制限拡張 | 未着手 |

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| CSPが厳しすぎてUIが壊れる | 中 | report-onlyモードで段階的導入 |
| zodへの移行で既存バリデーションとの不整合 | 中 | ルートごとに段階的に移行、テストで検証 |
| レート制限が厳しすぎて正常利用に影響 | 低 | 閾値を緩めに設定、ログで監視 |
| RLSポリシー変更で既存機能が壊れる | 中 | supabase db resetで検証、統合テスト |

**ロールバック**: 各サブタスクが独立コミットのため、`git revert` で個別に戻せる。

## テスト計画

- セキュリティヘッダーのレスポンス検証テスト
- zodバリデーションの単体テスト（正常値・異常値）
- 全APIルートの入力バリデーション統合テスト
- RLSポリシーの統合テスト（アクセス制御シナリオ）
- レート制限の動作テスト（閾値超過時の429応答）

## 未決事項

1. CSPのnonce戦略: Next.jsのScript/Styleコンポーネントとの整合性をサブタスク1で調査
2. zodの導入範囲: 既存カスタムバリデーションを完全置換するか、新規ルートのみか（サブタスク2で決定）
3. レート制限の閾値: 一般CRUDルートの適切な閾値はサブタスク3で決定
4. HSTS preload: preload申請を行うか否か（行わない場合はpreloadディレクティブを外す）

## codex-delegate レビュー結果（2026-03-14）

**Verdict: NEEDS WORK** → 以下の指摘を反映済み:

| 指摘 | 対応 |
|------|------|
| ヘッダー設定場所の矛盾（middleware vs next.config.ts） | `next.config.ts` の `headers()` に統一と明記。親Plan・サブPlan1を修正 |
| CSP Report-Onlyの違反収集先が未定義 | サブPlan1にCSPレポートエンドポイント定義ステップを追加 |
| HSTS preloadの事前条件未確認 | preload除外を初期方針とし、未決事項に記載。サブPlan1に明記 |
| レート制限の除外パス・IP取得方法が未記載 | サブPlan3にmatcher設計・Vercel IP取得方法の確定ステップを追加 |
| Edge Middlewareでのタイマー不可 | レート制限はAPI Route内で適用する方式に変更。Edge Middleware内ではなくNode.js環境で実行 |
| インメモリ制限のVercelサーバレス前提の欠落 | サーバレスでのインスタンス分散を明示し、受容判断を記載 |
| FormData/multipartルートのzod適用懸念 | サブPlan2にmultipartルート除外方針を追加 |
| CSP unsafe-inline/unsafe-eval の受容基準 | サブPlan1にNext.js制約として受容基準を明記 |
| CSRF検証の具体手法不明 | サブPlan1に検証対象ルート・テスト手法を明記 |
