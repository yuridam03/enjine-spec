# 45-5. 企業管理・ダッシュボード画面UI適用

**日付**: 2026-03-16
**親タスク**: 45. UIブランディング統一
**カテゴリ**: デザイン
**タグ**: company, dashboard, brand, ui, members, referrals
**ステータス**: 実装済み（事後Plan作成）

---

## 背景/目的

Task 45-1〜45-4 でデザインシステム（ブランドカラー、フォント、共通UIコンポーネント）が確立された。
本タスクでは、企業管理画面群（企業ダッシュボード、企業編集、メンバー管理、紹介管理）に
ブランドデザインを適用し、画面全体の一貫性を確保する。

対象画面:
- 企業ダッシュボード（`/company` — CompanyProfile）
- 企業情報編集（`/company/edit` — CompanyEditForm, LogoUploader, PhotoGallery）
- メンバー管理（`/company/members` — InviteSection, MemberList, MemberCard）
- 紹介管理（`/company/referrals` — ReferralList, ReferralSection）
- 付随セクション: AntiSocialCheckSection, IdentityVerificationSection, ReceivingInterestSelector, StatusBadge

## 非ゴール

- 管理画面（Admin）のUI変更（Task 45-8 で対応）
- 認証画面のUI変更（Task 45-4 で対応）
- 新機能の追加・ロジック変更
- ダークモード対応
- レスポンシブデザインの大幅変更（Task 27 で対応済み）
- 公開ページ（`(public)` ルート）の企業一覧・詳細（Task 45-6 等で対応）

## 関連する過去plan

- Task 45-1〜45-4: デザインシステム定義・基盤適用（Planファイルなし）
- `docs/plans/2026-03-16_task45-6_project-job-search-ui.md` — 案件・求人・検索画面UI適用
- `docs/plans/2026-03-16_task45-7_message-notification-profile-ui.md` — メッセージ・通知・プロフィールUI適用
- `docs/plans/2026-03-16_task45-8_admin-ui.md` — 管理画面UI適用
- `docs/plans/2026-03-13_task9-company-management-ui.md` — 企業管理UI設計

## 前提条件・制約

- ブランドカラーは CSS カスタムプロパティで定義済み（`src/app/globals.css`）
  - `brand-primary`: #BB0000（深紅）
  - `brand-primary-hover`: #9A0000
  - `brand-primary-light`: #FEE2E2
  - `brand-secondary`: #CA8A04（金）
  - `brand-secondary-light`: #FEF9C3
  - `brand-secondary-text`: #92400E
  - セマンティック: success #16A34A, warning #CA8A04, error #DC2626, info #2563EB, line-green #06C755
- グレー系は `stone` パレット（warm gray）で統一
- フォント: Noto Sans JP（本文）/ Noto Serif JP（見出し）
- Tailwind v4 + `@theme inline` で brand-* をユーティリティクラスとして使用可能
- ステータスバッジの色（green=本登録, yellow=仮登録, red=停止）は意味的カラーとして維持

## 設計方針

### 採用案: 段階的ブランド適用（stone統一 + brand-primary CTA + font-serif 見出し）

各コンポーネントに対して以下の3軸で統一を図る:

1. **ニュートラルカラー統一**: `gray-*`/`zinc-*`/`slate-*` → `stone-*`（warm gray）
2. **ブランドカラー適用**: CTAボタン・リンクに `brand-primary`/`brand-primary-hover`、
   アクセントに `brand-primary-light`/`brand-secondary`
3. **タイポグラフィ統一**: 見出し（h1/h2/h3）に `font-serif`（Noto Serif JP）を適用
4. **セマンティックカラー温存**: ステータスバッジ（green/yellow/red）、
   フォーム検証（red-*）、成功通知（green-*）は意味的カラーとして維持

### 見送った案: 全色をbrand-*に強制変換

- ステータスバッジの green/yellow/red を brand-primary/secondary に変換する案
- 却下理由: ステータスの意味が失われ、ユーザビリティが低下する
- UXの慣習（緑=OK、赤=NG、黄=注意）を尊重すべき

## 影響範囲

### 対象ファイル一覧（13ファイル）

#### ページファイル（5ファイル）

| # | ファイル | 変更内容 |
|---|---------|---------|
| 1 | `src/app/company/layout.tsx` | 背景色 `bg-white` → `bg-stone-50`（off-white統一）、hover色調整 |
| 2 | `src/app/company/page.tsx` | 変更不要（CompanyProfile コンポーネントに委譲） |
| 3 | `src/app/company/edit/page.tsx` | font-serif 確認、stone-* 確認 |
| 4 | `src/app/company/members/page.tsx` | font-serif 確認、stone-* 確認 |
| 5 | `src/app/company/referrals/page.tsx` | font-serif 確認、stone-* 確認 |

#### コンポーネントファイル（8ファイル）

| # | ファイル | 行数 | 変更内容 | 優先度 |
|---|---------|------|---------|--------|
| 6 | `src/components/company/CompanyProfile.tsx` | 198 | brand-primary CTA、font-serif、stone-* | 高 |
| 7 | `src/components/company/CompanyEditForm.tsx` | 321 | font-serif 見出し追加、brand-primary 送信ボタン | 高 |
| 8 | `src/components/company/LogoUploader.tsx` | 180 | brand-primary/40 ローディング、font-serif | 中 |
| 9 | `src/components/company/PhotoGallery.tsx` | 187 | brand-primary/40,60 オーバーレイ | 中 |
| 10 | `src/components/company/InviteSection.tsx` | 121 | font-serif 見出し追加、brand-primary リンク | 中 |
| 11 | `src/components/company/MemberList.tsx` | 123 | font-serif 見出し追加、stone-* 統一 | 中 |
| 12 | `src/components/company/ReferralList.tsx` | 157 | font-serif 見出し追加、スピナー色 brand-primary | 中 |
| 13 | `src/components/company/ReferralSection.tsx` | 106 | font-serif 見出し追加、brand-primary リンク | 中 |

#### 変更不要（適用済み or 構造的に不要）

| ファイル | 理由 |
|---------|------|
| `MemberCard.tsx` | サブコンポーネント、見出しなし、stone-* 使用済み |
| `StatusBadge.tsx` | セマンティックカラー使用、stone-* fallback 適切 |
| `AntiSocialCheckSection.tsx` | brand-primary CTA 適用済み（orange-* は期限切れ警告用で適切） |
| `IdentityVerificationSection.tsx` | brand-primary CTA 適用済み |
| `ReceivingInterestSelector.tsx` | セマンティックカラー使用（red/yellow/gray は受注意欲レベル表示） |

## 実装ステップ

### Step 1: レイアウト・ページのブランド適用（1ファイル）
**対象**: `src/app/company/layout.tsx`
- 背景色: `bg-white` → `bg-stone-50`（off-white統一、他画面と一致）
- 戻るリンク hover: `hover:text-stone-900` → 維持（secondary navigation パターン）

**コミットポイント**: Step 1 完了後

### Step 2: CompanyProfile のブランド強化（1ファイル）
**対象**: `src/components/company/CompanyProfile.tsx`
- brand-primary CTA ボタン（編集、メンバー管理等のリンク）
- font-serif 見出し
- stone-* ニュートラルカラー統一
- 仮登録警告バナーのセマンティックカラー維持

**コミットポイント**: Step 2 完了後

### Step 3: 企業編集画面のブランド適用（3ファイル）
**対象**: CompanyEditForm.tsx, LogoUploader.tsx, PhotoGallery.tsx
- CompanyEditForm: h2 に font-serif 追加、送信ボタン brand-primary
- LogoUploader: font-serif 確認、brand-primary/40 ローディング
- PhotoGallery: brand-primary/40,60 オーバーレイ

**コミットポイント**: Step 3 完了後

### Step 4: メンバー管理のブランド適用（2ファイル）
**対象**: InviteSection.tsx, MemberList.tsx
- InviteSection: h3 に font-serif 追加、brand-primary 再生成リンク
- MemberList: h3 に font-serif 追加、stone-* 統一

**コミットポイント**: Step 4 完了後

### Step 5: 紹介管理のブランド適用（2ファイル）
**対象**: ReferralList.tsx, ReferralSection.tsx
- ReferralList: font-serif 見出し追加、スピナー `border-t-blue-600` → `border-t-brand-primary`
- ReferralSection: font-serif 見出し追加、brand-primary リンク

**コミットポイント**: Step 5 完了後

### Step 6: セルフレビュー＆テスト
- lint / type-check 通過確認
- 既存テスト実行（design-system.test.ts 含む）
- diff 通読
- ビルド確認

## リスクとロールバック

### リスク
- **低**: 全変更はCSSクラス名の置換・追加のみ。ロジック変更なし
- **低**: font-serif 追加がレイアウト崩れを起こす可能性（フォントサイズ差異）
  → Noto Serif JP と Noto Sans JP はメトリクスが近いため影響軽微

### ロールバック
- `git revert` で即座に戻せる
- API変更なし、DB変更なし

## テスト計画

1. **静的チェック**: `npm run lint && npm run type-check`
2. **既存テスト**: `npm test`（design-system.test.ts でブランドトークン存在確認）
3. **ビルド確認**: `npm run build`
4. **目視確認**: `/company`、`/company/edit`、`/company/members`、`/company/referrals` の各画面

## 未決事項

- なし（事後Plan作成のため、実装は完了済み）

---

## 実装乖離チェック結果

### 監査方法

全対象ファイル（13ファイル + 関連5ファイル）を読み取り、以下の3軸で評価:
1. ブランドカラー（brand-*）の使用状況
2. ニュートラルカラー（stone-* vs gray-*/zinc-*/slate-*）の統一状況
3. タイポグラフィ（font-serif）の見出し適用状況

### ステップ別の適合状況

#### Step 1: レイアウト — △ 一部未適用

| 項目 | Plan想定 | 現行実装 | 乖離 |
|------|---------|---------|------|
| 背景色 | `bg-stone-50` | `bg-white` | **乖離あり**: off-white 統一が未実施 |
| 戻るリンク hover | `hover:text-stone-900` 維持 | `hover:text-stone-900` | ✓ 一致 |
| border | `border-stone-200` | `border-stone-200` | ✓ 一致 |

#### Step 2: CompanyProfile — ✓ 適合

| 項目 | Plan想定 | 現行実装 | 乖離 |
|------|---------|---------|------|
| brand-primary CTA | あり | `bg-brand-primary hover:bg-brand-primary-hover`（L167, L178） | ✓ 一致 |
| font-serif | h1 に適用 | `font-serif text-xl`（L45） | ✓ 一致 |
| stone-* | 統一 | stone-900, stone-200, stone-500, stone-50 使用 | ✓ 一致 |
| brand-primary-light | アクセント | `bg-brand-primary-light`（L167） | ✓ 一致 |

#### Step 3: 企業編集画面 — △ 一部未適用

| ファイル | 項目 | Plan想定 | 現行実装 | 乖離 |
|---------|------|---------|---------|------|
| CompanyEditForm | font-serif h2 | あり | `text-lg font-bold`（L146）— **font-serif なし** | **乖離あり** |
| CompanyEditForm | brand-primary ボタン | あり | `bg-brand-primary hover:bg-brand-primary-hover`（L225） | ✓ 一致 |
| CompanyEditForm | stone-* | 統一 | stone-900, stone-700, stone-300 使用 | ✓ 一致 |
| LogoUploader | font-serif h2 | 確認 | `font-serif text-lg font-bold`（L116） | ✓ 一致 |
| LogoUploader | brand-primary/40 | あり | `bg-brand-primary/40`（L129） | ✓ 一致 |
| PhotoGallery | brand-primary overlay | あり | `bg-brand-primary/40`（L133）, `/60`（L142） | ✓ 一致 |

#### Step 4: メンバー管理 — △ 一部未適用

| ファイル | 項目 | Plan想定 | 現行実装 | 乖離 |
|---------|------|---------|---------|------|
| InviteSection | font-serif h3 | あり | `text-sm font-semibold`（L66）— **font-serif なし** | **乖離あり** |
| InviteSection | brand-primary リンク | あり | `text-brand-primary`（L113） | ✓ 一致 |
| MemberList | font-serif h3 | あり | `text-sm font-semibold`（L100）— **font-serif なし** | **乖離あり** |

#### Step 5: 紹介管理 — △ 一部未適用

| ファイル | 項目 | Plan想定 | 現行実装 | 乖離 |
|---------|------|---------|---------|------|
| ReferralList | font-serif | あり | **font-serif なし** | **乖離あり** |
| ReferralList | スピナー色 | `border-t-brand-primary` | `border-t-blue-600`（L70） | **乖離あり**: 非ブランドカラー残存 |
| ReferralSection | font-serif h3 | あり | `text-sm font-semibold`（L49）— **font-serif なし** | **乖離あり** |
| ReferralSection | LINE ボタン色 | CSS class | `backgroundColor: '#06C755'`（L66）— インラインスタイル | **軽微な乖離**: globals.css に `--color-line-green` 定義済みだが未使用 |

### 乖離サマリー

#### 未適用項目（要修正: 7件）

| # | ファイル | 項目 | 現状 | 修正内容 |
|---|---------|------|------|---------|
| 1 | `company/layout.tsx` | 背景色 | `bg-white` | → `bg-stone-50` |
| 2 | `CompanyEditForm.tsx` | h2 font-serif | なし | → `font-serif` 追加 |
| 3 | `InviteSection.tsx` | h3 font-serif | なし | → `font-serif` 追加 |
| 4 | `MemberList.tsx` | h3 font-serif | なし | → `font-serif` 追加 |
| 5 | `ReferralList.tsx` | 全体 font-serif | なし | → 見出しに `font-serif` 追加 |
| 6 | `ReferralList.tsx` | スピナー色 | `border-t-blue-600` | → `border-t-brand-primary` |
| 7 | `ReferralSection.tsx` | h3 font-serif | なし | → `font-serif` 追加 |

#### 軽微な乖離（許容可能: 1件）

| # | ファイル | 項目 | 現状 | 備考 |
|---|---------|------|------|------|
| 1 | `ReferralSection.tsx` | LINE ボタン色 | インラインスタイル `#06C755` | `globals.css` に `--color-line-green: #06C755` 定義済み。Tailwind クラス `text-line-green` / `bg-line-green` に置換可能だが、LINE公式ブランドカラーとして直書きも許容 |

#### 適用済み・適合（問題なし: 11ファイル）

| ファイル | brand-* | stone-* | font-serif | 総合 |
|---------|---------|---------|-----------|------|
| CompanyProfile.tsx | ✓ | ✓ | ✓ | ✓ 適合 |
| LogoUploader.tsx | ✓ | ✓ | ✓ | ✓ 適合 |
| PhotoGallery.tsx | ✓ | ✓ | N/A | ✓ 適合 |
| MemberCard.tsx | N/A | ✓ | N/A | ✓ 適合 |
| StatusBadge.tsx | N/A | ✓ | N/A | ✓ 適合 |
| AntiSocialCheckSection.tsx | ✓ | ✓ | △ | ✓ 許容 |
| IdentityVerificationSection.tsx | ✓ | ✓ | △ | ✓ 許容 |
| ReceivingInterestSelector.tsx | N/A | ✓ | △ | ✓ 許容 |
| company/page.tsx | N/A | N/A | N/A | ✓ 委譲 |
| company/edit/page.tsx | N/A | ✓ | ✓ | ✓ 適合 |
| company/members/page.tsx | N/A | ✓ | ✓ | ✓ 適合 |
| company/referrals/page.tsx | N/A | ✓ | ✓ | ✓ 適合 |

### 品質・設計上の懸念点

1. **font-serif の適用粒度が不統一**: ページレベルの h1 は font-serif 適用済みだが、
   コンポーネント内部の h2/h3 セクション見出しは未適用のものが多い。
   h3 以下のセクション見出しに font-serif を適用すべきかは設計判断が分かれる
   （小さい見出しに serif フォントを使うと視認性が下がる場合がある）。

2. **`bg-white` vs `bg-stone-50` の不統一**: company/layout.tsx が `bg-white` を使用しており、
   他の画面（admin, public）の `bg-stone-50` と不一致。off-white 統一の方針に照らすと修正が望ましい。

3. **非ブランドカラーの残存**: ReferralList.tsx の `blue-600` スピナーは明確なブランド違反。
   `brand-primary` に置換すべき。

4. **全体的な適用率は高い**: 13ファイル中、ブランドカラー（brand-*）は適切に使用されており、
   `gray-*`/`zinc-*`/`slate-*` の混入はゼロ。stone-* 統一は完全。
   主な残課題は font-serif の小見出しへの適用と、1箇所の非ブランドカラー（blue-600）のみ。
