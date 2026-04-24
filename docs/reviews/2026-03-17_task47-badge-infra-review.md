# Task 47 バッジ基盤 — Codex レビュー結果

日付: 2026-03-17
レビュー対象: タスク47（バッジ基盤）全5サブタスク
レビュアー: codex-delegate (code-reviewer + security)

---

## 重大な問題（修正済み）

### 1. `expired` ステータスを UI が期限切れ扱いしていない
- **箇所**: `BadgeDisplay.tsx`, `CompanyBadgeSection.tsx`, `company/badges/page.tsx`
- **問題**: cron が `company_badges.status = 'expired'` に更新するが、表示側は `status === 'verified' && isExpired` でしか判定しない。expired ステータスのバッジが「未取得」扱いになる
- **修正**: `status === 'expired'` を第一級の表示状態として `isBadgeVisible`, `getStatusLabel`, 各ページの判定ロジックに追加

### 2. 承認/差し戻しの楽観ロック失敗を検知していない
- **箇所**: `service.ts` `approveBadgeApplication()`, `rejectBadgeApplication()`
- **問題**: `.update().eq('status', ...).single()` の戻り値を確認せず、別管理者が先に処理した競合時も成功扱い
- **修正**: `.select('id').maybeSingle()` に変更し、結果が null なら `'Application was already processed by another admin'` エラーを throw。API 側で 409 返却

### 3. [HIGH/Security] 法人確認バッジの検証フローを汎用 API で迂回可能
- **箇所**: `src/app/api/badge-applications/route.ts`
- **問題**: `badgeType=corporate` を汎用 POST に投げると NTA 照合をスキップして申請が作れる
- **修正**: `VALID_BADGE_TYPES` から `corporate` を除外。corporate は専用ルート `/api/badge-applications/corporate` のみ

---

## 改善推奨（修正済み）

### 4. 書類アップロード後に申請作成が失敗すると orphan ファイルが 30 日残留
- **箇所**: `src/app/api/badge-applications/route.ts`
- **問題**: upload 成功後に `createBadgeApplication` が重複エラー等で失敗しても storage の書類が削除されない
- **修正**: catch ブロックで `deleteBadgeDocuments(documentUrls)` を呼んで即時クリーンアップ

### 5. 期限通知が毎日送信される
- **箇所**: `src/app/api/cron/badge-expiration/route.ts`
- **問題**: `last_expiry_notification_date` による日次 idempotency では、30 日間毎日通知が飛ぶ
- **修正**: `expiry_notification_sent: true` フラグに変更し、1 バッジにつき 1 回のみ通知。バッジ更新時に metadata が置換されるためリセットも自動

---

## 改善推奨（未修正 — 後続タスクで対応）

### 6. MIME 自称値のみで内容検査がない
- **箇所**: `document-service.ts`, `storage.ts`
- **リスク**: MEDIUM — 攻撃者が file.type を偽装した任意バイナリを保存可能
- **推奨**: magic bytes による実ファイル判定。PDF/JPEG/PNG のみ許可

### 7. 同一企業の一般メンバーに申請内部情報を過剰開示
- **箇所**: `GET /api/badge-applications`, `GET /api/badge-applications/[id]`
- **リスク**: MEDIUM — company admin でないメンバーにも formData, documentUrls, adminNotes が見える
- **推奨**: company admin 限定にするか、member には機微フィールドを redact

### 8. 申請作成時の管理者通知が未実装
- **箇所**: `POST /api/badge-applications`
- **リスク**: LOW — plan では `badge_application_submitted` を管理者へ送る前提だが未実装
- **推奨**: POST 成功後に管理者向け通知を追加

### 9. upsert 時に verified_at / expires_at / metadata が古いまま残る
- **箇所**: `service.ts` の pending/none 遷移
- **リスク**: LOW — 現時点では参照しないが後続タスクで問題化する可能性
- **推奨**: `pending` / `none` への遷移時に関連列を明示的にリセット

### 10. LINE テンプレートの badge_expiring に daysLeft が未反映
- **箇所**: `line-templates.ts`
- **リスク**: LOW — in-app 通知と情報量がズレる
- **推奨**: `{daysLeft}` を文面に含めて整合を取る

---

## セキュリティ評価

### 良好な点
- パス生成で `/` `\` `..` を潰しておりパストラバーサルを防止
- RLS 有効化 + service_role 経由のアクセス設計
- signed URL 発行を admin 認証下に限定
- cron secret の timing-safe 比較

### 脅威モデル
- Attack Surface: 申請 API、admin 審査 API、badge-documents Storage、期限管理 cron
- 主要リスク: NTA 照合バイパス（修正済み）、MIME 偽装（後続対応）、過剰情報開示（後続対応）

---

## テスト結果

- 全 172 テストファイル / 2448 テスト: **ALL PASSED**
- 修正に伴うテスト更新: 2 ファイル（CompanyBadgeSection.test.tsx, route.test.ts）

---

## 総評

共通基盤の設計は堅実。期限切れ状態の UI 表示、審査競合制御、法人バッジのセキュリティバイパスの 3 件が重大問題だったが全て修正済み。MIME 検証と権限分離は後続タスクで対応が必要。
