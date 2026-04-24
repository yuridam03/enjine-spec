# Task 30: 評価・レビュー機能実装 Plan

**日付:** 2026-03-14
**タグ:** review, rating, company-profile, notification, api, ui
**ステータス:** Draft

---

## 背景 / 目的

建設円陣アプリにおいて、案件完了後に取引相手の企業を評価する機能を実装する。
5段階評価とコメントによるレビューを投稿でき、企業プロフィールに公開表示される。
平均評価スコアが自動計算され、企業の信頼性判断の指標として機能する。

**対応する要件（Requirement 10）:**
- AC1: 案件完了後、双方の企業が5段階評価とコメントを投稿できる
- AC2: 評価は企業プロフィールに公開表示される
- AC3: 平均評価スコアが自動計算される

## 非ゴール（今回やらないこと）

- レビューの編集・削除機能（要件に記載なし）
- 管理者によるレビュー管理（不適切レビューの非公開化等）
- レビューへの返信機能
- レビューの通報機能
- カテゴリ別評価（品質・コミュニケーション・納期等の細分化）
- LINE プッシュ通知でのレビュー通知（タスク 23 の範囲で拡張可能）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ作成済み: `reviews` テーブル、`companies.average_rating` カラム
  - RLS ポリシー: `reviews_select` (全員参照可), `reviews_insert` (自社のみ INSERT)
  - `generate_prefixed_id('rev')` で ID 生成
- [2026-03-13_task15-project-crud-api.md](./2026-03-13_task15-project-crud-api.md)
  - 案件 CRUD API パターン（認証・バリデーション・レスポンス変換）
  - `projectRowToResponse()` ヘルパー
  - `isValidPrefixedId()` による ID 形式検証
- [2026-03-13_task19-application-feature.md](./2026-03-13_task19-application-feature.md)
  - 応募作成 API（`POST /api/applications`）— 応募の存在確認パターン
  - `applicationRowToResponse()` ヘルパー
- [2026-03-13_task20-application-management-matching.md](./2026-03-13_task20-application-management-matching.md)
  - 応募承認フロー — `status='approved'` のマッチング成立確認パターン
  - `approve_application` RPC 関数（トランザクションパターン）
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - 企業 CRUD API の統一パターン確立

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（`reviews` テーブル、`companies.average_rating`）
- API Routes は `getCurrentUser()` で認証を行う（タスク 8 で確立済み）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス）
- 全 API エンドポイントで `phone_verified` チェックを必須とする（Req 1 AC4 準拠）
- レビュー対象は `closed` ステータスの案件のみ（案件完了後）
- レビュアーとターゲットは同一案件に関与した企業に限定
- `UNIQUE(project_id, reviewer_company_id)` — 1案件につきレビュアー企業は1件のみ投稿可能
- ID プレフィックス: `rev`（`ID_PREFIXES.review`）
- Pure Tailwind CSS（コンポーネントライブラリ不使用）
- モバイルファーストレスポンシブデザイン

---

## 設計方針

### レビュー投稿の資格条件

レビューを投稿できるのは、以下の全条件を満たす場合のみ:

1. 案件のステータスが `closed`（完了済み）
2. レビュアー企業が案件に関与している:
   - 案件投稿企業（`projects.company_id == user.company_id`）
   - OR 承認済み応募企業（`applications.applicant_company_id == user.company_id AND status='approved'`）
3. ターゲット企業も同一案件に関与している（レビュアーの反対側）
4. レビュアー企業 ≠ ターゲット企業（自社レビュー不可）
5. 同一案件で未レビュー（UNIQUE 制約）

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| POST | `/api/reviews` | レビュー投稿 | 認証済み + phone_verified + 企業所属 |
| GET | `/api/companies/[id]/reviews` | 企業のレビュー一覧取得 | 認証済み + phone_verified |
| GET | `/api/projects/[id]/review-status` | 案件のレビュー状態確認 | 認証済み + phone_verified + 企業所属 |

### レビュー投稿フロー（POST /api/reviews）

```
POST /api/reviews
Body: { projectId, targetCompanyId, rating, comment? }
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403「企業未所属」）
4. 入力バリデーション:
   - projectId: 必須、prefixed ID 形式（prj_*）
   - targetCompanyId: 必須、prefixed ID 形式（cmp_*）
   - rating: 必須、整数、1〜5
   - comment: 任意、文字列、1〜1000文字（[...comment].length でマルチバイト対応）
5. 案件取得 + ステータス確認（closed のみ受付、それ以外 → 400）
6. レビュアー企業の案件関与チェック:
   a. project.company_id == user.company_id → OK（案件投稿企業）
   b. applications WHERE project_id AND applicant_company_id == user.company_id AND status='approved' → OK
   c. いずれでもない → 403
7. ターゲット企業の案件関与チェック:
   a. target_company_id == project.company_id → OK（案件投稿企業がターゲット）
   b. applications WHERE project_id AND applicant_company_id == target_company_id AND status='approved' → OK
   c. いずれでもない → 400「対象企業はこの案件に関与していません」
8. レビュアー ≠ ターゲット チェック（同一 → 400「自社をレビューできません」）
9. 重複レビューチェック（アプリ層、UNIQUE 制約の手前でフレンドリーなエラーを返す）
10. DB INSERT（id は generatePrefixedId(ID_PREFIXES.review)）
11. average_rating 再計算（DB トリガーで自動実行）
12. 通知送信: createNotificationsForCompany() で review_received 通知（best-effort）
13. レスポンス: 201 Created + レビューデータ
```

### レビュー一覧取得フロー（GET /api/companies/[id]/reviews）

```
GET /api/companies/[id]/reviews?limit=20&cursor=...
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. ID 形式チェック（isValidPrefixedId(id, 'cmp')、不正 → 404）
4. 企業存在チェック（not found → 404）
5. reviews SELECT WHERE target_company_id = id
   - JOIN: companies（reviewer企業名）、projects（案件タイトル）
6. ソート: created_at DESC
7. ページネーション: カーソルベース（created_at|id 複合）
   - limit: 1〜50、デフォルト 20
   - cursor: "created_at|id" 形式
8. レスポンス: 200 OK + { reviews: [...], nextCursor: string | null }
```

### レビュー状態確認フロー（GET /api/projects/[id]/review-status）

```
GET /api/projects/[id]/review-status
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. company_id チェック（null → 403）
4. ID 形式チェック（isValidPrefixedId(id, 'prj')）
5. 案件取得 + ステータス確認
6. 自社の案件関与チェック（投稿企業 or 承認済み応募企業）
7. 自社の既存レビュー確認
8. レビュー可能なターゲット企業一覧を算出:
   - 自社が案件投稿企業 → 承認済み応募企業一覧
   - 自社が承認済み応募企業 → 案件投稿企業
9. レスポンス: 200 OK
```

**レスポンス形式:**

```typescript
{
  canReview: boolean          // レビュー投稿可能か
  hasReviewed: boolean        // 既にレビュー済みか
  existingReview: {           // 既存レビュー（hasReviewed=true の場合）
    id: string
    targetCompanyId: string
    targetCompanyName: string
    rating: number
    comment: string | null
    createdAt: string
  } | null
  eligibleTargets: {          // レビュー可能なターゲット企業一覧
    id: string
    name: string
  }[]
  projectStatus: string       // 案件ステータス（closed でなければ canReview=false）
}
```

### レビュー投稿レスポンス形式

```typescript
{
  review: {
    id: string
    projectId: string
    reviewerCompanyId: string
    targetCompanyId: string
    rating: number
    comment: string | null
    createdAt: string
  }
}
```

### レビュー一覧レスポンス形式

```typescript
{
  reviews: {
    id: string
    projectId: string
    projectTitle: string          // JOIN で取得
    reviewerCompanyId: string
    reviewerCompanyName: string   // JOIN で取得
    reviewerCompanyLogoUrl: string | null  // JOIN で取得
    targetCompanyId: string
    rating: number
    comment: string | null
    createdAt: string
  }[]
  nextCursor: string | null
  averageRating: number          // 企業の現在の平均評価（companies.average_rating）
  totalReviewCount: number       // 総レビュー数
}
```

### 入力バリデーション

```typescript
interface CreateReviewInput {
  projectId: string       // 必須、prj_* 形式
  targetCompanyId: string // 必須、cmp_* 形式
  rating: number          // 必須、整数、1〜5
  comment?: string        // 任意、1〜1000文字（マルチバイト対応）
}
```

### average_rating 自動再計算

DB トリガーで reviews テーブルへの INSERT 時に自動再計算する。

```sql
CREATE OR REPLACE FUNCTION update_company_average_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE companies
  SET average_rating = (
    SELECT COALESCE(ROUND(AVG(rating)::NUMERIC, 1), 0)
    FROM reviews
    WHERE target_company_id = NEW.target_company_id
  )
  WHERE id = NEW.target_company_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_update_average_rating
  AFTER INSERT ON reviews
  FOR EACH ROW
  EXECUTE FUNCTION update_company_average_rating();
```

**設計判断: アプリ層計算ではなく DB トリガーを採用する理由:**
- 整合性保証: アプリケーション層のバグで計算漏れが起きない
- パフォーマンス: INSERT 時に同一トランザクションで完結
- シンプルさ: API 側で再計算ロジックを持つ必要がない
- `SECURITY DEFINER` + `SET search_path = public` で安全に実行

### 通知

**レビュー受信時（`review_received`）:**

```typescript
// NotificationType に 'review_received' を追加
createNotificationsForCompany({
  companyId: targetCompanyId,
  type: 'review_received',
  title: 'レビューが投稿されました',
  body: `案件「${project.title}」に関するレビューが投稿されました。`,
  referenceId: review.id,
})
```

通知は best-effort（失敗してもレビュー投稿は成功とする）。

### UI 設計

#### 1. レビュー促進 UI（案件詳細画面）

案件ステータスが `closed` かつ自社が関与企業の場合、案件詳細画面にレビュー促進セクションを表示。

**表示条件の分岐:**

| 条件 | 表示 |
|------|------|
| 案件が closed でない | レビューセクション非表示 |
| 自社が案件に関与していない | レビューセクション非表示 |
| 自社が関与 + 未レビュー | レビュー投稿フォーム表示 |
| 自社が関与 + レビュー済み | 投稿済みレビュー表示（読み取り専用） |

**レビュー投稿フォーム:**
- ターゲット企業選択（eligibleTargets から。1社の場合は自動選択）
- 星評価（1〜5、タップ/クリックで選択）
- コメント入力（任意、テキストエリア、文字数カウンタ付き、1000文字上限）
- 「レビューを投稿」ボタン
- 投稿成功後: フォームを投稿済み表示に切り替え

#### 2. レビュー一覧表示（企業プロフィール）

企業プロフィール画面にレビューセクションを追加。

**表示内容:**
- 平均評価スコア + 総レビュー数（ヘッダー）
- 各レビューカード:
  - レビュアー企業名 + ロゴ
  - 星評価（視覚表示）
  - コメント（ある場合）
  - 案件タイトル
  - 投稿日時
- 「もっと見る」ボタン（20件超の場合、カーソルページネーション）
- レビューが0件の場合: 「まだレビューはありません」

#### 3. 星評価コンポーネント（StarRating）

- 表示モード: 読み取り専用（レビュー一覧で使用）
- 入力モード: クリック/タップで1〜5を選択（レビュー投稿で使用）
- 半星表示なし（整数のみ）
- アクセシビリティ: aria-label 付き

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| **DB マイグレーション** | |
| `supabase/migrations/2026031400XX_create_update_average_rating_trigger.sql` | average_rating 自動再計算トリガー |
| **API レイヤー** | |
| `src/lib/reviews/validation.ts` | レビュー入力バリデーション |
| `src/lib/reviews/helpers.ts` | DB行→レスポンス変換（snake→camel）、型定義 |
| `src/app/api/reviews/route.ts` | POST /api/reviews（レビュー投稿） |
| `src/app/api/companies/[id]/reviews/route.ts` | GET（企業のレビュー一覧取得） |
| `src/app/api/projects/[id]/review-status/route.ts` | GET（レビュー状態確認） |
| **UI レイヤー** | |
| `src/components/reviews/StarRating.tsx` | 星評価コンポーネント（表示・入力兼用） |
| `src/components/reviews/ReviewForm.tsx` | レビュー投稿フォーム（Client Component） |
| `src/components/reviews/ReviewPrompt.tsx` | レビュー促進セクション（Client Component） |
| `src/components/reviews/ReviewList.tsx` | レビュー一覧表示（Client Component） |
| **テスト** | |
| `src/__tests__/unit/reviews/validation.test.ts` | バリデーション関数の単体テスト |
| `src/__tests__/integration/reviews/review.test.ts` | レビュー API 統合テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/types/domain.ts` | `NotificationType` に `'review_received'` を追加 |
| `src/app/(protected)/projects/[id]/page.tsx` | レビュー促進セクション（ReviewPrompt）を追加 |
| `src/components/projects/CompanyProfile.tsx` | レビュー一覧（ReviewList）を追加 |

### 再利用する既存コード

| ファイル | 再利用内容 |
|---------|-----------|
| `src/lib/auth/session.ts` | `getCurrentUser()` — ユーザー認証 |
| `src/lib/supabase/admin.ts` | `createAdminClient()` — RLS バイパス DB 操作 |
| `src/lib/id.ts` | `generatePrefixedId(ID_PREFIXES.review)`, `isValidPrefixedId()` |
| `src/lib/notifications/service.ts` | `createNotificationsForCompany()` — 企業全ユーザー通知 |

---

## サブタスク分割

実装ステップ数（10）と推定変更ファイル数（15）が閾値を超えるため、2つのサブPlanに分割する。

| # | サブPlan | 概要 | 状態 |
|---|---------|------|------|
| 1 | [docs/plans/2026-03-14_task30-review-rating-1_backend.md](./2026-03-14_task30-review-rating-1_backend.md) | API・DB・通知・テスト | 未着手 |
| 2 | [docs/plans/2026-03-14_task30-review-rating-2_frontend.md](./2026-03-14_task30-review-rating-2_frontend.md) | UI コンポーネント・画面統合・最終検証 | 未着手 |

---

## エラーハンドリング

| エラーケース | HTTP ステータス | メッセージ |
|-------------|----------------|-----------|
| 未認証 | 401 | Unauthorized |
| SMS 未認証 | 403 | Phone verification required |
| 企業未所属 | 403 | Company membership required |
| 案件に関与していない | 403 | Not involved in this project |
| 案件が closed でない | 400 | Reviews can only be submitted for closed projects |
| ターゲット企業が案件に関与していない | 400 | Target company is not involved in this project |
| 自社レビュー | 400 | Cannot review your own company |
| 入力バリデーションエラー | 400 | 具体的なエラーメッセージ |
| 重複レビュー | 409 | Already reviewed this project |
| 案件が見つからない | 404 | Project not found |
| 企業が見つからない | 404 | Company not found |
| ID 形式不正 | 404 | Not found |
| 不正 JSON リクエストボディ | 400 | Invalid JSON（`request.json()` 例外時に try/catch で捕捉） |
| DB エラー | 500 | ログ出力 |
| 通知送信失敗 | — | ログ出力、レビュー投稿は成功扱い（best-effort） |

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証、phone_verified チェック
2. **案件関与チェック**: レビュアーとターゲットが同一案件に関与していることを検証
3. **ステータス制約**: closed 案件のみレビュー可能（進行中の案件のレビュー防止）
4. **重複防止**: UNIQUE(project_id, reviewer_company_id) + アプリ層の事前チェック
5. **自社レビュー防止**: reviewer_company_id ≠ target_company_id を検証
6. **入力サニタイズ**: rating の範囲チェック（1-5）、comment の文字数制限（1000文字）
7. **DB トリガーの安全性**: `SECURITY DEFINER SET search_path = public` で実行
8. **phone_verified 必須**: 全 API エンドポイントで SMS 認証完了をチェック

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| タスク 19/20（応募・マッチング）が未実装の場合 | テストではシードデータで応募レコードを直接 INSERT。関与企業の判定ロジックは applications テーブルに依存するため、テーブルが存在すれば動作する |
| average_rating のトリガーが既存データと不整合 | トリガー作成後、全企業の average_rating を一括再計算する初期化クエリを実行 |
| 1案件1レビューの制約（UNIQUE(project_id, reviewer_company_id)）| 複数承認済み応募がある場合の制限を未決事項に記録。DB スキーマ変更が必要な場合は別タスク |
| レビュー内容の不適切表示 | 現時点では制御なし。管理者によるモデレーション機能は将来タスク |

**ロールバック**: 各サブタスクで個別コミット。DB トリガーは DROP で除去可能。新規ファイルのみのため `git revert` で安全に戻せる。

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| バリデーション | projectId/targetCompanyId の形式、rating 範囲、comment 文字数 |
| ヘルパー: snake→camel 変換 | 全フィールドの正確な変換 |

### 統合テスト（Vitest + Supabase ローカル）

サブPlan 1 の Step 6 で詳細テストケースを定義。

### 手動検証（開発環境）

1. closed 案件の詳細画面でレビュー促進セクションが表示されること
2. 星評価 + コメントでレビュー投稿 → 成功
3. 投稿後、レビュー済み表示に切り替わること
4. 同じ案件で再投稿 → 409 Conflict
5. ターゲット企業のプロフィールにレビューが表示されること
6. ターゲット企業の averageRating が更新されていること
7. 案件に関与していない企業はレビュー不可（403）
8. closed でない案件はレビュー不可（400）
9. モバイルレスポンシブ確認

---

## 未決事項

1. **1案件1レビュー制約**: UNIQUE(project_id, reviewer_company_id) により、案件投稿企業は複数の承認済み応募企業がいても1件しかレビューできない。requirements.md の「双方の企業が評価」は 1:1 を想定していると解釈。複数承認シナリオが頻繁に発生する場合は UNIQUE を (project_id, reviewer_company_id, target_company_id) に変更するスキーマ修正が必要（別タスク）。
2. **レビューの公開範囲**: RLS は全ユーザー参照可（`USING (true)`）。認証済みユーザーのみ API 経由でアクセス可能。未認証ユーザーへの公開は現時点では不要。
3. **レビュー投稿期限**: 案件 closed 後のレビュー投稿に期限を設けるか。現時点では期限なし。

---

## Codex レビュー結果（2026-03-14）

### 初回レビュー: NEEDS WORK

**指摘事項と対応:**

| # | 指摘 | 対応 |
|---|------|------|
| 1 | 既存データ向けの `average_rating` 初期再計算が実装ステップに未記載 | サブPlan 1 Step 2 にマイグレーション内での全企業再計算 SQL を追加 |
| 2 | `review_received` を通知一覧で表示するための既存 UI マッピング更新が欠如 | サブPlan 2 Step 5 に通知タイプ→ラベル/アイコン/遷移先マッピングの更新手順を追加 |
| 3 | マイグレーションファイル名 `2026031400XX` の `XX` が未確定 | 「実際のタイムスタンプで命名する」と明記 |
| 4 | カーソル形式不正時の扱いが不明 | 「不正形式の cursor は無視して先頭から返す」と明記 |
| 5 | `request.json()` が不正 JSON で例外を投げるケースの扱い | POST API に try/catch を追加、400 返却。エラーハンドリング表にも追加 |
| 6 | `review_received` 通知の未知タイプ fallback | サブPlan 2 Step 5 に既存 UI の fallback 確認手順を追加 |

---

## 実装 PR

_（実装後に記載）_
