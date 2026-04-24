# バッジ機能（Task 47〜52）コードレビュー

**レビュー日**: 2026-03-17
**レビュー対象**: Task 47-1〜47-5, Task 48, 49, 50, 51, 52
**レビュー方法**: 5並列サブエージェント精査 + codex-delegate (code-reviewer, security)

---

## 重大な問題（修正済み）

### 1. CRON_SECRET タイミング攻撃 [セキュリティ]
- **ファイル**: `src/app/api/cron/badge-expiration/route.ts:14`
- **問題**: `===` による文字列比較はタイミング攻撃に脆弱
- **修正**: `crypto.timingSafeEqual()` を使用する `verifyBearerToken()` を導入

### 2. company_badges 行が存在しない場合の silent failure [バグ]
- **ファイル**: `src/lib/badges/service.ts` (3箇所: createBadgeApplication, approveBadgeApplication, rejectBadgeApplication)
- **問題**: `.update()` は行が存在しない場合に 0行更新で静かに成功する。初回バッジ申請時、company_badges に行がないため status 更新が無効
- **修正**: `.update()` → `.upsert({ onConflict: 'company_id,badge_type' })` に変更

### 3. 重複申請チェックの壊れたクエリ [バグ]
- **ファイル**: `src/lib/badges/service.ts:162-173`
- **問題**: `.select('id', { count: 'exact', head: true }).single()` は矛盾。`head: true` で data は null、`.single()` は行不在時にエラー。`(activeCheck as { count: number }).count` は常に undefined
- **修正**: `.select('id').limit(1).maybeSingle()` に変更し、`activeApp` の存在で判定

### 4. Date 型の嘘 (Date と string の混在) [バグ]
- **ファイル**: `src/types/domain.ts:93-94`, `src/lib/badges/service.ts:88,107-108`
- **問題**: `UnifiedBadgeInfo.expiresAt` / `verifiedAt` は `Date | null` 型だが、実行時の値は ISO 文字列。消費側で `.getTime()` 等を呼ぶとクラッシュ
- **修正**: 型を `string | null` に変更、`as unknown as Date` キャストを削除

### 5. ILIKE パターンインジェクション [セキュリティ]
- **ファイル**: `supabase/migrations/20260316100010_update_search_rpc_badges.sql`, `src/lib/search/validation.ts`
- **問題**: ユーザー入力の `%` `_` がLIKEワイルドカードとして解釈され、意図しない検索拡大が可能
- **修正**: `validation.ts` に `escapeLikePattern()` を追加、location/jobCategory/constructionContent に適用

### 6. NTA API 障害時のフォールバック不全 [バグ]
- **ファイル**: `src/app/api/badge-applications/corporate/route.ts:130`
- **問題**: NTA API がネットワーク/HTTP エラーで `{ found: false, error: '...' }` を返した場合、`catch` でしかフォールバックしない。結果として API 障害時に 400 を返して申請を失う
- **修正**: `ntaResult.error` を明示判定して `createManualReviewApplication()` にフォールバック

### 7. corporate/route.ts の silent insert error [バグ]
- **ファイル**: `src/app/api/badge-applications/corporate/route.ts:345`
- **問題**: `createManualReviewApplication` が DB insert エラーを無視し、挿入失敗時も 200 を返す
- **修正**: エラーチェック追加、失敗時は 500 を返す

### 8. companies/[id]/badges IDOR [セキュリティ]
- **ファイル**: `src/app/api/companies/[id]/badges/route.ts:19-20`
- **問題**: 任意の認証済みユーザーが他社の pending/none を含む内部バッジ状態を取得可能
- **修正**: 非オーナーには verified/expired のみ返すフィルタを追加

### 9. 法人バッジ自動承認の billing hook 誤判定 [バグ]
- **ファイル**: `src/app/api/badge-applications/corporate/route.ts:236-244`
- **問題**: `isFirstBadge: false, totalVerifiedCount: 0` がハードコード。初回承認時の課金トリガーが機能しない
- **修正**: `getCompanyBadgeSummary()` で実際のカウントを取得して正しく判定

---

## 改善推奨（未修正 — 将来タスクとして推奨）

### R1. Admin レビューコンポーネントの重複 [品質]
- **ファイル**: `src/components/admin/badges/CcusReview.tsx`, `GreensiteReview.tsx`, `InsuranceReview.tsx`, `ConstructionLicenseReview.tsx`
- **問題**: 4コンポーネントが state 宣言、copyToClipboard、handleReject、チェックリスト描画、承認/差し戻しボタンの60%以上を共有。差し戻しモーダルも5箇所でコピペ
- **推奨**: `BaseReviewLayout` コンポーネント + `RejectModal` コンポーネントの抽出

### R2. Admin 詳細ページの承認/差し戻しハンドラ重複 [品質]
- **ファイル**: `src/app/admin/badge-applications/[id]/page.tsx:86-330`
- **問題**: 7個のほぼ同一なハンドラ関数。差分はリクエストボディの形だけ
- **推奨**: `submitApproval(body)` / `submitRejection(reason, notes)` の2関数に統合（約200行削減）

### R3. BADGE_TYPE_CONFIGS の不整合 [品質]
- **ファイル**: `src/lib/badges/form-configs.ts:33`
- **問題**: `construction_license` と `insurance` が `BADGE_TYPE_CONFIGS` に未登録。`expiresInDays`、`reviewGuidance`、`rejectionPresets` がない
- **推奨**: 全5バッジ種別を登録し、`Partial<Record<...>>` → `Record<NewBadgeType, BadgeTypeConfig>` に変更

### R4. NEW_BADGE_TYPES 配列の重複 [品質]
- **ファイル**: `CompanyBadgeSection.tsx:7`, `company/badges/page.tsx:19`, `apply/page.tsx:7`
- **推奨**: `@/lib/badges/config` から単一エクスポート

### R5. ステータスラベル定数の重複 [品質]
- **ファイル**: 3箇所 (company/badges, admin/badge-applications, admin/[id])
- **推奨**: 共通定数として抽出

### R6. バッジ描画ロジックの重複 [品質]
- **ファイル**: `BadgeDisplay.tsx`, `CompanyBadgeSection.tsx`, `company/badges/page.tsx`
- **問題**: 各実装で非 verified 状態の扱いが微妙に異なる
- **推奨**: `<BadgePill badge={UnifiedBadgeInfo} />` コンポーネントの抽出

### R7. 承認/差し戻し時の document_urls 先行クリア [セキュリティ]
- **ファイル**: `src/lib/badges/service.ts:256-259`
- **問題**: document_urls を先に空配列に更新してからストレージ削除。削除失敗時に URL が消えて orphan cleanup が回収不可
- **推奨**: 削除成功後に URL をクリアするか、失敗時は URL を保持

### R8. 全ルートで createAdminClient による RLS バイパス [セキュリティ]
- **問題**: 全 badge API ルートが service_role で DB アクセス。認可チェックはアプリケーションコードのみ。1箇所の漏れ（Issue #8 の IDOR のように）で直接脆弱性になる
- **推奨**: ユーザー向けエンドポイントは RLS を防御層として活用

### R9. 認証ボイラープレートの重複 [品質]
- **問題**: `getCurrentUser()` + null check + phone_verified check + company_id check が全ルートで 8-15 行反復
- **推奨**: `requireAuthenticatedCompanyAdmin()` / `requireAuthenticatedCompanyMember()` ミドルウェア

### R10. 検索の badge count / filter 不整合 [品質]
- **ファイル**: `supabase/migrations/20260316100010_update_search_rpc_badges.sql`
- **問題**: `p_has_any_badge` フィルタは grace period 内の expired を含むが、`verified_badge_count` は verified のみ。UX 上、バッジありでフィルタされた企業が 0 件表示になる
- **推奨**: 一貫したポリシーに統一

### R11. 全角数字の正規化関数の重複 [品質]
- **ファイル**: `src/lib/nta/matching.ts`, `src/lib/badges/construction-license.ts`
- **推奨**: `src/lib/utils/normalize.ts` に共通化

### R12. サーバー側の badgeType 別 formData バリデーション欠落 [セキュリティ] (codex-security 指摘)
- **ファイル**: `src/app/api/badge-applications/route.ts:60-80`
- **問題**: `POST /api/badge-applications` は `badgeType` の存在しか検証せず、`formData` の必須項目・型・書類枚数下限を検証していない。`badgeType=ccus` で `documents=[]`, `formData={}` でも申請が作成される。管理者の見落としと組み合わさると不正バッジ付与につながる
- **推奨**: `BADGE_TYPE_CONFIGS` の server-side validator を route 内で必須呼び出し化。書類必須バッジは documents=0 を reject

### R13. 承認/差し戻しの TOCTOU race 対策強化 [セキュリティ] (codex-security 指摘)
- **ファイル**: `src/lib/badges/service.ts:252-264`
- **問題**: 楽観的ロック（`.eq('status', application.status)`）の更新結果（0件更新）を明示検証していない。`.single()` の throw で事実上防がれているが、エラーメッセージが不適切（500 ではなく 409 を返すべき）
- **推奨**: UPDATE の返却行数を明示チェックし、0件なら `409 Conflict` を返す。理想的には DB transaction/RPC で `badge_applications` と `company_badges` の更新を原子的に実行

### R14. ファイルアップロードの MIME 偽装対策 [セキュリティ] (codex-security 指摘)
- **ファイル**: `src/lib/badges/document-service.ts:34-52`
- **問題**: `file.type` (client 提供の Content-Type) のみで MIME 判定。magic bytes による実体検証なし。悪性 PDF や偽装ファイルの持ち込みが可能
- **推奨**: upload 前に magic bytes を検証。署名付き URL 配布時は `Content-Disposition: attachment` を設定

---

## 軽微

- `confirm()` をクリティカルな操作に使用（承認ボタン）— カスタムダイアログ推奨
- `setTimeout(() => router.push(...), 1500)` がアンマウント後に実行される可能性
- ドロップゾーンにキーボードアクセシビリティなし（tabIndex, role, onKeyDown）
- モーダルに focus trap / Escape キー対応なし
- `BadgeCheckIcon` SVG に aria-label なし
- Admin 検索に debounce なし（キーストロークごとにフェッチ）
- Cron ジョブのバッジ期限切れ処理が個別 UPDATE（バルク UPDATE 推奨）
- NTA API レート制限のタイムスタンプを fetch 前に設定（fetch 失敗時も次回待機が発生）

---

## テストカバレッジ

### 充実している領域
- NTA バリデーション、マッチング、クライアント
- 建設業許可バッジ（48の authority code、29の license type）
- グリーンサイトバリデーション（型強制攻撃テスト含む）
- BadgeDisplay / CompanyBadgeSection の全7バッジ種別テスト
- 検索バリデーション

### 不足している領域
- NTA API 障害時の手動審査フォールバック
- 承認/差し戻し API ルートの単体テスト
- `companies/[id]/badges` の認可テスト
- Insurance バッジのバリデーション関数（存在しない）
- CCUS の `buildCcusMetadata` に不正な `documentType` を渡すテスト

---

## 総評

バッジインフラの基盤設計（統一ビュー、DB スキーマ、申請/審査フロー）は堅実。NTA API 統合や検索フィルタ拡張も適切に実装されている。ただし、company_badges の update/upsert 問題・CRON_SECRET のタイミング攻撃・ILIKE インジェクション等のセキュリティ/バグ 9件を修正した。重複コードの整理（Admin レビューコンポーネント統合、ハンドラ共通化）は将来タスクとして推奨。
