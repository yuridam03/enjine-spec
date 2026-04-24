# Implementation Plan

## Phase 1: MVP (Minimum Viable Product)

### 環境構築・基盤

- [x] 1. プロジェクト初期セットアップ
  - Next.js（App Router）プロジェクト作成
  - TypeScript, Tailwind CSS, ESLint, Prettier 設定
  - Vitest, Playwright 導入
  - 環境変数管理（`.env.local`）の設定
  - _Requirements: 11, 12_

- [x] 2. データベースセットアップ
  - Supabase プロジェクト作成
  - 全テーブルのマイグレーション作成・実行（`companies`, `users`, `construction_records`, `user_availability`, `projects`, `applications`, `chat_rooms`, `messages`, `notifications`, `reviews`, `job_postings`, `referrals`, `sms_verification_codes`）
  - インデックス作成
  - Row Level Security（RLS）ポリシー設定
  - _Requirements: 12_

- [x] 3. ファイルストレージセットアップ
  - Supabase Storage バケット作成（`companies`, `job-postings`, `messages`）
  - アップロード制限設定（8MB、画像形式のみ）
  - _Requirements: 2, 16_

### 認証

- [x] 4. LINEログイン実装
  - LINE Login チャネル作成・設定
  - OAuth 2.0 フロー実装（`/api/auth/line/login`, `/api/auth/line/callback`）
  - LINEプロフィール（表示名・アイコン）取得・保存
  - JWTセッション管理（`jose` ライブラリ）
  - ログアウト処理
  - _Requirements: 1_

- [x] 5. SMS認証実装
  - Twilio アカウント設定
  - SMS認証コード送信API（`/api/auth/sms/send`）
  - 認証コード検証API（`/api/auth/sms/verify`）
  - 認証コード有効期限5分の制御
  - 同一電話番号の重複チェック
  - 未SMS認証ユーザーの全機能ブロック（ミドルウェア）
  - _Requirements: 1_

- [x] 6. 電話番号変更・再認証フロー
  - 電話番号変更API
  - 変更時に `phone_verified = false` に設定
  - 未認証時の全機能ロック画面表示
  - _Requirements: 1_

- [x] 7. 初回登録フロー画面
  - SMS認証画面（コード入力UI）
  - 「既存企業に参加」or「新規企業登録」選択画面
  - 招待コード入力画面
  - _Requirements: 1_

### 企業管理

- [x] 8. 企業CRUD API実装
  - 企業作成API（ステータス: `provisional`）
  - 企業情報更新API
  - 企業情報取得API
  - 紹介コードの自動生成（企業作成時）
  - _Requirements: 2_

- [x] 9. 企業管理画面実装
  - 企業情報登録・編集フォーム（企業名、所在地、連絡先、建設業許可番号、強み、こだわり、得意分野）
  - ロゴ・写真アップロード（複数枚対応）
  - 企業ステータス表示（仮登録 / 本登録）
  - _Requirements: 2_

- [x] 10. 受注意欲機能実装
  - 受注意欲選択UI（「今すぐ欲しい」「少し先で欲しい」「タイミング合えば」）
  - 設定日時の記録
  - スケジュールジョブ：2週間後/4週間後の自動変更（Supabase Edge Function or cron）
  - 手動再設定時の期限リセット
  - _Requirements: 2_

- [x] 11. ユーザー招待・権限管理実装
  - 招待コード/リンク生成API
  - 招待コードによる企業参加処理
  - 権限変更API（admin / member）
  - ユーザー除外API
  - 所属ユーザー一覧画面
  - _Requirements: 2_

### ユーザー管理

- [x] 12. ユーザープロフィールCRUD実装
  - プロフィール更新API（氏名、職種、資格）
  - プロフィール編集画面
  - 資格の複数登録UI（タグ形式）
  - _Requirements: 3_

- [x] 13. 施工実績管理実装
  - 施工実績CRUD API（追加・編集・削除）
  - 施工実績一覧・入力フォーム（施工内容・回数・経験年数）
  - 複数レコード対応UI
  - _Requirements: 3_

- [x] 14. 対応可能日程管理実装
  - 日程登録・削除API
  - カレンダーUIコンポーネント
  - _Requirements: 3_

### 案件管理

- [x] 15. 案件CRUD API実装
  - 案件作成API（ステータス: `under_review`、仮登録企業はブロック）
  - 案件更新・削除API
  - 案件一覧取得API（企業内共有）
  - 案件詳細取得API
  - _Requirements: 4_

- [x] 16. 案件投稿・管理画面実装
  - 案件投稿フォーム（案件名、作業内容、職種、人数、所在地、期間、報酬、必要資格・経験年数）
  - 自社案件一覧画面（ステータス表示：下書き / 審査中 / 公開 / 差し戻し / 締切）
  - 差し戻し理由の表示
  - 案件編集・削除・締切操作
  - _Requirements: 4_

- [x] 17. 案件検索・閲覧機能実装
  - 検索API（職種、エリア、報酬範囲、作業期間フィルタ）
  - ソート対応（新着順・報酬順）
  - 検索画面・一覧表示UI
  - 案件詳細画面（投稿企業プロフィール表示含む）
  - _Requirements: 5_

### 企業・ユーザー検索

- [x] 18. 企業・ユーザー検索機能実装
  - 検索API（職種、資格、施工実績の内容・回数・年数、受注意欲、所在地、対応可能日程）
  - デフォルト表示順：受注意欲高い順 → 同意欲内は設定日新しい順
  - ソート切替（受注意欲順 / 評価順 / 新着順）
  - 認証バッジ（本人確認・NO反社・紹介バッジ）での絞り込み
  - 検索結果一覧UI（バッジ表示含む）
  - ユーザー詳細画面（施工実績・所属企業プロフィール）
  - _Requirements: 6_

### マッチング

- [x] 19. 応募機能実装
  - 応募API（企業として応募、対応ユーザー指定）
  - 本登録企業のみ応募可能チェック
  - 案件詳細画面への「応募する」ボタン・ユーザー選択UI
  - _Requirements: 7_

- [x] 20. 応募管理・マッチング成立実装
  - 応募一覧取得API（案件投稿企業向け）
  - 応募企業・指定ユーザーのプロフィール閲覧
  - 承認・見送りAPI
  - マッチング成立時のチャットルーム自動作成
  - マッチング成立時の連絡先開示ロジック
  - _Requirements: 7_

### メッセージ

- [x] 21. メッセージ機能実装
  - チャットルームAPI（一覧取得・詳細取得）
  - メッセージ送受信API
  - リアルタイム通信（Supabase Realtime）
  - 画像・ファイル添付（ストレージ連携）
  - 未読カウント表示
  - 企業内の関係ユーザーがチャット参加可能
  - チャットUI画面
  - _Requirements: 8_

### 通知

- [x] 22. アプリ内通知実装
  - 通知作成・取得API
  - 未読件数バッジ表示
  - 通知一覧画面
  - 既読処理
  - _Requirements: 9_

- [x] 23. LINE通知実装
  - LINE Messaging API連携（`@line/bot-sdk`）
  - 新規応募・マッチング成立・新着メッセージ時のプッシュ通知
  - 通知設定ON/OFF API・設定画面
  - _Requirements: 9_

### 運営管理

- [x] 24. 運営管理ダッシュボード基盤
  - 管理者認証（運営アカウント）
  - 管理画面レイアウト・ナビゲーション
  - _Requirements: 15_

- [x] 25. 企業承認機能実装
  - 仮登録企業一覧画面
  - 企業情報審査画面
  - 承認API（`provisional` → `active`）
  - 差し戻しAPI（理由コメント付き）
  - 企業停止API
  - 承認/差し戻し時の通知送信
  - _Requirements: 15_

- [x] 26. 案件審査機能実装
  - 審査中案件一覧画面
  - 案件内容審査画面
  - 承認API（`under_review` → `published`）
  - 差し戻しAPI（理由コメント付き）
  - 承認/差し戻し時の通知送信
  - _Requirements: 15_

### レスポンシブUI

- [x] 27. 全画面のレスポンシブ対応
  - モバイルファーストのレイアウト調整
  - タッチ操作最適化（ボタンサイズ、タップ領域）
  - 主要画面のモバイル表示テスト
  - _Requirements: 11_

## Phase 2: 信頼性・認証機能

- [x] 28. Stripe Identity 本人確認実装
  - Stripe Identity セッション作成API
  - ホスト型UI連携（免許証撮影・提出フロー）
  - Webhook受信（検証結果の反映）
  - 認証済みバッジのプロフィール・一覧表示
  - 企業管理画面でのステータス表示（未実施 / 審査中 / 認証済み / 失敗）
  - _Requirements: 13_

- [x] 29. 反社チェック機能実装
  - 申し込みフォーム・Stripe決済フロー
  - 反社チェック実施（外部API or 運営手動審査フロー）
  - 「NO反社」バッジのプロフィール・一覧表示
  - 有効期限管理（デフォルト1年）
  - 期限前更新通知のスケジュールジョブ
  - 運営管理画面での反社チェック管理
  - _Requirements: 14_

- [x] 30. 評価・レビュー機能実装
  - レビュー投稿API（5段階評価 + コメント）
  - 案件完了後のレビュー促進UI
  - 平均評価スコア自動計算・企業プロフィール反映
  - レビュー一覧表示
  - _Requirements: 10_

## Phase 3: 集客・外部連携機能

- [x] 31. 紹介機能実装
  - 「LINEで紹介する」ボタン・LINE共有連携
  - 紹介コード付きURL生成
  - 紹介経由の新規企業登録時の実績カウント（本登録時にカウント）
  - 紹介件数管理画面
  - バッジ自動付与（ブロンズ3件 / シルバー10件 / ゴールド30件）
  - _Requirements: 2_

- [x] 32. 求人掲載依頼機能実装
  - 求人掲載依頼フォーム（全入力項目：職種、仕事内容、勤務地、給与、雇用形態、福利厚生、加入保険、受動喫煙防止措置、勤務時間、休日、契約期間、最寄り駅、応募条件、学歴、試用期間、事業内容、職場情報、写真）
  - 求人CRUD API
  - ステータス管理（下書き / 審査中 / 公開中 / 差し戻し / 掲載終了）
  - 自社求人一覧管理画面
  - `referenceNumber` 自動採番（変更不可）
  - _Requirements: 16_

- [x] 33. 求人審査機能（運営管理画面）
  - 審査中求人一覧画面
  - 承認・差し戻しAPI
  - 公開中求人の管理（掲載終了操作）
  - _Requirements: 15, 16_

- [x] 34. 求人ボックスXMLフィード実装
  - フィード生成エンドポイント（`/feed/kyujinbox.xml`）
  - XML構造：`<publisher>`, `<publisherUrl>`, `<lastBuildDate>`, `<job>`（`<url>`, `<title>`, `<company>`, `<description>`, `<postDate>`, `<referenceNumber>`, 推奨項目）
  - 公開中求人のみ出力
  - GZIP対応
  - フィード仕様準拠テスト
  - _Requirements: 16_

- [x] 35. スタンバイXMLフィード実装
  - フィード生成エンドポイント（`/feed/stanby.xml`）
  - XML構造：必須15項目（`<url>`, `<referencenumber>`, `<title>`, `<company>`, `<state>`, `<city>`, `<description>`, `<salary>`, `<jobtype>`, `<benefits>`, `<insurance>`, `<preventsmoke>`, `<timeshift>`, `<holiday>`, `<contractperiod>`）+ 推奨・任意項目
  - `<title>` 35文字以内の制御
  - `<salary>` フォーマット検証（給与区分+金額+円）
  - ファイル名：半角英数字・ハイフン・アンダースコアのみ
  - UTF-8エンコーディング
  - GZIP対応
  - フィード仕様準拠テスト
  - _Requirements: 16_

- [x] 36. 公開Webサイト（SEO）基盤実装
  - 公開サイトのルーティング設定（`/companies/[id]`, `/projects/[id]`）
  - ISR（Incremental Static Regeneration）設定
  - 共通レイアウト・ヘッダー・フッター（CTAボタン含む）
  - _Requirements: 17_

- [x] 37. 企業紹介ページ自動生成
  - 本登録企業ごとのページ生成
  - 表示項目：企業名、所在地、得意分野、強み・こだわり、バッジ、評価、所属ユーザーの職種・資格
  - メタタグ（title, description, OGP）自動設定
  - 構造化データ（JSON-LD: Organization）埋め込み
  - 「アプリで詳細を見る」「無料で登録する」CTAボタン
  - _Requirements: 17_

- [x] 38. 案件紹介ページ自動生成
  - 公開中案件ごとのページ生成
  - 表示項目：案件名、作業内容、勤務地、期間、報酬、必要資格、投稿企業概要
  - メタタグ・OGP自動設定
  - 構造化データ（JSON-LD: JobPosting）埋め込み
  - CTAボタン
  - _Requirements: 17_

- [x] 39. 公開サイト一覧ページ・サイトマップ
  - 企業一覧ページ（エリア・職種フィルタ付き）
  - 案件一覧ページ（エリア・職種フィルタ付き）
  - `sitemap.xml` 自動生成（企業・案件ページの追加・更新・削除に連動）
  - `robots.txt` 設定
  - _Requirements: 17_

## Phase 4: 本番化対応

- [x] 40. セキュリティ強化
  - HTTPS強制設定
  - LINE OAuthトークンの安全な管理（暗号化保存）
  - RLSポリシーの最終レビュー（企業データへのアクセス制限）
  - 入力値バリデーション・サニタイズの全APIチェック
  - CSRF対策
  - レート制限（SMS送信、ログイン試行）
  - _Requirements: 12_

- [x] 41. E2Eテスト整備
  - 認証フロー（LINEログイン → SMS認証 → 企業登録/参加）
  - 案件投稿 → 運営承認 → 公開 → 検索 → 応募 → マッチング成立 → メッセージ
  - 求人掲載依頼 → 運営承認 → XMLフィード出力検証
  - 電話番号変更 → 再認証フロー
  - 仮登録企業の機能制限テスト
  - _Requirements: 全体_

- [x] 42. パフォーマンス最適化
  - 検索クエリの最適化（インデックス活用確認）
  - 画像の最適化（Next.js Image コンポーネント）
  - XMLフィードのキャッシュ戦略
  - ISRのrevalidate間隔調整
  - _Requirements: 11_

- [x] 43. デプロイ・インフラ設定
  - Vercel プロジェクト設定・環境変数
  - カスタムドメイン設定
  - Supabase 本番環境設定
  - Stripe 本番キー設定
  - Twilio 本番設定
  - LINE チャネル本番設定
  - cronジョブ設定（受注意欲自動変更、反社チェック期限通知）
  - _Requirements: 全体_

- [x] 44. 監視・ログ設定
  - エラーログ収集（Vercel Logs or Sentry）
  - 外部API障害時のアラート設定
  - XMLフィード生成の正常性監視
  - _Requirements: 全体_
