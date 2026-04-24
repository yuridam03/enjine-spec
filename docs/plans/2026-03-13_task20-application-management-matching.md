# Task 20: 応募管理・マッチング成立実装 Plan

**日付:** 2026-03-13
**タグ:** matching, application, chat, notification, api, ui
**ステータス:** Draft（codex レビュー指摘反映済み）

---

## 背景 / 目的

建設円陣アプリのマッチング機能の核心部分を実装する。
案件投稿企業が受け取った応募を閲覧・管理し、承認（マッチング成立）または見送りを行う。
マッチング成立時にはチャットルームを自動作成し、双方の連絡先を開示する。

本 Plan は task.md のタスク 20（応募管理・マッチング成立実装）をカバーする。

> **注**: task.md の `[x]` マークは計画テンプレートの形式であり、実装完了を意味しない。

## 非ゴール（今回やらないこと）

- 応募作成 API・応募 UI（タスク 19 — `POST /api/applications` + 案件詳細画面の「応募する」ボタン）
- メッセージ送受信・リアルタイムチャット（タスク 21）
- アプリ内通知の一覧画面・既読処理（タスク 22）
- LINE プッシュ通知送信（タスク 23）
- 運営管理ダッシュボード（タスク 24-26）
- 評価・レビュー機能（タスク 30）
- 応募取り消し機能（requirements に記載なし）

## 関連する過去 plan

- [2026-03-12_phase1-foundation.md](./2026-03-12_phase1-foundation.md)
  - DB スキーマ作成済み: `applications`, `chat_rooms`, `messages`, `notifications` テーブル
  - RLS ポリシー設定済み（applications, chat_rooms, messages, notifications）
  - インデックス作成済み（idx_applications_project_id, idx_messages_chat_room_id, idx_notifications_user_id_is_read）
- [2026-03-13_task15-project-crud-api.md](./2026-03-13_task15-project-crud-api.md)
  - 案件 CRUD API の設計パターン（認証・認可・レスポンス変換・バリデーション）
  - `projectRowToResponse()` ヘルパー、`isValidUUID()` ヘルパー実装済み
  - `getCurrentUser()` + `phone_verified` + `company_id` チェックの統一パターン確立
- [2026-03-13_task16-project-posting-management-ui.md](./2026-03-13_task16-project-posting-management-ui.md)
  - 案件詳細ページ `/projects/[id]` の UI 構成
  - ステータスバッジ、アクションボタンのパターン
  - Server Component + Client Component のパターン
- [2026-03-13_task8-company-crud-api.md](./2026-03-13_task8-company-crud-api.md)
  - API Route パターン確立: `createAdminClient()`、ホワイトリスト方式、snake→camel ヘルパー

## 前提条件・制約

- requirements.md / design.md からの逸脱禁止
- **タスク 19（応募機能）が実装済みであること** — 応募作成 API (`POST /api/applications`) と応募 UI が前提
- DB スキーマは design.md 準拠で作成済み（applications, chat_rooms, notifications テーブル）
- API Routes は `getCurrentUser()` で認証を行う（タスク 8 で確立済み）
- DB 操作は `createAdminClient()`（service_role）を使用（RLS バイパス）
- 全 API エンドポイントで `phone_verified` チェックを必須とする（Req 1 AC4 準拠）
- 通知は DB INSERT のみ（アプリ内通知）。LINE プッシュ通知はタスク 23 で実装
- モバイルファーストレスポンシブデザイン（Requirement 11）
- Tailwind CSS のみ（UI ライブラリ不使用）、フォームライブラリ不使用

---

## 設計方針

### Requirement 7 との対応

| Req 7 AC | 実装箇所 |
|----------|---------|
| AC1: 企業として案件に応募、対応ユーザー指定 | タスク 19（前提） |
| AC2: 案件投稿企業は応募一覧を確認、応募企業プロフィール・指定ユーザーの施工実績を閲覧 | **本タスク**: GET /api/projects/[id]/applications |
| AC3: 案件投稿企業は応募を「承認」または「見送り」 | **本タスク**: POST /api/applications/[id]/approve, /reject |
| AC4: 承認されるとマッチング成立、双方の企業に通知 | **本タスク**: 承認時に notifications INSERT |
| AC5: マッチング成立後、双方の連絡先が開示される | **本タスク**: 承認レスポンスに連絡先を含む + UI 表示 |

### API エンドポイント一覧

| メソッド | パス | 目的 | 認証要件 |
|---------|------|------|---------|
| GET | `/api/projects/[id]/applications` | 案件の応募一覧取得 | 認証済み + phone_verified + 案件投稿企業メンバー |
| GET | `/api/applications/[id]` | 応募詳細取得（プロフィール・施工実績含む） | 認証済み + phone_verified + 案件投稿企業 or 応募企業メンバー |
| POST | `/api/applications/[id]/approve` | 応募承認（マッチング成立） | 認証済み + phone_verified + 案件投稿企業メンバー |
| POST | `/api/applications/[id]/reject` | 応募見送り | 認証済み + phone_verified + 案件投稿企業メンバー |

### 応募一覧取得フロー

```
GET /api/projects/[id]/applications
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で projects を SELECT（存在確認）
5. 案件の company_id が user.company_id と一致するか確認（不一致 → 403）
6. applications を SELECT（project_id = params.id）
   - JOIN companies ON applicant_company_id（応募企業プロフィール）
   - 各応募について assigned_user_ids で users + construction_records を取得
7. レスポンス: 200 OK + 応募一覧（企業プロフィール・ユーザー情報付き）
```

**ソート順**: created_at DESC（新しい応募順）

**ステータスフィルタ**: `?status=pending|approved|rejected`（任意）。指定なしは全件返却。

### 応募詳細取得フロー

```
GET /api/applications/[id]
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で applications を SELECT（存在確認）
5. 関連 project を取得し、アクセス制御:
   - 案件投稿企業のメンバー: 全情報閲覧可
   - 応募企業のメンバー: 自社応募の情報閲覧可
   - それ以外: 404
6. 応募企業プロフィール取得（companies JOIN）
7. 指定ユーザー情報 + 施工実績取得（users + construction_records JOIN）
8. マッチング成立済み（status='approved'）の場合:
   - 案件投稿企業の連絡先も含める
9. レスポンス: 200 OK + 応募詳細（リッチレスポンス）
```

### 承認フロー（マッチング成立）

```
POST /api/applications/[id]/approve
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で applications を SELECT（存在 + status='pending' 確認）
5. 関連 project を取得 → 案件の company_id == user.company_id を確認（不一致 → 403）
6. DB トランザクション（RPC 関数）:
   a. applications UPDATE status='approved' WHERE id=applicationId AND status='pending'（楽観的ロック）
   b. chat_rooms INSERT:
      - project_id = application.project_id
      - company_ids = [project.company_id, application.applicant_company_id]
      - participant_user_ids = 両社の全ユーザー ID（下記「チャットルーム参加者」参照）
   c. notifications INSERT × N:
      - 案件投稿企業の全ユーザーに `match_established` 通知
      - 応募企業の全ユーザーに `match_established` 通知
7. レスポンス: 200 OK + 承認結果（チャットルーム ID、双方の連絡先情報）
```

### 見送りフロー

```
POST /api/applications/[id]/reject
  ↓
1. getCurrentUser() — JWT 検証（null → 401）
2. phone_verified チェック（false → 403）
3. UUID 形式の事前検証（不正 → 404）
4. admin client で applications を SELECT（存在 + status='pending' 確認）
5. 関連 project を取得 → 案件の company_id == user.company_id を確認（不一致 → 403）
6. applications UPDATE status='rejected' WHERE id=applicationId AND status='pending'（楽観的ロック）
7. レスポンス: 200 OK + 更新後の応募データ
```

**見送り時の通知**: Requirement 7 では見送り時の通知は明示されていない。現時点では通知しない。
将来必要になれば `application_rejected` 通知タイプを追加する。

### チャットルーム作成ロジック

**参加者の決定（Req 8 AC2 準拠）:**

> Req 8 AC2:「同じ企業の関係ユーザーがチャットを閲覧・参加できる（グループチャット形式）」

承認時点で両社に所属する全ユーザーを `participant_user_ids` に追加する:

```sql
-- 案件投稿企業の全ユーザー
SELECT id FROM users WHERE company_id = project.company_id
UNION
-- 応募企業の全ユーザー
SELECT id FROM users WHERE company_id = application.applicant_company_id
```

**後から参加する新規ユーザーの扱い（Req 8 AC2 完全準拠のための設計判断）:**
チャットルーム作成後に企業に加入したユーザーは自動追加されない。
この問題への対応方針:
1. **タスク 21（メッセージ機能）で必須対応**: チャットルームアクセス時に `company_ids` ベースで参加資格を判定し、
   `participant_user_ids` に含まれていない同社ユーザーを自動追加する API を実装する。
2. **RLS ポリシーの拡張案（タスク 21 で検討）**: `chat_rooms_select` の RLS を
   `participant_user_ids` 判定から `company_ids` 判定に変更し、所属企業のユーザーなら自動的に閲覧可能にする。
3. 本タスクでは初期参加者の設定のみ行い、上記の対応をタスク 21 の前提条件として明記する。

**重複チャットルーム防止:**
同一案件・同一企業ペアで複数のチャットルームが作成されないよう、
承認前に既存チャットルームの存在を確認する。
（UNIQUE 制約は DB スキーマにないため、アプリケーション層で制御する）

### 連絡先開示ロジック

**Req 7 AC5:「マッチング成立後、双方の連絡先が開示される」**

「連絡先」= `companies.contact_info` フィールド。

**開示タイミング:**
- 応募が `approved` ステータスの場合のみ、両社の `contact_info` をレスポンスに含める
- 承認 API のレスポンスに双方の連絡先を含める
- 応募詳細 API で `status='approved'` の場合、相手企業の `contact_info` を含める

**開示しない情報:**
- ユーザーの個別電話番号（Req 1 AC11 でマスク表示が原則）
- ユーザーの LINE ID

### 通知ロジック

**マッチング成立時（`match_established`）:**

対象: 案件投稿企業の全ユーザー + 応募企業の全ユーザー

```typescript
// 通知レコード（各ユーザーごとに作成）
{
  user_id: targetUserId,
  type: 'match_established',
  title: 'マッチングが成立しました',
  body: `案件「${project.title}」で${counterpartCompanyName}とのマッチングが成立しました`,
  reference_id: application.id,  // 応募 ID を参照先として格納
  is_read: false
}
```

**通知 INSERT の方式:**
両社の全ユーザー分をバッチ INSERT する。
`createAdminClient()` で RLS バイパスし、1 クエリで一括挿入する。

### レスポンス形式

**応募一覧レスポンス（GET /api/projects/[id]/applications）:**

```typescript
{
  applications: ApplicationListItem[]
}

interface ApplicationListItem {
  id: string
  projectId: string
  status: ApplicationStatus
  createdAt: string
  updatedAt: string
  applicantCompany: {
    id: string
    name: string
    address: string
    specialties: string | null
    strengths: string | null
    receivingInterest: string
    logoUrl: string | null
    averageRating: number
    identityVerificationStatus: string
    antiSocialCheckStatus: string
    referralBadge: string | null
  }
  assignedUsers: {
    id: string
    displayName: string
    jobCategory: string | null
    qualifications: string[]
    avatarUrl: string | null
  }[]
}
```

**応募詳細レスポンス（GET /api/applications/[id]）:**

```typescript
{
  application: ApplicationDetail
}

interface ApplicationDetail {
  id: string
  projectId: string
  status: ApplicationStatus
  createdAt: string
  updatedAt: string
  project: {
    id: string
    title: string
    description: string
    location: string
    startDate: string
    endDate: string
    compensation: string
    status: string
  }
  applicantCompany: {
    id: string
    name: string
    address: string
    contactInfo: string | null  // approved 時のみ開示、それ以外は null
    specialties: string | null
    strengths: string | null
    receivingInterest: string
    logoUrl: string | null
    photoUrls: string[]
    averageRating: number
    identityVerificationStatus: string
    antiSocialCheckStatus: string
    referralBadge: string | null
  }
  postingCompany: {
    id: string
    name: string
    contactInfo: string | null  // approved 時のみ開示、それ以外は null
  }
  assignedUsers: {
    id: string
    displayName: string
    jobCategory: string | null
    qualifications: string[]
    avatarUrl: string | null
    constructionRecords: {
      id: string
      content: string
      count: number
      yearsOfExperience: number
    }[]
  }[]
  chatRoomId: string | null  // approved 時のみ、それ以外は null
}
```

**承認レスポンス（POST /api/applications/[id]/approve）:**

```typescript
{
  application: {
    id: string
    status: 'approved'
    // ... 基本フィールド
  }
  chatRoom: {
    id: string
    projectId: string
    companyIds: string[]
    participantUserIds: string[]
  }
  contactInfo: {
    postingCompany: {
      id: string
      name: string
      contactInfo: string
    }
    applicantCompany: {
      id: string
      name: string
      contactInfo: string
    }
  }
}
```

**見送りレスポンス（POST /api/applications/[id]/reject）:**

```typescript
{
  application: {
    id: string
    status: 'rejected'
    // ... 基本フィールド
  }
}
```

### DB トランザクション（RPC 関数）

承認フローは複数テーブルへの書き込みが必要:
1. applications UPDATE
2. chat_rooms INSERT
3. notifications INSERT（複数行）

**方式 A（採用）: Supabase RPC 関数でアトミックに実行**

```sql
CREATE OR REPLACE FUNCTION approve_application(
  p_application_id UUID,
  p_approver_company_id UUID
)
RETURNS JSON AS $$
DECLARE
  v_application RECORD;
  v_project RECORD;
  v_chat_room_id UUID;
  v_posting_users UUID[];
  v_applicant_users UUID[];
  v_all_participants UUID[];
BEGIN
  -- 1. 応募を取得・ロック
  SELECT * INTO v_application
  FROM applications
  WHERE id = p_application_id AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found or not pending';
  END IF;

  -- 2. 案件を取得・所有権確認
  SELECT * INTO v_project
  FROM projects
  WHERE id = v_application.project_id;

  IF v_project.company_id != p_approver_company_id THEN
    RAISE EXCEPTION 'Not authorized to approve this application';
  END IF;

  -- 3. 応募ステータス更新
  UPDATE applications
  SET status = 'approved', updated_at = NOW()
  WHERE id = p_application_id;

  -- 4. 両社の全ユーザー ID を取得
  SELECT ARRAY_AGG(id) INTO v_posting_users
  FROM users WHERE company_id = v_project.company_id;

  SELECT ARRAY_AGG(id) INTO v_applicant_users
  FROM users WHERE company_id = v_application.applicant_company_id;

  v_all_participants := COALESCE(v_posting_users, '{}') || COALESCE(v_applicant_users, '{}');

  -- 5. チャットルーム作成（重複チェック）
  SELECT id INTO v_chat_room_id
  FROM chat_rooms
  WHERE project_id = v_application.project_id
    AND company_ids @> ARRAY[v_project.company_id, v_application.applicant_company_id]
    AND company_ids <@ ARRAY[v_project.company_id, v_application.applicant_company_id];

  IF v_chat_room_id IS NULL THEN
    INSERT INTO chat_rooms (project_id, company_ids, participant_user_ids)
    VALUES (
      v_application.project_id,
      ARRAY[v_project.company_id, v_application.applicant_company_id],
      v_all_participants
    )
    RETURNING id INTO v_chat_room_id;
  ELSE
    -- 既存チャットルームに新規参加者を追加
    UPDATE chat_rooms
    SET participant_user_ids = (
      SELECT ARRAY_AGG(DISTINCT uid)
      FROM unnest(participant_user_ids || v_all_participants) AS uid
    )
    WHERE id = v_chat_room_id;
  END IF;

  -- 6. 通知作成（案件投稿企業の全ユーザー）
  IF v_posting_users IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body, reference_id)
    SELECT
      uid,
      'match_established',
      'マッチングが成立しました',
      '案件「' || v_project.title || '」でマッチングが成立しました',
      p_application_id::TEXT
    FROM unnest(v_posting_users) AS uid;
  END IF;

  -- 7. 通知作成（応募企業の全ユーザー）
  IF v_applicant_users IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, title, body, reference_id)
    SELECT
      uid,
      'match_established',
      'マッチングが成立しました',
      '案件「' || v_project.title || '」でマッチングが成立しました',
      p_application_id::TEXT
    FROM unnest(v_applicant_users) AS uid;
  END IF;

  -- 8. 結果を返す
  RETURN json_build_object(
    'application_id', p_application_id,
    'chat_room_id', v_chat_room_id,
    'posting_company_id', v_project.company_id,
    'applicant_company_id', v_application.applicant_company_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 権限制御: public からのアクセスを禁止し、service_role のみ実行可能にする
REVOKE ALL ON FUNCTION approve_application(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION approve_application(UUID, UUID) TO service_role;
```

この RPC 関数は新しいマイグレーションファイルで追加する。
`SECURITY DEFINER` + `SET search_path = public` で検索パス攻撃を防止し、
`REVOKE/GRANT` で service_role 以外からの実行を禁止する（Phase 1 の `requesting_user_company_id()` と同じパターン）。

---

## 影響範囲

### 新規作成ファイル

| ファイル | 目的 |
|---------|------|
| **DB マイグレーション** | |
| `supabase/migrations/2026031300XX_create_approve_application_function.sql` | approve_application RPC 関数 |
| **API レイヤー** | |
| `src/app/api/projects/[id]/applications/route.ts` | GET（案件の応募一覧取得） |
| `src/app/api/applications/[id]/route.ts` | GET（応募詳細取得） |
| `src/app/api/applications/[id]/approve/route.ts` | POST（応募承認） |
| `src/app/api/applications/[id]/reject/route.ts` | POST（応募見送り） |
| `src/lib/applications/helpers.ts` | DB 行→レスポンス変換（snake→camel）、型定義 |
| **UI レイヤー** | |
| `src/components/applications/ApplicationList.tsx` | 応募一覧表示（Client Component） |
| `src/components/applications/ApplicationCard.tsx` | 応募カード（企業概要 + ユーザー概要） |
| `src/components/applications/ApplicationDetail.tsx` | 応募詳細（企業プロフィール + ユーザー施工実績 + 連絡先） |
| `src/components/applications/ApplicationStatusBadge.tsx` | ステータスバッジ |
| `src/app/projects/[id]/applications/page.tsx` | 案件の応募管理ページ |
| **テスト** | |
| `src/__tests__/unit/applications/helpers.test.ts` | ヘルパー関数テスト |
| `src/__tests__/integration/applications/management.test.ts` | 応募管理 API 統合テスト |

### 変更ファイル

| ファイル | 変更内容 |
|---------|---------|
| `src/components/projects/ProjectDetail.tsx` | 案件詳細に「応募管理」リンクボタン追加（published ステータス時） |

---

## 実装ステップ

### Step 1: RPC 関数マイグレーション

**ファイル:** `supabase/migrations/2026031300XX_create_approve_application_function.sql`

- `approve_application(p_application_id, p_approver_company_id)` 関数を作成
- トランザクション内で: 応募ステータス更新 → チャットルーム作成 → 通知作成
- `SECURITY DEFINER` で実行（service_role として動作）

**検証:** `npx supabase db reset` 成功。

**コミットポイント:** `feat: add approve_application RPC function`

### Step 2: ヘルパー関数

**ファイル:** `src/lib/applications/helpers.ts`

- `applicationRowToResponse(row)` — 基本フィールドの snake→camel 変換
- `applicationListItemToResponse(row, company, users)` — 一覧用リッチレスポンス変換
- `applicationDetailToResponse(row, project, applicantCompany, postingCompany, users, chatRoomId)` — 詳細用リッチレスポンス変換
- 型定義: `ApplicationListItem`, `ApplicationDetail`, `ApplicationStatusBadge`
- `APPLICATION_STATUS_LABELS` — ステータス日本語ラベル

**テスト:** `src/__tests__/unit/applications/helpers.test.ts`
- snake→camel 変換
- null / 空配列のハンドリング
- approved 時の連絡先開示 / 未承認時の非開示

**検証:** 単体テスト全通過。

**コミットポイント:** `feat: add application helper functions and types`

### Step 3: GET /api/projects/[id]/applications（応募一覧）

**ファイル:** `src/app/api/projects/[id]/applications/route.ts`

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

  const { id: projectId } = await params
  if (!isValidUUID(projectId)) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 案件取得・所有権確認
  const { data: project } = await supabase
    .from('projects')
    .select('id, company_id')
    .eq('id', projectId)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (project.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // 応募一覧取得
  let query = supabase
    .from('applications')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  // ステータスフィルタ
  const statusFilter = request.nextUrl.searchParams.get('status')
  const validStatuses = ['pending', 'approved', 'rejected']
  if (statusFilter && validStatuses.includes(statusFilter)) {
    query = query.eq('status', statusFilter)
  }

  const { data: applications } = await query

  if (!applications || applications.length === 0) {
    return NextResponse.json({ applications: [] })
  }

  // 応募企業プロフィールをバッチ取得
  const companyIds = [...new Set(applications.map(a => a.applicant_company_id))]
  const { data: companies } = await supabase
    .from('companies')
    .select('id, name, address, specialties, strengths, receiving_interest, logo_url, average_rating, identity_verification_status, anti_social_check_status, referral_badge')
    .in('id', companyIds)

  const companyMap = new Map((companies ?? []).map(c => [c.id, c]))

  // 指定ユーザー情報をバッチ取得
  const allUserIds = applications.flatMap(a => a.assigned_user_ids ?? [])
  const uniqueUserIds = [...new Set(allUserIds)]
  const { data: users } = uniqueUserIds.length > 0
    ? await supabase
        .from('users')
        .select('id, display_name, job_category, qualifications, avatar_url')
        .in('id', uniqueUserIds)
    : { data: [] }

  const userMap = new Map((users ?? []).map(u => [u.id, u]))

  // レスポンス組み立て
  const result = applications.map(app => ({
    ...applicationRowToResponse(app),
    applicantCompany: companyMap.get(app.applicant_company_id) ?? null,
    assignedUsers: (app.assigned_user_ids ?? [])
      .map(uid => userMap.get(uid))
      .filter(Boolean),
  }))

  return NextResponse.json({ applications: result })
}
```

**検証:** curl テスト。

**コミットポイント:** `feat: implement application list API for project owners`

### Step 4: GET /api/applications/[id]（応募詳細）

**ファイル:** `src/app/api/applications/[id]/route.ts`

1. 認証チェック
2. 応募取得 → 関連 project 取得
3. アクセス制御: 案件投稿企業 OR 応募企業のメンバーのみ
4. 応募企業・投稿企業プロフィール取得
5. 指定ユーザー + 施工実績取得
6. approved の場合のみ連絡先開示、チャットルーム ID を含める
7. リッチレスポンス返却

**検証:** curl テスト（案件投稿企業側、応募企業側、第三者でのアクセス拒否）。

**コミットポイント:** `feat: implement application detail API with profile and records`

### Step 5: POST /api/applications/[id]/approve（承認）

**ファイル:** `src/app/api/applications/[id]/approve/route.ts`

1. 認証チェック
2. RPC 関数 `approve_application(applicationId, user.company_id)` を呼び出し
3. RPC 関数の結果から chat_room_id, posting_company_id, applicant_company_id を取得
4. 両社の contact_info を取得
5. レスポンス返却（承認結果 + チャットルーム + 連絡先情報）

```typescript
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id: applicationId } = await params
  if (!isValidUUID(applicationId)) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // RPC 関数呼び出し（トランザクション）
  const { data: result, error } = await supabase.rpc('approve_application', {
    p_application_id: applicationId,
    p_approver_company_id: user.company_id,
  })

  if (error) {
    // RPC 関数は RAISE EXCEPTION でエラーを投げる。
    // Supabase はこれを error.message に格納する。
    // エラーメッセージは RPC 関数内で定義した固定文字列のため、安定して分岐可能。
    const msg = error.message ?? ''
    if (msg.includes('not found') || msg.includes('not pending')) {
      return NextResponse.json({ error: 'Application not found or already processed' }, { status: 404 })
    }
    if (msg.includes('Not authorized')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    console.error('Approve application failed:', error)
    return NextResponse.json({ error: 'Failed to approve application' }, { status: 500 })
  }

  // RPC 戻り値の型アサーション（JSON → TypeScript）
  // RPC 関数は json_build_object で固定構造を返す
  const rpcResult = result as {
    application_id: string
    chat_room_id: string
    posting_company_id: string
    applicant_company_id: string
  }

  // 両社の連絡先を取得
  const { data: companies } = await supabase
    .from('companies')
    .select('id, name, contact_info')
    .in('id', [rpcResult.posting_company_id, rpcResult.applicant_company_id])

  const companyMap = new Map((companies ?? []).map(c => [c.id, c]))

  return NextResponse.json({
    application: { id: applicationId, status: 'approved' },
    chatRoom: { id: rpcResult.chat_room_id },
    contactInfo: {
      postingCompany: companyMap.get(rpcResult.posting_company_id),
      applicantCompany: companyMap.get(rpcResult.applicant_company_id),
    },
  })
}
```

**検証:** 承認後に chat_rooms, notifications テーブルにレコードが作成されていること。

**コミットポイント:** `feat: implement application approval with chat room and notifications`

### Step 6: POST /api/applications/[id]/reject（見送り）

**ファイル:** `src/app/api/applications/[id]/reject/route.ts`

1. 認証チェック
2. 応募取得 → pending 確認
3. 関連 project の company_id == user.company_id 確認
4. UPDATE applications SET status='rejected' WHERE id AND status='pending'（楽観的ロック）
5. レスポンス返却

**検証:** curl テスト。

**コミットポイント:** `feat: implement application rejection API`

### Step 7: 統合テスト

**ファイル:** `src/__tests__/integration/applications/management.test.ts`

| テスト | 検証内容 |
|--------|---------|
| **応募一覧** | |
| 正常系: 案件投稿企業 | 200 OK、応募データ + 企業プロフィール + ユーザー情報 |
| ステータスフィルタ | pending/approved/rejected でフィルタ |
| 他社案件の応募一覧 | 403 Forbidden |
| 応募なし | 200 OK、空配列 |
| SMS 未認証 | 403 |
| **応募詳細** | |
| 正常系: 案件投稿企業 | 200 OK、リッチレスポンス（施工実績含む） |
| 正常系: 応募企業 | 200 OK、自社応募情報 |
| 第三者企業 | 404 Not Found |
| approved 時の連絡先開示 | contactInfo フィールドに値あり |
| pending 時の連絡先非開示 | contactInfo が null |
| **承認** | |
| 正常系 | 200 OK、status=approved、チャットルーム作成、通知作成 |
| チャットルーム参加者 | 両社の全ユーザーが participant_user_ids に含まれる |
| 通知作成 | 両社の全ユーザーに match_established 通知 |
| 既に approved | 404（楽観的ロックで失敗） |
| 既に rejected | 404 |
| 他社案件の応募承認 | 403 |
| **見送り** | |
| 正常系 | 200 OK、status=rejected |
| 既に approved | 404 |
| 他社案件の応募見送り | 403 |

**検証:** 全テスト通過。

**コミットポイント:** `test: add application management API integration tests`

ここでコミット＆セッション区切り可能。

---

### Step 8: ApplicationStatusBadge コンポーネント

**ファイル:** `src/components/applications/ApplicationStatusBadge.tsx`

| ステータス | 日本語ラベル | カラー | Tailwind クラス |
|-----------|------------|--------|----------------|
| pending | 審査待ち | ブルー | `bg-blue-100 text-blue-700` |
| approved | 承認済み | グリーン | `bg-green-100 text-green-700` |
| rejected | 見送り | グレー | `bg-gray-100 text-gray-500` |

### Step 9: 応募一覧ページ

**ファイル:**
- `src/app/projects/[id]/applications/page.tsx` — Server Component（認証ガード + API 経由データ取得）
- `src/components/applications/ApplicationList.tsx` — Client Component（フィルタ + カードリスト）
- `src/components/applications/ApplicationCard.tsx` — Client Component（応募カード）

**データ取得方式（codex レビュー指摘対応）:**
Server Component では `getCurrentUser()` で認証を確認し、案件の所有権チェック（`company_id == user.company_id`）を行った上で、
`createAdminClient()` で応募一覧を取得する。
これはタスク 16 の案件一覧ページと同じパターン（Server Component 内で `getCurrentUser()` + admin client）。
**API 経由ではなく Server Component 内で直接取得する理由**: Server Component → 自前 API Route 呼び出しは
Next.js App Router では非推奨（不要なネットワークホップ）。認可チェックは Server Component 内で行う。

**応募カードの表示内容:**
- 応募企業名、ロゴ
- 受注意欲バッジ
- 認証バッジ（本人確認・NO反社・紹介）
- 指定ユーザー名・職種
- 応募日
- ステータスバッジ
- 「承認」「見送り」ボタン（pending 時のみ）

**検証:** ページ表示確認。レスポンシブ確認。

**コミットポイント:** `feat: add application list page for project owners`

### Step 10: 応募詳細・アクションコンポーネント

**ファイル:**
- `src/components/applications/ApplicationDetail.tsx` — Client Component

**表示内容:**
- 応募企業プロフィール（名称、所在地、得意分野、強み、バッジ、評価）
- 指定ユーザー一覧（氏名、職種、資格、施工実績）
- ステータスに応じたアクション:
  - pending: 「承認する」「見送る」ボタン（確認ダイアログ付き）
  - approved: マッチング成立メッセージ + 連絡先開示 + チャットルームへのリンク
  - rejected: 見送り済み表示

**承認後の連絡先開示 UI:**
```
┌────────────────────────────────┐
│ ✓ マッチングが成立しました     │
│                                │
│ 連絡先情報                     │
│ ┌──────────────────────────┐   │
│ │ {投稿企業名}              │   │
│ │ {contact_info}            │   │
│ └──────────────────────────┘   │
│ ┌──────────────────────────┐   │
│ │ {応募企業名}              │   │
│ │ {contact_info}            │   │
│ └──────────────────────────┘   │
│                                │
│ [メッセージを送る →]           │
└────────────────────────────────┘
```

**検証:** 詳細ページ表示確認。承認・見送りアクション動作確認。

**コミットポイント:** `feat: add application detail with approval actions and contact disclosure`

### Step 11: ProjectDetail に応募管理リンク追加

**ファイル:** `src/components/projects/ProjectDetail.tsx`（変更）

案件詳細ページに「応募管理」ボタンを追加:
- `published` ステータスの自社案件でのみ表示
- クリックで `/projects/[id]/applications` に遷移
- 応募件数（pending）のバッジ表示

**検証:** 案件詳細ページに応募管理ボタンが表示されること。

**コミットポイント:** `feat: add application management link to project detail page`

### Step 12: 最終検証（セルフレビューループ）

```bash
npm run lint
npm run type-check
npm run test
npm run build
```

- diff レビュー（デバッグコード、ハードコード値、スコープ確認）
- SQL 変更: EXPLAIN による検証
- レスポンシブ確認（モバイル / タブレット / デスクトップ）
- codex-delegate --role code-reviewer --full-auto

---

## エラーハンドリング

| エラーケース | HTTP ステータス | メッセージ |
|-------------|----------------|-----------|
| 未認証 | 401 | Unauthorized |
| SMS 未認証 | 403 | Phone verification required |
| 企業未所属 | 403 | Company membership required |
| 他社案件の応募一覧取得 | 403 | Forbidden |
| 他社案件の応募承認・見送り | 403 | Forbidden |
| 応募が見つからない | 404 | Application not found |
| 応募が pending でない（承認・見送り時） | 404 | Application not found or already processed |
| 案件が見つからない | 404 | Project not found |
| UUID 形式不正 | 404 | Not found（DB エラーを予防） |
| RPC 関数エラー | 500 | Failed to approve application |
| DB エラー | 500 | ログ出力（エラー詳細 + user_id） |

---

## セキュリティ考慮事項

1. **認証・認可**: 全エンドポイントで JWT 検証、phone_verified チェック
2. **所有権確認**: 応募一覧・承認・見送りは案件投稿企業のメンバーのみ。応募詳細は投稿企業 or 応募企業
3. **ステータス遷移の厳格制御**: pending → approved / rejected のみ。逆遷移なし
4. **楽観的ロック**: UPDATE WHERE status='pending' で競合を検出（同時承認・見送りの防止）。二重承認時は RPC が `RAISE EXCEPTION 'Application not found or not pending'` → API は 404 を返す。UI 側はエラー時に「既に処理済みです」とトースト表示し、一覧を再取得する
5. **トランザクション**: 承認処理は RPC 関数でアトミックに実行（部分的な更新を防止）
6. **連絡先開示の制御**: approved ステータスの場合のみ contact_info を返却。未承認時は null
7. **重複チャットルーム防止**: RPC 関数内で既存チャットルームを確認してから作成
8. **SECURITY DEFINER + search_path**: RPC 関数は `SECURITY DEFINER SET search_path = public` で実行。検索パス攻撃を防止。`REVOKE ALL FROM PUBLIC` + `GRANT EXECUTE TO service_role` で実行権限を制限
9. **phone_verified 必須**: 全 API エンドポイントで SMS 認証完了をチェック
10. **UUID 事前検証**: `isValidUUID()` で不正な形式を 404 に変換
11. **assigned_user_ids の整合性検証**: 応募詳細 API で `assigned_user_ids` のユーザーが実際に応募企業に所属していることを検証する。DB 不整合により他社ユーザーの情報が漏洩するリスクを防止。取得したユーザーの `company_id` が `applicant_company_id` と一致しないものはフィルタアウトする

---

## テスト計画

### 単体テスト（Vitest）

| テストスイート | 検証内容 |
|--------------|---------|
| `helpers.test.ts` | snake→camel 変換、null 処理、配列処理、連絡先開示条件 |

### 統合テスト（Vitest + Supabase ローカル）

Step 7 の表を参照（20+ テストケース）。

### 手動検証（開発環境）

1. シード: active 企業 2 社、各社にユーザー 2 名、published 案件 1 件、pending 応募 1 件
2. 案件投稿企業ユーザーで `/projects/[id]/applications` — 応募一覧表示
3. 応募カードに企業プロフィール・指定ユーザー情報が表示
4. 応募詳細で施工実績が表示
5. 「承認」ボタン → 確認ダイアログ → マッチング成立
6. DB 確認: chat_rooms レコード作成、notifications レコード作成
7. 承認後画面: 連絡先開示、チャットルームリンク表示
8. 「見送り」ボタン → 確認ダイアログ → ステータス変更
9. 別案件の応募一覧に他社ユーザーでアクセス → 403
10. モバイルレスポンシブ確認

---

## リスクとロールバック

| リスク | 軽減策 |
|--------|--------|
| タスク 19（応募作成 API）が未実装 | テストではシードデータで応募レコードを直接 INSERT。タスク 19 実装後に統合テスト追加 |
| RPC 関数内のエラーハンドリング不足 | RAISE EXCEPTION で明確なエラーメッセージ。API 側でエラーメッセージをパースして適切な HTTP ステータスを返す |
| 両社のユーザー数が多い場合の participant_user_ids 肥大化 | 初期は全ユーザー追加で Req 8 AC2 を満たす。パフォーマンス問題が出たら company_ids ベースのアクセス制御に変更（タスク 21 で検討） |
| 通知の大量生成（両社ユーザー数 × 承認回数） | バッチ INSERT で効率化。通知テーブルにインデックス済み |
| RPC 関数のデプロイ順序 | マイグレーション → API コード。マイグレーションが先に適用されていれば API は動作する |

**ロールバック**: 各ステップで個別コミット。RPC 関数は DOWN マイグレーション（`DROP FUNCTION approve_application`）で除去可能。

---

## 見送った案

### 案 A: アプリケーション層でのトランザクション（RPC 関数不使用）

Supabase JS クライアントで個別に UPDATE → INSERT → INSERT を実行する案。

**見送り理由:**
- 部分的な更新が発生するリスク（応募は approved だがチャットルームが未作成）
- タスク 8 の企業作成（`create_company_and_assign_admin`）で RPC パターンが確立済み
- DB トランザクションの一貫性が重要なユースケース

### 案 B: 見送り時に応募企業に通知

応募が見送られたことを応募企業に通知する案。

**見送り理由:**
- Requirement 7 では見送り時の通知は明示されていない
- 将来追加が必要になれば `application_rejected` 通知タイプを追加するのみ

### 案 C: チャットルーム参加者を assigned_user_ids + 案件作成者のみに限定

全社員ではなく、関係者のみをチャット参加者とする案。

**見送り理由:**
- Req 8 AC2「同じ企業の関係ユーザーがチャットを閲覧・参加できる」に反する
- 全ユーザー追加が最もシンプルで要件準拠

### 案 D: ユーザー電話番号をマッチング成立時に開示

連絡先として companies.contact_info に加え、ユーザーの電話番号も開示する案。

**見送り理由:**
- Req 1 AC11「認証済みの電話番号はマスク表示」が原則
- 企業の連絡先（contact_info）で十分
- 個人情報保護の観点からも不要

---

## 未決事項

1. **通知本文のテンプレート**: 現在は固定文字列。相手企業名を含めるか（通知取得時に JOIN が必要になる）。→ 現時点では案件タイトルのみ含め、企業名は通知の reference_id から応募詳細 API で取得する方式とする。
2. **複数応募の承認**: 1 案件に対して複数企業の応募を承認可能（required_headcount に対応）。承認数の上限制御は現時点では実装しない。
3. **応募の取り消し**: Requirements に記載なし。現時点では実装しない。必要になればタスク追加。

---

## Codex レビュー結果（2026-03-13）

### 総合評価
NEEDS WORK → 指摘反映済み

### 指摘事項と対応

1. **Server Component のデータ取得方法が未定義**
   - 指摘: `page.tsx` での認可チェック方法が曖昧。`createAdminClient()` 直叩きで権限バイパスの危険
   - 対応: Step 9 に `getCurrentUser()` + 所有権チェック + admin client パターンを明記。タスク 16 と同一パターン

2. **RPC 関数の search_path と権限制御が未定義**
   - 指摘: `SECURITY DEFINER` なら `SET search_path = public` と `REVOKE/GRANT` が必要
   - 対応: RPC 関数に `SET search_path = public` 追加。`REVOKE ALL FROM PUBLIC` + `GRANT EXECUTE TO service_role` を明記

3. **新規ユーザーのチャットアクセス保証不足（Req 8 AC2）**
   - 指摘: 承認後に加入したユーザーへのチャットアクセスが未担保
   - 対応: チャットルーム参加者セクションに 3 つの対応方針を追記。タスク 21 の前提条件として明記

4. **RPC 戻り値の型保証とエラー分岐が曖昧**
   - 指摘: JSON 戻り値の型アサーションとエラーメッセージ分岐の安定性が不明
   - 対応: Step 5 に TypeScript 型アサーション追加。エラーメッセージは RPC 関数内の固定文字列であり安定と明記

5. **二重承認時の UI 表示と assigned_user_ids 整合性検証が欠如**
   - 指摘: 同時実行時のレスポンス差異、assigned_user_ids に他社ユーザー混入時の防衛がない
   - 対応: セキュリティ考慮事項 #4 に二重承認時の UI 表示を追記。#11 に assigned_user_ids の company_id 検証を追加

---

## 実装 PR

_（実装後に記載）_
