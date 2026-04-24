# Plans Index

## Plan 一覧

| 日付 | ファイル | 概要 | タグ |
|------|---------|------|------|
| 2026-03-12 | [phase1-foundation](./2026-03-12_phase1-foundation.md) | Phase 1 基盤セットアップ（プロジェクト初期化・DB・ストレージ） | foundation, setup, database, storage |
| 2026-03-12 | [line-login](./2026-03-12_line-login.md) | LINE Login OAuth/OIDC 実装・JWT セッション管理・ミドルウェア | auth, line-login, oauth, oidc, jwt, session |
| 2026-03-13 | [task7-initial-registration-flow](./2026-03-13_task7-initial-registration-flow.md) | 初回登録フロー画面（SMS認証・企業選択・招待コード・新規企業登録） | auth, registration, sms, company, ui, onboarding |
| 2026-03-13 | [task15-project-crud-api](./2026-03-13_task15-project-crud-api.md) | 案件CRUD API（作成・取得・更新・削除） | project, crud, api, matching |
| 2026-03-13 | [task20-application-management-matching](./2026-03-13_task20-application-management-matching.md) | 応募管理・マッチング成立（応募一覧・承認・見送り・チャットルーム作成・連絡先開示） | matching, application, chat, notification, api, ui |
| 2026-03-13 | [task27-responsive-design](./2026-03-13_task27-responsive-design.md) | 全画面レスポンシブ対応（セーフエリア・タッチターゲット・overflow修正） | responsive, mobile, ui, css |
| 2026-03-13 | [stripe-prefix-id](./2026-03-13_stripe-prefix-id.md) | 全テーブルIDをStripe式prefix形式に変更（UUID→TEXT、`cmp_xxx`/`usr_xxx`等） | database, id, migration, breaking-change |
| 2026-03-16 | [google-apple-auth](./2026-03-16_google-apple-auth.md) | Google OAuth・Apple ID 認証追加（provider table、account linking、回帰テスト） | auth, oauth, apple-signin, social-login |
| 2026-03-16 | [task45-2-tailwind-css-foundation](./2026-03-16_task45-2_tailwind-css-foundation.md) | Tailwind / デザイントークン基盤の整備 | ui, tailwind, design-system |
| 2026-03-16 | [task45-4-auth-ui-branding](./2026-03-16_task45-4_auth-ui-branding.md) | 認証画面のブランド適用と導線整理 | ui, auth, branding |
| 2026-03-16 | [task45-5-company-dashboard-ui](./2026-03-16_task45-5_company-dashboard-ui.md) | 企業ダッシュボード UI の設計・実装計画 | ui, dashboard, company |
| 2026-03-16 | [task47-badge-infrastructure](./2026-03-16_task47-badge-infrastructure.md) | バッジ申請/承認基盤（schema、審査API、管理画面）の全体計画 | badge, admin, workflow, database |
| 2026-03-17 | [task43-deploy-test-environment](./2026-03-17_task43-deploy-test-environment.md) | テスト環境のデプロイ基盤・運用手順 | deploy, infra, test-environment |
| 2026-03-17 | [task52-greensite-badge](./2026-03-17_task52-greensite-badge.md) | グリーンサイト連携バッジ機能 | badge, greensite, verification |
| 2026-03-17 | [task53-order-management](./2026-03-17_task53-order-management.md) | 受発注管理（schema、API、通知、PDF、UI）の全体計画 | order, api, pdf, ui |
| 2026-03-17 | [task54-invoice-billing](./2026-03-17_task54-invoice-billing.md) | 請求書・請求管理（DB、API、PDF、UI）の全体計画 | invoice, billing, pdf, ui |
| 2026-03-18 | [task55-1-attribution-schema](./2026-03-18_task55-1_attribution-schema.md) | 流入経路追跡の DB スキーマ・型定義 | attribution, database, tracking |
| 2026-03-18 | [task55-2-client-attribution-tracking](./2026-03-18_task55-2_client-attribution-tracking.md) | クライアント側の流入計測・Cookie 契約 | attribution, tracking, client |
| 2026-03-19 | [task55-3-attribution-save-api](./2026-03-19_task55-3_attribution-save-api.md) | 流入属性保存 POST API / 管理参照 GET API | attribution, api, admin |
| 2026-03-19 | [task55-4-attribution-user-linking](./2026-03-19_task55-4_attribution-user-linking.md) | 登録完了時の attribution ↔ user 紐づけ | attribution, auth, registration |
| 2026-03-19 | [task55-attribution-tracking](./2026-03-19_task55_attribution-tracking.md) | 流入経路追跡の親Plan。internal user 主軸の集計、ファネル、export を 3 サブPlan に分割 | attribution, admin, dashboard, analytics, export |
| 2026-03-19 | [task55-7-attribution-aggregation-foundation](./2026-03-19_task55-7_attribution-aggregation-foundation.md) | internal user 主軸の集計基盤・ファネル指標 | attribution, admin, analytics, backend |
| 2026-03-19 | [task55-8-attribution-admin-api-export](./2026-03-19_task55-8_attribution-admin-api-export.md) | 管理API と CSV/JSON export | attribution, admin, api, export |
| 2026-03-19 | [task55-9-attribution-admin-dashboard-ui](./2026-03-19_task55-9_attribution-admin-dashboard-ui.md) | 管理画面ダッシュボード UI | attribution, admin, ui, dashboard |
| 2026-03-28 | [task55-10-attribution-cv-only-persistence](./2026-03-28_task55-10_attribution-cv-only-persistence.md) | 毎遷移DB書き込みをやめ、CV時のみ保存する流入再設計 | attribution, tracking, performance, signup |
