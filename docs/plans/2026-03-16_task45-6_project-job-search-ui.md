# Task 45-6: 案件・求人・検索画面UI適用

## 背景/目的

Task 45-1〜45-5 でデザインシステム（ブランドカラー、フォント、共通UIコンポーネント）が確立・適用された。
しかし、案件（Project）・求人（Job Posting）・検索（Search）関連の一部コンポーネントには、
ハードコードされた Tailwind カラー（yellow-*, green-*, red-*, orange-*, slate-*）が残存している。

本タスクでは、これらの残存箇所をブランドデザインシステムに統一し、
画面全体の一貫性を完成させる。

## 非ゴール

- 新機能の追加・ロジック変更
- レスポンシブデザインの改善（別タスク: task27）
- ダークモード対応（設計方針として排除済み）
- 管理画面（Admin）のUI変更（45-5 で完了）
- 認証画面のUI変更（45-4 で完了）
- 公開ページのヘッダー/フッター変更（適用済み）

## 関連する過去plan

- `docs/plans/2026-03-16_task45-1_design-system.md` — デザインシステム定義
- `docs/plans/2026-03-13_task15-project-crud-api.md` — 案件CRUD API
- `docs/plans/2026-03-13_task16-project-posting-management-ui.md` — 案件管理UI
- `docs/plans/2026-03-13_task17-project-search-browse.md` — 案件検索
- `docs/plans/2026-03-13_task18-company-user-search.md` — 企業/ユーザー検索
- `docs/plans/2026-03-14_job-posting-1_api-backend.md` — 求人API
- `docs/plans/2026-03-14_job-posting-2_ui-frontend.md` — 求人UI

## 前提条件・制約

- ブランドカラーは CSS カスタムプロパティで定義済み（globals.css）
  - `brand-primary`: #BB0000（深紅）
  - `brand-primary-hover`: #9A0000
  - `brand-primary-light`: #FEE2E2
  - `brand-secondary`: #CA8A04（金）
  - `brand-secondary-light`: #FEF9C3
  - `brand-secondary-text`: #92400E
  - セマンティック: success #16A34A, warning #CA8A04, error #DC2626, info #2563EB
- グレー系は stone パレット（warm gray）で統一済み
- フォント: Noto Sans JP / Noto Serif JP
- Tailwind v4 + `@theme inline` で brand-* をユーティリティクラスとして使用可能
- **ステータスバッジのカラー方針**: ステータスを示す色（green=公開中、yellow=審査中、red=却下）は
  意味的に正しい色であるため、brand-primary/secondary への置換は不適切。
  ただし `slate-*` → `stone-*` への統一は必須。

## 設計方針

### 採用案: セマンティックカラーの温存 + stone統一 + バッジ整合性

ステータスバッジ（published=green, under_review=yellow, rejected=red, closed=stone, draft=stone）の
意味的カラーはそのまま維持する。これらは「ブランドカラー」ではなく「情報伝達カラー」であり、
無理にbrand-primary/secondaryに寄せると可読性が低下する。

変更対象は以下に限定:
1. **`slate-*` → `stone-*`**: 冷灰 → 暖灰の統一（1箇所 × 2ファイル）
2. **星評価の `text-yellow-600`** → `text-amber-500` or `text-brand-secondary`: 金色に寄せる
3. **バッジコンポーネントの色統一**: BadgeDisplay.tsx, ProjectPageContent.tsx の
   verification/referral バッジカラーを brand-primary-light / brand-secondary-light 系に統一
4. **エラー表示の統一**: red-* 系のエラー表示は Tailwind の red を使い続けるが、
   クラス名のバリエーション（red-500 vs red-600 vs red-700）を整理する
5. **削除ボタンの統一**: 赤系を維持しつつ、hover 状態を統一する

### 見送った案: 全色をbrand-*に強制変換

- ステータスバッジの green/yellow/red を brand-primary/secondary に変換する案
- 却下理由: ステータスの意味が失われ、ユーザビリティが低下する
- UXの慣習（緑=OK、赤=NG、黄=注意）を尊重すべき

## 影響範囲

### 変更対象ファイル（11ファイル）

| # | ファイル | 変更内容 | 優先度 |
|---|---------|---------|--------|
| 1 | `src/components/projects/ProjectStatusBadge.tsx` | slate→stone, バッジスタイル微調整 | 高 |
| 2 | `src/components/job-postings/JobPostingStatusBadge.tsx` | slate→stone, バッジスタイル微調整 | 高 |
| 3 | `src/components/search/BadgeDisplay.tsx` | green/yellow/orange → brand系に統一 | 高 |
| 4 | `src/components/public/ProjectPageContent.tsx` | verification/referralバッジ色統一 | 高 |
| 5 | `src/components/search/CompanySearchCard.tsx` | 星評価色の統一 | 中 |
| 6 | `src/components/search/UserDetailView.tsx` | 星評価色の統一 | 中 |
| 7 | `src/components/projects/ProjectDetail.tsx` | エラー/警告バナーの色整理 | 中 |
| 8 | `src/components/projects/ProjectForm.tsx` | フォームエラー色の整理 | 中 |
| 9 | `src/components/job-postings/JobPostingDetail.tsx` | エラー/警告バナーの色整理 | 中 |
| 10 | `src/components/job-postings/JobPostingForm.tsx` | フォームエラー色の整理 | 中 |
| 11 | `src/components/job-postings/JobPostingImageUpload.tsx` | yellow-600 → brand-secondary-text | 低 |

### 変更なし（適用済み確認済み）

- ProjectList.tsx ✓
- ProjectCard.tsx ✓
- SearchProjectCard.tsx ✓
- ProjectSearchFilter.tsx ✓
- JobPostingList.tsx ✓
- JobPostingCard.tsx ✓
- SearchFilters.tsx ✓
- SearchSortSelector.tsx ✓
- SearchPagination.tsx ✓
- Pagination.tsx ✓
- PublicHeader.tsx ✓
- PublicFooter.tsx ✓
- CompanyListCard.tsx ✓
- ListingFilters.tsx ✓
- ProjectListCard.tsx ✓
- UserSummaryItem.tsx ✓
- PublicProjectDetail.tsx ✓
- CompanyProfile.tsx ✓

## 実装ステップ

### Step 1: ステータスバッジの統一（2ファイル）
**対象**: ProjectStatusBadge.tsx, JobPostingStatusBadge.tsx
**変更内容**:
- `bg-slate-100 text-slate-700` → `bg-stone-100 text-stone-700`（closed ステータス）
- 他のステータス色（green/yellow/red）は維持

**コミットポイント**: Step 1 完了後

### Step 2: バッジ・認証マーク系の色統一（2ファイル）
**対象**: BadgeDisplay.tsx, ProjectPageContent.tsx
**変更内容**:
- 本人確認バッジ: `bg-green-100 text-green-700` → `bg-emerald-50 text-emerald-700`（warm系に寄せる）
- 反社チェックバッジ: `bg-green-100 text-green-800` → `bg-emerald-50 text-emerald-700`
- 紹介バッジ gold: `bg-yellow-100 text-yellow-700` → `bg-brand-secondary-light text-brand-secondary-text`
- 紹介バッジ bronze: `bg-orange-100 text-orange-700` → `bg-amber-50 text-amber-700`

**コミットポイント**: Step 2 完了後

### Step 3: 星評価・受注意欲の色統一（3ファイル）
**対象**: CompanySearchCard.tsx, UserDetailView.tsx, JobPostingImageUpload.tsx
**変更内容**:
- 星評価: `text-yellow-600` → `text-amber-500`（より金色に近い暖色）
- 画像上限警告: `text-yellow-600` → `text-brand-secondary`
- 受注意欲ラベル（CompanySearchCard）: `text-red-600`/`text-orange-600` は状態表示のため維持

**コミットポイント**: Step 3 完了後

### Step 4: エラー/警告バナーの色整理（4ファイル）
**対象**: ProjectDetail.tsx, ProjectForm.tsx, JobPostingDetail.tsx, JobPostingForm.tsx
**変更内容**:
- エラーバナー: `border-red-200 bg-red-50 text-red-700` で統一（バリエーション整理のみ）
- 警告バナー（審査中等）: `border-amber-200 bg-amber-50 text-amber-700` で統一
  （yellow → amber に寄せて warm 系に統一）
- 削除ボタン: `border-red-300 text-red-600 hover:bg-red-50` で統一
- フォームエラー: `text-red-600`（エラーメッセージ）, `border-red-500`（入力枠）で統一
- 必須マーク `*`: `text-red-500` → `text-red-600` に統一

**コミットポイント**: Step 4 完了後

### Step 5: セルフレビュー＆テスト
- lint / type-check 実行
- 既存テスト実行（design-system.test.ts 含む）
- diff 通読
- ビルド確認

**コミットポイント**: 必要な修正があればここで

## リスクとロールバック

### リスク
- **低**: ステータスバッジの色変更で既存のスクリーンショットテストがある場合は失敗する可能性
  → 現時点でビジュアルリグレッションテストは未導入のため影響なし
- **低**: amber/emerald がTailwindデフォルトパレットに含まれるか
  → Tailwind v4 では含まれている

### ロールバック
- 全変更はCSSクラス名の置換のみ。`git revert` で即座に戻せる
- ロジック変更なし、API変更なし、DB変更なし

## テスト計画

1. **静的チェック**: `npm run lint && npm run type-check`
2. **既存テスト**: `npm test`（design-system.test.ts で brand token の存在確認）
3. **ビルド確認**: `npm run build`
4. **目視確認**: 案件一覧/詳細、求人一覧/詳細、検索画面のスクショ比較

## 未決事項

- なし（全変更内容が特定済み）
