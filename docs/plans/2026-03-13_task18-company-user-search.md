# Task 18: 企業・ユーザー検索機能実装 Plan

**日付:** 2026-03-13
**タグ:** search, company, user, api, ui, construction-records, availability, badges
**ステータス:** Draft (Codex レビュー指摘修正済み)

---

## 背景 / 目的

建設円陣アプリにおいて、案件を投稿した企業が適切な施工パートナーを見つけるための検索機能を実装する。
職種・資格・施工実績・受注意欲・所在地・対応可能日程・認証バッジなど多面的なフィルタで企業とユーザーを検索し、
受注意欲を軸としたデフォルトソートで「今すぐ仕事を受けたい企業」を上位に表示する。

**Requirements 準拠:**
- Req 6 AC1: 職種、保有資格、施工実績（内容・回数・年数）で企業・ユーザーを検索
- Req 6 AC2: 受注意欲で絞り込み
- Req 6 AC3: 企業の所在地、対応可能日程で絞り込み
- Req 6 AC4: 検索結果からユーザーの施工実績詳細と所属企業のプロフィールを確認
- Req 6 AC5: デフォルト表示順は受注意欲が高い順
- Req 6 AC6: 同じ受注意欲内では設定日が新しい順
- Req 6 AC7: 表示順を手動切替（受注意欲順 / 評価順 / 新着順）

**task.md タスク 18 スコープ:**
- 検索API
- デフォルト表示順・ソート切替
- 認証バッジでの絞り込み
- 検索結果一覧UI（バッジ表示含む）
- ユーザー詳細画面（施工実績・所属企業プロフィール）

## 非ゴール（今回やらないこと）

- 案件検索（タスク 17 — 別スコープ）
- 応募・オファー機能（タスク 19-20）
- メッセージ機能（タスク 21）
- レビュー・評価の投稿（タスク 30 — 検索結果での平均評価表示は含む）
- 紹介バッジの付与ロジック（タスク 31 — 検索結果でのバッジ表示は含む）
- 本人確認・反社チェックのフロー（タスク 28-29 — 検索結果でのバッジ表示は含む）
- 公開Webサイトの企業・ユーザーページ（タスク 37）
- フルテキスト検索（pg_trgm / FTS）の導入 — ILIKE で初期実装し、パフォーマンス問題が顕在化した段階で検討

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ作成済み（companies, users, construction_records, user_availability）
  - RLS ポリシー設定済み
  - インデックス作成済み（`idx_companies_status`, `idx_companies_receiving_interest`, `idx_users_company_id`, `idx_construction_records_user_id`）
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - API Route の認証パターン確立: `getCurrentUser()` + phone_verified チェック
  - admin client（service_role）使用パターン
  - `companyRowToResponse()` / `companyRowToPublicResponse()` ヘルパー
  - レスポンスの公開/非公開分岐設計
- [2026-03-13_task10-order-willingness.md](./2026-03-13_task10-order-willingness.md)
  - 受注意欲（receiving_interest）の3段階設計
  - 自動劣化 Cron Job
  - `idx_companies_receiving_interest` インデックス設計
- [2026-03-13_task12-user-profile-crud.md](./2026-03-13_task12-user-profile-crud.md)
  - ユーザープロフィール API 設計（GET /api/users/me, GET /api/users/[id]）
  - `userRowToPublicResponse()` — 公開フィールド: id, companyId, displayName, avatarUrl, jobCategory, qualifications, createdAt
  - 電話番号マスク処理
- [2026-03-13_task13-construction-portfolio.md](./2026-03-13_task13-construction-portfolio.md)
  - 施工実績 CRUD API 設計（GET /api/users/[userId]/construction-records）
  - `constructionRecordRowToResponse()` ヘルパー
  - 他ユーザーの施工実績取得: active 企業所属ユーザーのみ
- [2026-03-13_task14-availability-schedule.md](./2026-03-13_task14-availability-schedule.md)
  - 対応可能日程 API 設計（GET /api/users/me/availability）
  - `user_availability` テーブル: UNIQUE(user_id, available_date)
  - 他ユーザーの日程取得は本タスク（Task 18）で実装と明記

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- DB スキーマは design.md 準拠で作成済み（全テーブル）
- API Routes は `getCurrentUser()` で認証（task8 パターン踏襲）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス、app層で認可制御）
- バリデーションはインラインで実装（zod 未導入、task8 方針踏襲）
- モバイルファーストのレスポンシブデザイン（Requirement 11）
- 追加 UI ライブラリ不使用（Tailwind CSS のみ）
- **依存タスク**: Task 8, 12, 13, 14 が実装済みであること（ヘルパー関数・API パターンに依存）。未実装でも DB テーブルは存在するため、検索 API 自体は動作する

---

## 設計方針

### Req 12 AC3 と Req 6 の緊張関係（設計判断）

Req 12 AC3 は「企業データへのアクセスは所属ユーザーのみに制限」と定めている。
一方で Req 6（検索機能）は認証済みユーザーが企業情報を検索・閲覧できることを前提としている。

**採用方針: 公開フィールドのみ返却で両立**

この緊張関係は Task 8 で確立した `companyRowToPublicResponse()` パターンで解決済み:
- 検索結果には **公開フィールドのみ** 返却する（contactInfo, referralCode, constructionLicenseNumber, phoneNumber, lineUserId は除外）
- Req 12 AC3 の「アクセス制限」は、非公開フィールド（連絡先、紹介コード等）の保護を意味すると解釈する
- 公開プロフィール情報（企業名、所在地、得意分野、バッジ、評価等）は検索結果として提供可能
- Task 12 の `userRowToPublicResponse()` も同じ方針（id, companyId, displayName, avatarUrl, jobCategory, qualifications, createdAt のみ）

### 検索者のアクセス権（設計判断）

検索 API を利用するための条件:
- **必須**: JWT 認証済み + phone_verified = true
- **不要**: 検索者の企業所属（company_id）チェック

**根拠:**
- Req 6 のユーザーストーリーは「案件を投稿した企業のユーザー」が主語だが、検索機能自体は企業所属を前提条件としていない
- 初回登録直後（企業選択中）のユーザーにも検索を許可したほうが UX 上有利
- 企業所属チェックは将来的に必要になった場合に追加可能（phone_verified チェックの直後に挿入するだけ）

### 検索モデル: 企業中心 + ユーザー内包

検索結果は **企業（Company）を主単位** とし、各企業に所属するユーザー情報を内包して返す。

**根拠:**
- 受注意欲（デフォルトソート基準）は企業の属性
- 認証バッジ（本人確認・NO反社・紹介）は企業の属性
- 応募・オファーは企業単位（Requirement 7）
- ユーザーレベルのフィルタ（職種・資格・施工実績・日程）は「その条件を満たすユーザーがいる企業」を絞り込む

**ユーザーフィルタ適用時の返却ユーザー:**
- ユーザーレベルのフィルタが **ある** 場合: フィルタ条件に合致するユーザーのみを返却する（全ユーザーではなく、検索条件にマッチしたユーザーのみ表示）
- ユーザーレベルのフィルタが **ない** 場合: 企業の全 verified ユーザーを返却する

**検索フロー:**
```
[ユーザー] フィルタ設定 → GET /api/search/companies
  → 企業一覧（+ 所属ユーザー概要）を返却
  → 企業カード内のユーザーをクリック
  → ユーザー詳細画面（/search/users/[id]）
  → 施工実績 + 所属企業プロフィール表示
```

### 採用案: Supabase RPC 関数 + API Route

複数テーブル（companies, users, construction_records, user_availability）を跨ぐ複合検索は、
Supabase JS クライアントのクエリビルダーでは表現が困難（EXISTS サブクエリ、CASE ベースの ORDER BY）。

**PostgreSQL 関数（RPC）** で検索ロジックを実装し、API Route から呼び出す。

**利点:**
- 単一クエリで全フィルタ・ソート・ページネーションを処理（N+1 回避）
- PostgreSQL のクエリプランナーが最適な実行計画を選択
- WHERE 条件の共通化（CTE で COUNT と SELECT を共有）
- 既存パターン踏襲（`create_company_and_assign_admin` RPC と同じ SECURITY DEFINER パターン）

**代替案の見送り:**
- **Supabase JS クライアントの複数クエリ**: 3-4 回のラウンドトリップが必要、EXISTS の表現不可
- **Supabase の `.select()` JOIN**: 外部キーリレーション経由の JOIN は可能だが、結合テーブルでの条件フィルタやサブクエリに制約がある

---

## API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| GET | `/api/search/companies` | 企業・ユーザー検索 | 認証済み + SMS認証済み |
| GET | `/api/search/users/[id]` | ユーザー詳細取得（施工実績+企業プロフィール付き） | 認証済み + SMS認証済み |

### GET /api/search/companies — 企業・ユーザー検索

#### クエリパラメータ

| パラメータ | 型 | 説明 | バリデーション |
|-----------|-----|------|-------------|
| `jobCategory` | string | 職種（部分一致 ILIKE） | 最大100文字 |
| `qualifications` | string | 資格（カンマ区切り、配列 overlap `&&`） | 各要素最大100文字、最大10件 |
| `constructionContent` | string | 施工実績の内容（部分一致 ILIKE） | 最大200文字 |
| `constructionCountMin` | number | 施工実績の最小回数 | 1以上の整数 |
| `constructionExperienceMin` | number | 施工実績の最小経験年数 | 0以上の整数 |
| `receivingInterest` | string | 受注意欲フィルタ | `urgent` \| `soon` \| `if_timing` |
| `location` | string | 所在地（部分一致 ILIKE） | 最大200文字 |
| `availableFrom` | string | 対応可能日程の開始日 | YYYY-MM-DD |
| `availableTo` | string | 対応可能日程の終了日 | YYYY-MM-DD、`availableFrom` 以降 |
| `identityVerified` | boolean | 本人確認済みフィルタ | `true` のみ有効 |
| `antiSocialChecked` | boolean | NO反社フィルタ | `true` のみ有効 |
| `hasReferralBadge` | boolean | 紹介バッジ保持フィルタ | `true` のみ有効 |
| `sort` | string | ソート順 | `receiving_interest`（デフォルト）\| `rating` \| `newest` |
| `page` | number | ページ番号 | 1以上、デフォルト1 |
| `limit` | number | 1ページあたりの件数 | 1〜50、デフォルト20 |

#### レスポンス

```typescript
{
  companies: CompanySearchResult[]
  total: number
  page: number
  limit: number
}

interface CompanySearchResult {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  logoUrl: string | null
  photoUrls: string[]
  receivingInterest: ReceivingInterest
  receivingInterestSetAt: string  // ISO 8601
  identityVerificationStatus: VerificationStatus
  antiSocialCheckStatus: VerificationStatus
  referralBadge: ReferralBadge | null
  averageRating: number
  createdAt: string  // ISO 8601
  users: CompanyUserSummary[]
}

interface CompanyUserSummary {
  id: string
  displayName: string
  avatarUrl: string | null
  jobCategory: string | null
  qualifications: string[]
}
```

**公開フィールドのみ返却**（task8 の `companyRowToPublicResponse` と整合）:
- contactInfo, constructionLicenseNumber, referralCode, referralCount, rejectionReason は除外
- ユーザーの phoneNumber, lineUserId, role は除外

#### ソート仕様

| sort 値 | 第1ソート | 第2ソート |
|---------|---------|---------|
| `receiving_interest`（デフォルト） | 受注意欲: urgent(1) > soon(2) > if_timing(3) ASC | receiving_interest_set_at DESC |
| `rating` | average_rating DESC | receiving_interest 優先度 ASC |
| `newest` | created_at DESC | — |

#### 基本フィルタ（常時適用）

- `companies.status = 'active'` — 本登録企業のみ
- 各企業に `phone_verified = true` のユーザーが1人以上存在すること

### GET /api/search/users/[id] — ユーザー詳細取得

ユーザーの施工実績と所属企業プロフィールを含む詳細情報を返す。
Requirement 6 AC4 準拠。

#### レスポンス

```typescript
{
  user: {
    id: string
    displayName: string
    avatarUrl: string | null
    jobCategory: string | null
    qualifications: string[]
    companyId: string
    createdAt: string
  }
  constructionRecords: {
    id: string
    content: string
    count: number
    yearsOfExperience: number
    createdAt: string
    updatedAt: string
  }[]
  company: {
    id: string
    name: string
    address: string
    strengths: string | null
    specialties: string | null
    logoUrl: string | null
    photoUrls: string[]
    receivingInterest: ReceivingInterest
    receivingInterestSetAt: string
    identityVerificationStatus: VerificationStatus
    antiSocialCheckStatus: VerificationStatus
    referralBadge: ReferralBadge | null
    averageRating: number
    createdAt: string
  }
}
```

#### アクセス制御

- 対象ユーザーが存在し、`phone_verified = true` であること
- 対象ユーザーの所属企業が `status = 'active'` であること
- 上記を満たさない場合は 404 Not Found

---

## DB マイグレーション

### 新規: RPC 関数 `search_companies_and_users`

```sql
CREATE OR REPLACE FUNCTION public.search_companies_and_users(
  p_job_category TEXT DEFAULT NULL,
  p_qualifications TEXT[] DEFAULT NULL,
  p_construction_content TEXT DEFAULT NULL,
  p_construction_count_min INT DEFAULT NULL,
  p_construction_experience_min INT DEFAULT NULL,
  p_receiving_interest TEXT DEFAULT NULL,
  p_location TEXT DEFAULT NULL,
  p_available_from DATE DEFAULT NULL,
  p_available_to DATE DEFAULT NULL,
  p_identity_verified BOOLEAN DEFAULT FALSE,
  p_anti_social_checked BOOLEAN DEFAULT FALSE,
  p_has_referral_badge BOOLEAN DEFAULT FALSE,
  p_sort TEXT DEFAULT 'receiving_interest',
  p_limit INT DEFAULT 20,
  p_offset INT DEFAULT 0
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSON;
  v_total BIGINT;
  v_has_user_filters BOOLEAN;
BEGIN
  v_has_user_filters := (
    p_job_category IS NOT NULL
    OR p_qualifications IS NOT NULL
    OR p_construction_content IS NOT NULL
    OR p_construction_count_min IS NOT NULL
    OR p_construction_experience_min IS NOT NULL
    OR p_available_from IS NOT NULL
    OR p_available_to IS NOT NULL
  );

  -- CTE で検索条件を共通化
  WITH matching_companies AS (
    SELECT c.*
    FROM companies c
    WHERE c.status = 'active'
      -- 少なくとも1人の verified ユーザーが存在すること
      AND EXISTS (
        SELECT 1 FROM users u WHERE u.company_id = c.id AND u.phone_verified = true
      )
      -- 企業レベルフィルタ
      AND (p_receiving_interest IS NULL OR c.receiving_interest = p_receiving_interest)
      AND (p_location IS NULL OR c.address ILIKE '%' || p_location || '%')
      AND (NOT p_identity_verified OR c.identity_verification_status = 'verified')
      AND (NOT p_anti_social_checked OR c.anti_social_check_status = 'verified')
      AND (NOT p_has_referral_badge OR c.referral_badge IS NOT NULL)
      -- ユーザーレベルフィルタ（ユーザーフィルタがある場合のみ適用）
      AND (
        NOT v_has_user_filters
        OR EXISTS (
          SELECT 1 FROM users u
          WHERE u.company_id = c.id
            AND u.phone_verified = true
            AND (p_job_category IS NULL OR u.job_category ILIKE '%' || p_job_category || '%')
            AND (p_qualifications IS NULL OR u.qualifications && p_qualifications)
            -- 施工実績フィルタ
            AND (
              (p_construction_content IS NULL AND p_construction_count_min IS NULL AND p_construction_experience_min IS NULL)
              OR EXISTS (
                SELECT 1 FROM construction_records cr
                WHERE cr.user_id = u.id
                  AND (p_construction_content IS NULL OR cr.content ILIKE '%' || p_construction_content || '%')
                  AND (p_construction_count_min IS NULL OR cr.count >= p_construction_count_min)
                  AND (p_construction_experience_min IS NULL OR cr.years_of_experience >= p_construction_experience_min)
              )
            )
            -- 対応可能日程フィルタ
            AND (
              p_available_from IS NULL
              OR EXISTS (
                SELECT 1 FROM user_availability ua
                WHERE ua.user_id = u.id
                  AND ua.available_date >= p_available_from
                  AND (p_available_to IS NULL OR ua.available_date <= p_available_to)
              )
            )
        )
      )
  )
  -- トータル件数を取得
  SELECT COUNT(*) INTO v_total FROM matching_companies;

  -- ソート + ページネーション + ユーザー情報を付与
  SELECT json_agg(row_data ORDER BY sort_key1, sort_key2) INTO v_result
  FROM (
    SELECT
      json_build_object(
        'id', mc.id,
        'name', mc.name,
        'address', mc.address,
        'strengths', mc.strengths,
        'specialties', mc.specialties,
        'logo_url', mc.logo_url,
        'photo_urls', mc.photo_urls,
        'receiving_interest', mc.receiving_interest,
        'receiving_interest_set_at', mc.receiving_interest_set_at,
        'identity_verification_status', mc.identity_verification_status,
        'anti_social_check_status', mc.anti_social_check_status,
        'referral_badge', mc.referral_badge,
        'average_rating', mc.average_rating,
        'created_at', mc.created_at,
        'users', (
          SELECT COALESCE(json_agg(json_build_object(
            'id', u.id,
            'display_name', u.display_name,
            'avatar_url', u.avatar_url,
            'job_category', u.job_category,
            'qualifications', u.qualifications
          ) ORDER BY u.created_at), '[]'::json)
          FROM users u
          WHERE u.company_id = mc.id AND u.phone_verified = true
            -- ユーザーフィルタがある場合、条件に合致するユーザーのみ返却
            AND (NOT v_has_user_filters OR (
              (p_job_category IS NULL OR u.job_category ILIKE '%' || p_job_category || '%')
              AND (p_qualifications IS NULL OR u.qualifications && p_qualifications)
              AND (
                (p_construction_content IS NULL AND p_construction_count_min IS NULL AND p_construction_experience_min IS NULL)
                OR EXISTS (
                  SELECT 1 FROM construction_records cr
                  WHERE cr.user_id = u.id
                    AND (p_construction_content IS NULL OR cr.content ILIKE '%' || p_construction_content || '%')
                    AND (p_construction_count_min IS NULL OR cr.count >= p_construction_count_min)
                    AND (p_construction_experience_min IS NULL OR cr.years_of_experience >= p_construction_experience_min)
                )
              )
              AND (
                p_available_from IS NULL
                OR EXISTS (
                  SELECT 1 FROM user_availability ua
                  WHERE ua.user_id = u.id
                    AND ua.available_date >= p_available_from
                    AND (p_available_to IS NULL OR ua.available_date <= p_available_to)
                )
              )
            ))
        )
      ) AS row_data,
      -- ソートキー
      CASE
        WHEN p_sort = 'rating' THEN (-COALESCE(mc.average_rating, 0))::FLOAT
        WHEN p_sort = 'newest' THEN (-EXTRACT(EPOCH FROM mc.created_at))::FLOAT
        ELSE (CASE mc.receiving_interest
          WHEN 'urgent' THEN 1 WHEN 'soon' THEN 2 ELSE 3 END)::FLOAT
      END AS sort_key1,
      CASE
        WHEN p_sort = 'rating' THEN
          (CASE mc.receiving_interest WHEN 'urgent' THEN 1 WHEN 'soon' THEN 2 ELSE 3 END)::FLOAT
        WHEN p_sort IS NULL OR p_sort = 'receiving_interest' THEN
          (-EXTRACT(EPOCH FROM mc.receiving_interest_set_at))::FLOAT
        ELSE 0::FLOAT
      END AS sort_key2
    FROM matching_companies mc
    ORDER BY sort_key1 ASC, sort_key2 ASC
    LIMIT p_limit
    OFFSET p_offset
  ) sub;

  RETURN json_build_object(
    'companies', COALESCE(v_result, '[]'::json),
    'total', v_total
  );
END;
$$;

-- 実行権限の制限（SECURITY DEFINER のため）
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users FROM anon;
REVOKE EXECUTE ON FUNCTION public.search_companies_and_users FROM authenticated;
GRANT EXECUTE ON FUNCTION public.search_companies_and_users TO service_role;
```

### 新規: 検索パフォーマンス用インデックス（任意）

初期段階ではデータ量が少ないため既存インデックスで十分だが、
データ増加に備えて以下のインデックスを追加する。

```sql
-- users.qualifications の配列 overlap 検索用 GIN インデックス
CREATE INDEX IF NOT EXISTS idx_users_qualifications_gin
  ON users USING GIN (qualifications);

-- user_availability の日程範囲検索用複合インデックス
CREATE INDEX IF NOT EXISTS idx_user_availability_user_date
  ON user_availability (user_id, available_date);
```

---

## UI 設計

### 検索ページ (`/search`)

ミドルウェアの `PROTECTED_ROUTES` に `/search` を追加（認証済み + SMS認証済み必須）。

#### レイアウト

```
┌─────────────────────────────────────────────┐
│ ヘッダー / ナビゲーション                       │
├──────────┬──────────────────────────────────┤
│ フィルタ  │ 検索結果                          │
│ パネル   │ ┌──────────────────────────────┐  │
│          │ │ ソート: [受注意欲順 ▼]         │  │
│ 職種     │ ├──────────────────────────────┤  │
│ [______] │ │ ┌────────────────────────┐   │  │
│          │ │ │ 企業A ★4.2            │   │  │
│ 資格     │ │ │ 東京都渋谷区          │   │  │
│ [______] │ │ │ [✓本人確認] [紹介ゴールド] │   │  │
│          │ │ │ 🔴今すぐ欲しい         │   │  │
│ 受注意欲  │ │ │ ├ 山田太郎 大工        │   │  │
│ □今すぐ   │ │ │ ├ 田中次郎 電気工事    │   │  │
│ □少し先   │ │ │ └────────────────────────┘   │  │
│          │ │ │ ...                         │  │
│ 所在地   │ │ ├──────────────────────────────┤  │
│ [______] │ │ │ < 1 2 3 ... 10 >            │  │
│          │ │ └──────────────────────────────┘  │
│ 認証バッジ│ │                                  │
│ □本人確認 │ │                                  │
│ □NO反社   │ │                                  │
│ □紹介     │ │                                  │
└──────────┴──────────────────────────────────┘
```

**モバイル表示:**
- フィルタパネルは画面上部にアコーディオン/ボトムシートで折りたたみ
- 結果リストはフルスクリーン幅

#### コンポーネント構成

```
src/app/(protected)/search/
  ├── page.tsx                       — 検索ページ（Server Component — 初期データ取得）
  └── SearchPageClient.tsx           — クライアントコンポーネント（フィルタ・ソート・ページネーション操作）

src/app/(protected)/search/users/[id]/
  └── page.tsx                       — ユーザー詳細ページ（Server Component）

src/components/search/
  ├── SearchFilters.tsx              — フィルタパネル
  ├── CompanySearchCard.tsx          — 企業カード（検索結果の1アイテム）
  ├── UserSummaryItem.tsx            — 企業カード内のユーザー概要行
  ├── SearchSortSelector.tsx         — ソート選択ドロップダウン
  ├── SearchPagination.tsx           — ページネーション
  ├── BadgeDisplay.tsx               — 認証バッジ表示コンポーネント
  └── UserDetailView.tsx             — ユーザー詳細表示コンポーネント
```

### ユーザー詳細ページ (`/search/users/[id]`)

```
┌─────────────────────────────────────┐
│ ← 検索結果に戻る                      │
├─────────────────────────────────────┤
│ [アバター] 山田 太郎                  │
│ 職種: 大工                           │
│ 資格: 一級建築士, 電気工事士           │
├─────────────────────────────────────┤
│ 施工実績                             │
│ ┌───────────────────────────────┐   │
│ │ 木造住宅新築  50件  経験15年   │   │
│ │ マンション改修 30件  経験10年  │   │
│ └───────────────────────────────┘   │
├─────────────────────────────────────┤
│ 所属企業                             │
│ ┌───────────────────────────────┐   │
│ │ 株式会社○○建設                 │   │
│ │ 東京都渋谷区...                │   │
│ │ [✓本人確認] [NO反社] ★4.2     │   │
│ │ 得意分野: 木造建築              │   │
│ └───────────────────────────────┘   │
└─────────────────────────────────────┘
```

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| `supabase/migrations/20260313100000_search_companies_rpc.sql` | RPC 関数 + インデックス |
| `src/app/api/search/companies/route.ts` | GET — 企業・ユーザー検索 API |
| `src/app/api/search/users/[id]/route.ts` | GET — ユーザー詳細取得 API |
| `src/lib/search/validation.ts` | 検索パラメータバリデーション |
| `src/lib/search/helpers.ts` | RPC 結果→レスポンス変換（snake→camel） |
| `src/app/(protected)/search/page.tsx` | 検索ページ（Server Component） |
| `src/app/(protected)/search/SearchPageClient.tsx` | 検索クライアントコンポーネント |
| `src/app/(protected)/search/users/[id]/page.tsx` | ユーザー詳細ページ |
| `src/components/search/SearchFilters.tsx` | フィルタパネル |
| `src/components/search/CompanySearchCard.tsx` | 企業カード |
| `src/components/search/UserSummaryItem.tsx` | ユーザー概要行 |
| `src/components/search/SearchSortSelector.tsx` | ソート選択 |
| `src/components/search/SearchPagination.tsx` | ページネーション |
| `src/components/search/BadgeDisplay.tsx` | バッジ表示 |
| `src/components/search/UserDetailView.tsx` | ユーザー詳細表示 |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/middleware.ts` | PROTECTED_ROUTES に `/search` を追加 |

### テストファイル（新規作成）

| ファイル | 内容 |
|---------|------|
| `src/__tests__/unit/search/validation.test.ts` | 検索パラメータバリデーションの単体テスト |
| `src/__tests__/unit/search/helpers.test.ts` | レスポンス変換ヘルパーの単体テスト |
| `src/__tests__/integration/search/companies.test.ts` | 検索 API の統合テスト |
| `src/__tests__/integration/search/user-detail.test.ts` | ユーザー詳細 API の統合テスト |

---

## 実装ステップ

### Step 1: DB マイグレーション（RPC 関数 + インデックス）

`supabase/migrations/20260313100000_search_companies_rpc.sql` を作成。

内容:
1. `search_companies_and_users` RPC 関数を定義（設計方針セクション参照）
2. 関数実行権限を service_role のみに制限
3. GIN インデックス（users.qualifications）を追加
4. 複合インデックス（user_availability.user_id, available_date）を追加

`npx supabase db reset` で適用確認。

**検証**: マイグレーション適用エラーなし。RPC 関数がダミーデータで正常動作すること。

**コミット可能ポイント**: `feat: add search RPC function and indexes for company-user search`

### Step 2: 検索パラメータバリデーション

`src/lib/search/validation.ts`:

```typescript
interface SearchCompaniesParams {
  jobCategory: string | null
  qualifications: string[] | null
  constructionContent: string | null
  constructionCountMin: number | null
  constructionExperienceMin: number | null
  receivingInterest: string | null
  location: string | null
  availableFrom: string | null
  availableTo: string | null
  identityVerified: boolean
  antiSocialChecked: boolean
  hasReferralBadge: boolean
  sort: 'receiving_interest' | 'rating' | 'newest'
  page: number
  limit: number
}

function validateSearchParams(
  searchParams: URLSearchParams
): SearchCompaniesParams | { error: string }
```

バリデーションルール:
- 文字列パラメータ: trim、空文字は null に変換
- `qualifications`: カンマ区切り → 配列変換、各要素 trim、空要素除去、最大10件。**空配列は null に正規化**（`[]` → `null`）
- `constructionCountMin` / `constructionExperienceMin`: 非負整数
- `receivingInterest`: `urgent` | `soon` | `if_timing` のいずれか（それ以外は 400）
- `availableFrom` / `availableTo`: YYYY-MM-DD 形式、from <= to。**`availableTo` のみ指定（`availableFrom` なし）は無視**（`availableTo` を null に正規化）。理由: 開始日なしの終了日フィルタは意味をなさないため
- `sort`: `receiving_interest` | `rating` | `newest`（デフォルト: `receiving_interest`）
- `page`: 1以上の整数（デフォルト: 1）
- `limit`: 1〜50 の整数（デフォルト: 20）

テスト: `src/__tests__/unit/search/validation.test.ts`
- 全パラメータ未指定でデフォルト値
- 各パラメータの正常値
- 各パラメータの不正値でエラー
- qualifications のカンマ区切り解析
- qualifications 空配列（`""` や `","` のみ）→ null に正規化
- availableFrom > availableTo でエラー
- availableTo のみ指定（availableFrom なし）→ availableTo が null に正規化
- sort の無効値でエラー
- page / limit の範囲外でエラー

**検証**: テスト全通過。

**コミット可能ポイント**: `feat: add search parameter validation`

### Step 3: レスポンス変換ヘルパー

`src/lib/search/helpers.ts`:

```typescript
// RPC の JSON 結果 → CompanySearchResult[] 変換
function searchResultToResponse(rpcResult: unknown): {
  companies: CompanySearchResult[]
  total: number
}

// ユーザー詳細レスポンス構築
function buildUserDetailResponse(
  user: Record<string, unknown>,
  records: Record<string, unknown>[],
  company: Record<string, unknown>
): UserDetailResponse
```

snake_case → camelCase の変換を行う。
Task 8 の `companyRowToPublicResponse` / Task 12 の `userRowToPublicResponse` と
整合するフィールドセットを使用する。

テスト: `src/__tests__/unit/search/helpers.test.ts`
- snake→camel 変換の正確性
- null / 空配列のハンドリング
- 非公開フィールドが含まれないこと

**検証**: テスト全通過 + 型チェック通過。

### Step 4: GET /api/search/companies 実装

`src/app/api/search/companies/route.ts`:

```typescript
export async function GET(request: NextRequest) {
  // 1. 認証
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  // 2. パラメータバリデーション
  const { searchParams } = new URL(request.url)
  const validated = validateSearchParams(searchParams)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 3. RPC 呼び出し
  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('search_companies_and_users', {
    p_job_category: validated.jobCategory,
    p_qualifications: validated.qualifications,
    p_construction_content: validated.constructionContent,
    p_construction_count_min: validated.constructionCountMin,
    p_construction_experience_min: validated.constructionExperienceMin,
    p_receiving_interest: validated.receivingInterest,
    p_location: validated.location,
    p_available_from: validated.availableFrom,
    p_available_to: validated.availableTo,
    p_identity_verified: validated.identityVerified,
    p_anti_social_checked: validated.antiSocialChecked,
    p_has_referral_badge: validated.hasReferralBadge,
    p_sort: validated.sort,
    p_limit: validated.limit,
    p_offset: (validated.page - 1) * validated.limit,
  })

  if (error) {
    console.error('[search/companies] Search failed:', { userId: user.sub, error })
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }

  // 4. レスポンス変換
  const result = searchResultToResponse(data)

  return NextResponse.json({
    companies: result.companies,
    total: result.total,
    page: validated.page,
    limit: validated.limit,
  })
}
```

**検証**: curl テスト（フィルタなし、各フィルタ単独、複合フィルタ、ソート切替）。

**コミット可能ポイント**: `feat: implement company-user search API`

### Step 5: GET /api/search/users/[id] 実装

`src/app/api/search/users/[id]/route.ts`:

```typescript
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id } = await params
  const supabase = createAdminClient()

  // 1. ユーザー取得（phone_verified = true のみ）
  const { data: targetUser, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('id', id)
    .eq('phone_verified', true)
    .single()

  if (userError || !targetUser || !targetUser.company_id) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  // 2. 所属企業取得（active のみ）
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('*')
    .eq('id', targetUser.company_id)
    .eq('status', 'active')
    .single()

  if (companyError || !company) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  // 3. 施工実績取得
  const { data: records } = await supabase
    .from('construction_records')
    .select('*')
    .eq('user_id', id)
    .order('created_at', { ascending: false })

  // 4. レスポンス構築
  return NextResponse.json(
    buildUserDetailResponse(targetUser, records ?? [], company)
  )
}
```

**検証**: curl テスト（正常系、存在しないユーザー、non-active 企業ユーザー）。

**コミット可能ポイント**: `feat: implement user detail API for search`

### Step 6: 統合テスト

#### 検索 API テスト: `src/__tests__/integration/search/companies.test.ts`

| テスト | 検証内容 |
|--------|---------|
| フィルタなし検索 | active 企業のみ返却、デフォルトソート（受注意欲順） |
| 職種フィルタ | 該当職種のユーザーを持つ企業のみ返却 |
| 資格フィルタ | 該当資格のユーザーを持つ企業のみ返却 |
| 施工実績フィルタ（内容） | 内容部分一致 |
| 施工実績フィルタ（回数最小） | 回数条件を満たすユーザーの企業のみ |
| 施工実績フィルタ（経験年数最小） | 年数条件を満たすユーザーの企業のみ |
| 受注意欲フィルタ | 指定した受注意欲の企業のみ |
| 所在地フィルタ | 所在地部分一致 |
| 対応可能日程フィルタ | 指定期間に空きがあるユーザーの企業のみ |
| 本人確認バッジフィルタ | identity_verification_status=verified のみ |
| NO反社バッジフィルタ | anti_social_check_status=verified のみ |
| 紹介バッジフィルタ | referral_badge IS NOT NULL のみ |
| 複合フィルタ | 複数条件の AND 組み合わせ |
| ソート: 受注意欲順（デフォルト） | urgent → soon → if_timing 順、同レベルは set_at 新しい順 |
| ソート: 評価順 | average_rating DESC |
| ソート: 新着順 | created_at DESC |
| ページネーション | page=1, page=2 で異なる結果 |
| 上限超過ページ | 存在しないページで空結果 |
| provisional 企業の非表示 | status!='active' の企業が結果に含まれないこと |
| ユーザー0人の企業の非表示 | verified ユーザーがいない企業が除外されること |
| レスポンスに非公開フィールドが含まれないこと | contactInfo, referralCode 等が除外 |
| 未認証 | 401 Unauthorized |
| SMS 未認証 | 403 Forbidden |
| 無効なソート値 | 400 Bad Request |

#### ユーザー詳細 API テスト: `src/__tests__/integration/search/user-detail.test.ts`

| テスト | 検証内容 |
|--------|---------|
| 正常系 | ユーザー + 施工実績 + 企業情報が返却 |
| 施工実績なし | user + company は返却、constructionRecords は空配列 |
| 存在しないユーザー | 404 Not Found |
| phone_verified=false のユーザー | 404 Not Found |
| 企業未所属ユーザー | 404 Not Found |
| provisional 企業のユーザー | 404 Not Found |
| レスポンスに非公開フィールドが含まれないこと | phoneNumber, lineUserId 等が除外 |
| 未認証 | 401 Unauthorized |

**検証**: 全テスト通過。

**コミット可能ポイント**: `test: add search API integration tests`

### Step 7: UI コンポーネント実装

#### 7a: BadgeDisplay コンポーネント
認証バッジの統一表示コンポーネント。検索結果カード・ユーザー詳細画面で共用。

#### 7b: SearchFilters コンポーネント
フィルタパネル。各フィルタの入力 UI を提供し、`onFilterChange` でフィルタ変更を通知。
モバイルではアコーディオン/ドロワー形式で折りたたみ。

#### 7c: CompanySearchCard + UserSummaryItem コンポーネント
企業カード。企業名・所在地・バッジ・受注意欲・評価 + 所属ユーザー一覧を表示。
ユーザークリックで `/search/users/[id]` に遷移。

#### 7d: SearchSortSelector + SearchPagination コンポーネント
ソート切替ドロップダウン（受注意欲順/評価順/新着順）とページネーション UI。

#### 7e: 検索ページ統合
`/search` ページで全コンポーネントを統合。
- Server Component で初期データ取得（デフォルト検索結果）
- Client Component でフィルタ・ソート・ページ操作 → API 再呼び出し
- URL の searchParams と状態を同期（ブラウザの戻る/進むに対応）

**コミット可能ポイント**: `feat: implement search page UI with filters and results`

### Step 8: ユーザー詳細ページ実装

`/search/users/[id]` ページ（Server Component）:
- Server Component から直接 DB 問い合わせ（API Route を HTTP 経由で呼ばない）
  - 理由: Server Component は同一プロセスで実行されるため、HTTP ラウンドトリップは不要
  - **共有ロジック**: `src/lib/search/helpers.ts` に DB クエリ + アクセス制御のヘルパー関数 `fetchUserDetail(userId: string)` を配置し、API Route（Step 5）と Server Component の両方から呼び出す。これにより認可ロジックの重複を防ぐ
  - API Route（Step 5）も内部で `fetchUserDetail()` を呼び出す形にリファクタ
- ユーザープロフィール表示
- 施工実績一覧表示
- 所属企業プロフィール表示
- 「検索結果に戻る」リンク

**コミット可能ポイント**: `feat: implement user detail page for search results`

### Step 9: ミドルウェア更新

`src/middleware.ts` の `PROTECTED_ROUTES` に `/search` を追加。

**検証**: 未認証ユーザーが `/search` にアクセスした場合にログインページへリダイレクトされること。

### Step 10: セルフレビュー・最終検証

```bash
npm run lint          # lint エラーゼロ
npm run type-check    # 型エラーゼロ
npm test              # 全テスト通過
npm run build         # ビルド成功
```

diff 通読:
- 非公開フィールドの漏洩がないか
- SQL インジェクションの余地がないか
- デバッグコードの残存がないか

**最終コミット**: `feat: implement company-user search feature (task 18)`

---

## エラーハンドリング

| エラーケース | HTTP ステータス | 対応 |
|-------------|----------------|------|
| 未認証 | 401 Unauthorized | `getCurrentUser()` が null |
| SMS 未認証 | 403 Forbidden | `phone_verified = false` |
| バリデーションエラー | 400 Bad Request | 具体的なエラーメッセージ |
| ユーザーが見つからない（詳細API） | 404 Not Found | ユーザー不在 / phone_verified=false / 企業未所属 / non-active |
| UUID 形式不正（詳細API） | 400 Bad Request | 正規表現チェックで DB クエリ前に拒否 |
| RPC 実行エラー | 500 Internal Server Error | ログ出力（user_id + 検索パラメータ概要） |
| DB エラー（詳細API） | 500 Internal Server Error | ログ出力 |

**ログ方針**: エラーログには user_id と操作種別を含める。検索パラメータはフィルタ名のみ記録（個人情報を含まない）。

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証 + phone_verified チェック
2. **ILIKE インジェクション防止**: RPC 関数のパラメータバインディングにより SQL インジェクションを防止。`%` や `_` の特殊文字は PostgreSQL のパラメータバインディングで安全に処理される
3. **レスポンスフィールド制限**: 公開フィールドのみ返却。contactInfo, referralCode, phoneNumber, lineUserId は除外
4. **アクセス制御**: active 企業のみ検索対象。provisional / suspended 企業は結果に含まれない
5. **RPC 関数実行権限**: SECURITY DEFINER だが service_role のみ実行可能（anon / authenticated からの直接呼び出しを防止）
6. **ページネーション制限**: 1 リクエスト最大 50 件で DoS リスクを軽減
7. **パラメータバリデーション**: 文字数制限、型チェック、配列件数制限で不正な入力を拒否

---

## テスト計画

### 単体テスト（Vitest）

| テスト | 検証内容 |
|--------|---------|
| バリデーション: デフォルト値 | 全パラメータ未指定時のデフォルト値 |
| バリデーション: 各パラメータ正常値 | 個別パラメータの正常系 |
| バリデーション: 各パラメータ不正値 | エラーメッセージの正確性 |
| ヘルパー: snake→camel 変換 | 全フィールドの正確な変換 |
| ヘルパー: 非公開フィールド除外 | contactInfo 等が含まれないこと |

### 統合テスト（Vitest + Supabase ローカル）

Step 6 の表を参照。

### 手動検証（開発環境）

1. `/search` にアクセス → デフォルト検索結果表示（受注意欲順）
2. 職種フィルタ入力 → 結果が絞り込まれること
3. 資格フィルタ入力 → 結果が絞り込まれること
4. 受注意欲フィルタ → 結果が絞り込まれること
5. 所在地フィルタ → 結果が絞り込まれること
6. 認証バッジフィルタ → 結果が絞り込まれること
7. 複数フィルタ同時適用 → AND 絞り込み
8. ソート切替 → 表示順が変わること
9. ページネーション → ページ切替で異なる結果
10. 企業カード内のユーザークリック → ユーザー詳細ページ遷移
11. ユーザー詳細ページ → 施工実績・企業プロフィール表示
12. モバイルサイズ → レスポンシブ表示

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| RPC 関数の複雑さによるバグ | 単体テスト（SQL レベル）+ 統合テストで網羅的にカバー |
| ILIKE の性能劣化（データ量増加時） | 初期は ILIKE で十分。将来的に pg_trgm / GIN / FTS を検討 |
| Task 8/12/13/14 未実装時の依存問題 | DB テーブルは存在するため API 自体は動作。ヘルパー関数は本タスクで自前実装 |
| RPC の JSON 返却型の不安定さ | TypeScript 側で型アサーション + バリデーションで安全に処理 |
| ページネーションの offset 方式による大量データでの性能低下 | 初期のデータ量では問題なし。keyset pagination への移行は将来検討 |

**ロールバック**: 個別コミットのため `git revert` で戻せる。RPC 関数は `DROP FUNCTION` で除去可能。インデックスも `DROP INDEX` で除去可能。

---

## 見送った案

### 案 A: Supabase JS クライアントのみで検索を実装

複数クエリ（Step 1: ユーザーフィルタで company_id 取得 → Step 2: 企業フィルタ + ソート）で組み立てる案。

**見送り理由:**
- 3-4 回のラウンドトリップが必要
- EXISTS サブクエリの表現が不可能
- CASE ベースのソートが表現困難
- N+1 問題の回避が困難

### 案 B: 検索結果をユーザー単位で返す（企業単位ではなく）

検索結果の各アイテムをユーザー（企業情報付き）にする案。

**見送り理由:**
- 同一企業のユーザーが複数ヒットした場合に企業情報が重複する
- 受注意欲ソート（企業単位の属性）との整合が不自然
- 応募は企業単位であり、企業中心の表示が業務フローに合致する

### 案 C: Elasticsearch / Meilisearch の導入

本格的な全文検索エンジンを導入する案。

**見送り理由:**
- 現時点のデータ規模（数百〜数千企業想定）では PostgreSQL で十分
- インフラコスト・運用コストの増加
- データ同期の複雑さ
- CLAUDE.md「ユーザーとの合意なしにライブラリを変更するな」

### 案 D: company_id チェック（企業所属チェック）を検索 API に追加

検索者が企業に所属していることを必須にする案。

**見送り理由:**（「検索者のアクセス権」設計判断セクション参照）
- Requirement 6 の User Story は「案件を投稿した企業のユーザー」が主語だが、
  検索機能自体は企業所属を前提としていない
- 初回登録直後（企業選択中）のユーザーにも検索を許可したほうがUX上有利
- ミドルウェアの PROTECTED_ROUTES で phone_verified は担保される
- 将来的に必要になった場合、phone_verified チェックの直後に追加するだけで対応可能

---

## 未決事項

1. **検索 UI の URL パス**: `/search` を採用。将来的に案件検索（Task 17 UI）と統合する場合は `/search/companies` と `/search/projects` に分離する可能性あり。
2. **ユーザー詳細の対応可能日程表示**: Requirement 6 では「対応可能日程で絞り込み」は要求されているが、ユーザー詳細画面での日程表示は明示されていない。実装時に判断。
3. **ILIKE のパフォーマンス**: 初期はデータ量が少ないため問題ないが、数千件を超えた場合は pg_trgm インデックスの導入を検討。
4. **検索パラメータの URL 同期**: フィルタ状態を URLSearchParams に反映するか。ブラウザの戻る/進むや URL 共有に有用だが、実装の複雑さが増す。→ 実装時に判断。

---

## Codex レビュー結果

**判定:** NEEDS WORK → 指摘修正済み

### 指摘と対応

| # | カテゴリ | 指摘 | 対応 |
|---|---------|------|------|
| 1 | Missing | Req 12 AC3 vs Req 6 の緊張関係が未記載 | 「設計方針」に設計判断セクション追加。Task 8 の公開フィールドパターンで解決 |
| 2 | Missing | ユーザーフィルタ時に全ユーザーが返却される | RPC SQL のユーザー集約に `v_has_user_filters` ガード付きフィルタ追加 |
| 3 | Missing | `availableTo` が `v_has_user_filters` に含まれていない | `p_available_to IS NOT NULL` を追加 |
| 4 | Missing | 検索者の `company.status = 'active'` チェック要否 | 「検索者のアクセス権」セクションで不要と明記（理由付き） |
| 5 | Ambiguous | Step 8 の Server Component → DB 直接 vs API 経由のロジック共有方法 | `fetchUserDetail()` を `lib/search/helpers.ts` に配置し両者で共用と明記 |
| 6 | Ambiguous | Step 4 のログに user_id が含まれていない | ログ出力に `userId: user.sub` を追加 |
| 7 | Edge Case | 空 `qualifications` 配列 | バリデーションで null に正規化と明記 |
| 8 | Edge Case | `availableTo` のみ指定 | バリデーションで `availableTo` を null に正規化と明記 |
| 9 | Edge Case | `average_rating` が NULL の場合のソート | COALESCE(mc.average_rating, 0) に修正 |

---

## 実装 PR

_（実装後に記載）_
