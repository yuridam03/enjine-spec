# Design Document

## Overview

本システムは、建設業界向けの企業間マッチングプラットフォームである。Next.js（App Router）によるフルスタック構成を採用し、アプリケーション本体（認証・マッチング・メッセージング等）と公開Webサイト（SEO・集客用）を統合的に提供する。データベースにはPostgreSQL（Supabase）、認証にはLINEログイン＋SMS認証（Twilio）、決済・本人確認にはStripeを利用する。

## Architecture

### High-Level Architecture

```mermaid
graph TD
    User[ユーザー端末] --> NextApp[Next.js App]
    Admin[運営管理者] --> AdminDash[管理ダッシュボード]

    NextApp --> AuthService[認証サービス]
    NextApp --> CompanyService[企業管理サービス]
    NextApp --> UserService[ユーザー管理サービス]
    NextApp --> ProjectService[案件管理サービス]
    NextApp --> MatchingService[マッチングサービス]
    NextApp --> MessageService[メッセージサービス]
    NextApp --> NotificationService[通知サービス]
    NextApp --> ReviewService[評価サービス]
    NextApp --> JobPostingService[求人掲載サービス]
    NextApp --> PublicSiteService[公開サイトサービス]
    NextApp --> ReferralService[紹介サービス]

    AdminDash --> AdminService[運営管理サービス]

    AuthService --> LINE[LINE Login API]
    AuthService --> Twilio[Twilio SMS API]
    NotificationService --> LineMsg[LINE Messaging API]
    CompanyService --> StripeIdentity[Stripe Identity API]
    CompanyService --> StripePayment[Stripe Payment API]
    CompanyService --> AntiSocialAPI[反社チェックAPI]

    JobPostingService --> FeedGenerator[XMLフィード生成]
    FeedGenerator --> KyujinBox[求人ボックス]
    FeedGenerator --> Stanby[スタンバイ]

    PublicSiteService --> SEO[SEOページ生成]

    subgraph Database
        DB[(PostgreSQL / Supabase)]
    end

    subgraph Storage
        S3[(ファイルストレージ)]
    end

    NextApp --> DB
    NextApp --> S3
    AdminDash --> DB
```

### System Components

| コンポーネント | 説明 |
|---|---|
| Next.js App | フロントエンド＋APIルートを統合したフルスタックアプリケーション |
| 認証サービス | LINEログイン・SMS認証・セッション管理 |
| 企業管理サービス | 企業CRUD・ステータス管理・受注意欲・本人確認・反社チェック |
| ユーザー管理サービス | ユーザーCRUD・施工実績・資格・スケジュール管理 |
| 案件管理サービス | 案件CRUD・審査ステータス管理 |
| マッチングサービス | 応募・承認・マッチング成立処理 |
| メッセージサービス | リアルタイムチャット・ファイル共有 |
| 通知サービス | アプリ内通知・LINE通知 |
| 評価サービス | レビュー投稿・平均スコア計算 |
| 求人掲載サービス | 求人CRUD・審査・XMLフィード生成 |
| 公開サイトサービス | SEOページ自動生成・サイトマップ |
| 紹介サービス | 紹介コード生成・実績カウント・バッジ付与 |
| 運営管理サービス | 企業承認・案件審査・求人審査・ユーザー停止 |
| スケジューラー | 受注意欲の自動変更・反社チェック有効期限管理 |

## Components and Interfaces

### Core Interfaces

```typescript
// === 企業 ===
interface Company {
  id: string; // UUID
  name: string;
  address: string;
  contactInfo: string;
  constructionLicenseNumber: string;
  strengths: string;
  specialties: string;
  logoUrl: string | null;
  photoUrls: string[];
  status: CompanyStatus;
  receivingInterest: ReceivingInterest;
  receivingInterestSetAt: Date;
  identityVerificationStatus: VerificationStatus;
  antiSocialCheckStatus: VerificationStatus;
  antiSocialCheckExpiresAt: Date | null;
  referralCode: string;
  referralCount: number;
  referralBadge: ReferralBadge | null;
  averageRating: number;
  createdAt: Date;
  updatedAt: Date;
}

type CompanyStatus = 'provisional' | 'active' | 'suspended';
type ReceivingInterest = 'urgent' | 'soon' | 'if_timing';
type VerificationStatus = 'none' | 'pending' | 'verified' | 'failed';
type ReferralBadge = 'bronze' | 'silver' | 'gold';

// === ユーザー ===
interface User {
  id: string;
  companyId: string;
  lineUserId: string;
  displayName: string;
  avatarUrl: string | null;
  phoneNumber: string;
  phoneVerified: boolean;
  role: UserRole;
  jobCategory: string;
  qualifications: string[];
  createdAt: Date;
  updatedAt: Date;
}

type UserRole = 'admin' | 'member';

// === 施工実績 ===
interface ConstructionRecord {
  id: string;
  userId: string;
  content: string;
  count: number;
  yearsOfExperience: number;
  createdAt: Date;
  updatedAt: Date;
}

// === 案件 ===
interface Project {
  id: string;
  companyId: string;
  createdByUserId: string;
  title: string;
  description: string;
  requiredJobCategories: string[];
  requiredHeadcount: number;
  location: string;
  startDate: Date;
  endDate: Date;
  compensation: string;
  requiredQualifications: string[];
  requiredExperienceYears: number | null;
  status: ProjectStatus;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

type ProjectStatus = 'draft' | 'under_review' | 'published' | 'rejected' | 'closed';

// === マッチング・応募 ===
interface Application {
  id: string;
  projectId: string;
  applicantCompanyId: string;
  assignedUserIds: string[];
  status: ApplicationStatus;
  createdAt: Date;
  updatedAt: Date;
}

type ApplicationStatus = 'pending' | 'approved' | 'rejected';

// === メッセージ ===
interface Message {
  id: string;
  chatRoomId: string;
  senderUserId: string;
  content: string;
  attachmentUrls: string[];
  readByUserIds: string[];
  createdAt: Date;
}

interface ChatRoom {
  id: string;
  projectId: string;
  companyIds: [string, string];
  participantUserIds: string[];
  createdAt: Date;
}

// === 評価 ===
interface Review {
  id: string;
  projectId: string;
  reviewerCompanyId: string;
  targetCompanyId: string;
  rating: number;
  comment: string;
  createdAt: Date;
}

// === 通知 ===
interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  referenceId: string | null;
  isRead: boolean;
  createdAt: Date;
}

type NotificationType =
  | 'new_application'
  | 'match_established'
  | 'new_message'
  | 'company_approved'
  | 'company_rejected'
  | 'project_approved'
  | 'project_rejected'
  | 'job_posting_approved'
  | 'job_posting_rejected'
  | 'anti_social_expiring'
  | 'phone_reverification_required';

// === 求人情報 ===
interface JobPosting {
  id: string;
  companyId: string;
  referenceNumber: string;
  title: string;
  description: string;
  location: {
    state: string;
    city: string;
    station: string | null;
  };
  salary: string;
  jobType: JobType;
  benefits: string;
  insurance: string;
  preventSmoke: string;
  workingHours: string;
  holiday: string;
  contractPeriod: string;
  requirements: string | null;
  headcount: number | null;
  education: string | null;
  trialPeriod: string | null;
  businessContents: string | null;
  jobInformation: string | null;
  imageUrls: string[];
  status: JobPostingStatus;
  rejectionReason: string | null;
  publishedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

type JobType = 'full_time' | 'contract' | 'dispatch' | 'part_time' | 'freelance';
type JobPostingStatus = 'draft' | 'under_review' | 'published' | 'rejected' | 'closed';

// === 紹介 ===
interface Referral {
  id: string;
  referrerCompanyId: string;
  referredCompanyId: string;
  createdAt: Date;
}
```

### 認証サービス (AuthService)
**Responsibilities:**
- LINEログインのOAuth 2.0フロー処理
- Twilio SMS認証の送信・検証
- JWTセッション管理
- 電話番号変更時の再認証強制

**Key Methods:**
- `initiateLineLogin()` - LINE認証URLへリダイレクト
- `handleLineCallback(code: string)` - トークン取得・ユーザー作成/ログイン
- `sendSmsVerification(phoneNumber: string)` - SMS認証コード送信
- `verifySmsCode(userId: string, code: string)` - 認証コード検証
- `updatePhoneNumber(userId: string, newPhoneNumber: string)` - 電話番号変更・再認証トリガー

### 企業管理サービス (CompanyService)
**Responsibilities:**
- 企業CRUD・ステータス管理（仮登録→本登録）
- 受注意欲の管理・自動変更スケジューリング
- ユーザー招待・権限管理
- Stripe Identity連携（本人確認）
- 反社チェック連携・有効期限管理

**Key Methods:**
- `createCompany(data: CreateCompanyInput)` - 企業作成（仮登録）
- `updateCompany(companyId: string, data: UpdateCompanyInput)` - 企業情報更新
- `setReceivingInterest(companyId: string, interest: ReceivingInterest)` - 受注意欲設定
- `generateInviteCode(companyId: string)` - 招待コード生成
- `addUserToCompany(companyId: string, userId: string, inviteCode: string)` - ユーザー追加
- `initiateIdentityVerification(companyId: string)` - Stripe Identity開始
- `initiateAntiSocialCheck(companyId: string)` - 反社チェック申込・Stripe決済

### ユーザー管理サービス (UserService)
**Responsibilities:**
- ユーザープロフィールCRUD
- 施工実績の複数レコード管理
- 資格管理
- スケジュール（対応可能日程）管理

**Key Methods:**
- `updateProfile(userId: string, data: UpdateProfileInput)` - プロフィール更新
- `addConstructionRecord(userId: string, data: ConstructionRecordInput)` - 施工実績追加
- `updateConstructionRecord(recordId: string, data: ConstructionRecordInput)` - 施工実績更新
- `deleteConstructionRecord(recordId: string)` - 施工実績削除
- `updateAvailability(userId: string, dates: DateRange[])` - 対応可能日程更新

### 案件管理サービス (ProjectService)
**Responsibilities:**
- 案件CRUD
- 企業内での案件共有
- 審査ステータス管理

**Key Methods:**
- `createProject(companyId: string, data: CreateProjectInput)` - 案件作成（審査中）
- `updateProject(projectId: string, data: UpdateProjectInput)` - 案件更新
- `submitForReview(projectId: string)` - 審査提出
- `searchProjects(filters: ProjectSearchFilters)` - 案件検索

### マッチングサービス (MatchingService)
**Responsibilities:**
- 案件への応募処理
- 応募承認・マッチング成立処理
- チャットルーム自動作成

**Key Methods:**
- `applyToProject(projectId: string, companyId: string, userIds: string[])` - 応募
- `approveApplication(applicationId: string)` - 承認・マッチング成立
- `rejectApplication(applicationId: string)` - 見送り

### メッセージサービス (MessageService)
**Responsibilities:**
- リアルタイムチャット（Supabase Realtime）
- ファイル添付
- 未読管理

**Key Methods:**
- `sendMessage(chatRoomId: string, userId: string, content: string, attachments?: File[])` - メッセージ送信
- `getMessages(chatRoomId: string, cursor?: string)` - メッセージ取得（ページネーション）
- `markAsRead(chatRoomId: string, userId: string)` - 既読処理

### 通知サービス (NotificationService)
**Responsibilities:**
- アプリ内通知の作成・配信
- LINE Messaging APIによるプッシュ通知
- 通知設定管理

**Key Methods:**
- `sendNotification(userId: string, type: NotificationType, data: NotificationData)` - 通知送信
- `sendLineNotification(lineUserId: string, message: string)` - LINE通知送信
- `updateNotificationSettings(userId: string, settings: NotificationSettings)` - 通知設定更新

### 求人掲載サービス (JobPostingService)
**Responsibilities:**
- 求人情報CRUD・審査ステータス管理
- 求人ボックス用XMLフィード生成
- スタンバイ用XMLフィード生成

**Key Methods:**
- `createJobPosting(companyId: string, data: CreateJobPostingInput)` - 求人作成
- `generateKyujinBoxFeed()` - 求人ボックスXMLフィード生成
- `generateStanbyFeed()` - スタンバイXMLフィード生成

### 公開サイトサービス (PublicSiteService)
**Responsibilities:**
- 企業紹介ページの自動生成（SSG/ISR）
- 案件紹介ページの自動生成
- メタタグ・構造化データ・OGP設定
- サイトマップ自動生成

**Key Methods:**
- `generateCompanyPage(companyId: string)` - 企業ページ生成
- `generateProjectPage(projectId: string)` - 案件ページ生成
- `generateSitemap()` - sitemap.xml生成

### 紹介サービス (ReferralService)
**Responsibilities:**
- 紹介コード生成
- LINE共有URL生成
- 紹介実績カウント・バッジ付与

**Key Methods:**
- `generateReferralLink(companyId: string)` - LINE共有用紹介リンク生成
- `processReferral(referralCode: string, newCompanyId: string)` - 紹介実績記録
- `updateReferralBadge(companyId: string)` - バッジ判定・更新

### 運営管理サービス (AdminService)
**Responsibilities:**
- 企業承認・差し戻し・停止
- 案件審査・承認・差し戻し
- 求人審査・承認・差し戻し
- ダッシュボード統計

**Key Methods:**
- `approveCompany(companyId: string)` - 企業承認（本登録）
- `rejectCompany(companyId: string, reason: string)` - 企業差し戻し
- `approveProject(projectId: string)` - 案件承認（公開）
- `rejectProject(projectId: string, reason: string)` - 案件差し戻し
- `approveJobPosting(jobPostingId: string)` - 求人承認
- `rejectJobPosting(jobPostingId: string, reason: string)` - 求人差し戻し
- `suspendCompany(companyId: string)` - 企業停止

## Data Models

### Database Schema

```sql
-- 企業
CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  contact_info TEXT NOT NULL,
  construction_license_number TEXT,
  strengths TEXT,
  specialties TEXT,
  logo_url TEXT,
  photo_urls TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'provisional',
  receiving_interest TEXT NOT NULL DEFAULT 'if_timing',
  receiving_interest_set_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  identity_verification_status TEXT NOT NULL DEFAULT 'none',
  stripe_identity_session_id TEXT,
  anti_social_check_status TEXT NOT NULL DEFAULT 'none',
  anti_social_check_expires_at TIMESTAMPTZ,
  referral_code TEXT UNIQUE NOT NULL,
  referral_count INT NOT NULL DEFAULT 0,
  referral_badge TEXT,
  average_rating NUMERIC(2,1) NOT NULL DEFAULT 0,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ユーザー
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES companies(id),
  line_user_id TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  phone_number TEXT UNIQUE NOT NULL,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  role TEXT NOT NULL DEFAULT 'member',
  job_category TEXT,
  qualifications TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 施工実績
CREATE TABLE construction_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  count INT NOT NULL,
  years_of_experience INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 対応可能日程
CREATE TABLE user_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  available_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, available_date)
);

-- 案件
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id),
  created_by_user_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  required_job_categories TEXT[] DEFAULT '{}',
  required_headcount INT NOT NULL DEFAULT 1,
  location TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  compensation TEXT NOT NULL,
  required_qualifications TEXT[] DEFAULT '{}',
  required_experience_years INT,
  status TEXT NOT NULL DEFAULT 'draft',
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 応募
CREATE TABLE applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  applicant_company_id UUID NOT NULL REFERENCES companies(id),
  assigned_user_ids UUID[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(project_id, applicant_company_id)
);

-- チャットルーム
CREATE TABLE chat_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  company_ids UUID[] NOT NULL,
  participant_user_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- メッセージ
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_room_id UUID NOT NULL REFERENCES chat_rooms(id),
  sender_user_id UUID NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,
  attachment_urls TEXT[] DEFAULT '{}',
  read_by_user_ids UUID[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 通知
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  reference_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 評価
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id),
  reviewer_company_id UUID NOT NULL REFERENCES companies(id),
  target_company_id UUID NOT NULL REFERENCES companies(id),
  rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(project_id, reviewer_company_id)
);

-- 求人情報
CREATE TABLE job_postings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id),
  reference_number TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  state TEXT NOT NULL,
  city TEXT NOT NULL,
  station TEXT,
  salary TEXT NOT NULL,
  job_type TEXT NOT NULL,
  benefits TEXT NOT NULL,
  insurance TEXT NOT NULL,
  prevent_smoke TEXT NOT NULL,
  working_hours TEXT NOT NULL,
  holiday TEXT NOT NULL,
  contract_period TEXT NOT NULL,
  requirements TEXT,
  headcount INT,
  education TEXT,
  trial_period TEXT,
  business_contents TEXT,
  job_information TEXT,
  image_urls TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',
  rejection_reason TEXT,
  published_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 紹介実績
CREATE TABLE referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_company_id UUID NOT NULL REFERENCES companies(id),
  referred_company_id UUID NOT NULL REFERENCES companies(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(referred_company_id)
);

-- SMS認証コード
CREATE TABLE sms_verification_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- インデックス
CREATE INDEX idx_users_company_id ON users(company_id);
CREATE INDEX idx_users_line_user_id ON users(line_user_id);
CREATE INDEX idx_construction_records_user_id ON construction_records(user_id);
CREATE INDEX idx_projects_company_id ON projects(company_id);
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_applications_project_id ON applications(project_id);
CREATE INDEX idx_messages_chat_room_id ON messages(chat_room_id);
CREATE INDEX idx_notifications_user_id_is_read ON notifications(user_id, is_read);
CREATE INDEX idx_job_postings_status ON job_postings(status);
CREATE INDEX idx_companies_receiving_interest ON companies(receiving_interest, receiving_interest_set_at);
CREATE INDEX idx_companies_status ON companies(status);
```

### File Storage Structure

```
/storage
  /companies
    /{companyId}
      /logo.{ext}
      /photos
        /{photoId}.{ext}
  /job-postings
    /{jobPostingId}
      /images
        /{imageId}.{ext}
  /messages
    /{chatRoomId}
      /{messageId}
        /{filename}.{ext}
```

## External API Integration

| サービス | 用途 | ライブラリ | 認証方式 |
|---|---|---|---|
| LINE Login | OAuth認証 | `@line/liff` / REST API | Channel ID + Secret |
| LINE Messaging API | プッシュ通知 | `@line/bot-sdk` | Channel Access Token |
| Twilio | SMS認証 | `twilio` | Account SID + Auth Token |
| Stripe Identity | 免許証本人確認 | `stripe` | Secret Key |
| Stripe Payments | 反社チェック決済 | `stripe` | Secret Key |
| 反社チェックAPI | 反社チェック | 運営手動審査 or 外部API | API Key |

### エラーハンドリング戦略（外部API）
- リトライ: 一時的なエラー（5xx、タイムアウト）は最大3回、エクスポネンシャルバックオフでリトライ
- フォールバック: SMS送信失敗時はユーザーに再送ボタンを提示
- Webhook検証: Stripe / LINE のWebhookは署名検証を必ず行う

## Scheduled Jobs

| ジョブ | 実行間隔 | 処理内容 |
|---|---|---|
| 受注意欲自動変更 | 毎日1回 | 「今すぐ欲しい」設定から2週間経過で「タイミング合えば」に変更。「少し先で欲しい」から4週間経過で同様 |
| 反社チェック期限通知 | 毎日1回 | 有効期限30日前の企業に更新通知を送信 |
| XMLフィード更新 | 求人公開/更新/終了時 | 求人ボックス・スタンバイのフィードを再生成しキャッシュ更新 |

## Error Handling

| エラー種別 | 対処方針 |
|---|---|
| 認証エラー（LINE/SMS） | ユーザーにリトライを促すUIを表示。SMS認証コードは5分で失効 |
| 外部API障害（Stripe/Twilio） | リトライ後も失敗の場合、ステータスを「pending」に保持し運営に通知 |
| 入力バリデーションエラー | フォーム送信前にクライアントサイドバリデーション + サーバーサイドで再検証 |
| 権限エラー | 仮登録企業・未SMS認証ユーザーのアクセスはミドルウェアで一律ブロック |
| ファイルアップロードエラー | ファイルサイズ（8MB）・形式チェック。失敗時はユーザーに具体的なエラーメッセージを表示 |
| 競合（同時応募等） | DBのUNIQUE制約 + アプリケーションレベルの楽観的ロック |

## Testing Strategy

| テスト種別 | 対象 | ツール |
|---|---|---|
| 単体テスト | サービスロジック（マッチング判定、バッジ計算、フィード生成等） | Vitest |
| 結合テスト | API Routes + DB操作 | Vitest + Supabase ローカル |
| E2Eテスト | 認証フロー、案件投稿から応募からマッチングからメッセージの一連の流れ | Playwright |
| XMLフィードテスト | 求人ボックス・スタンバイのXML仕様準拠検証 | Vitest + XMLバリデーション |
