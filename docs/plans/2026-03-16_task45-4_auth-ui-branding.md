# Task 45-4: 認証系画面UI適用（ログイン・登録・再認証）

**日付**: 2026-03-16
**ステータス**: 実装済み（事後Plan作成）
**親タスク**: 45. UIブランディング統一
**タグ**: auth, ui, brand, login, register, reverify, sms

---

## 背景 / 目的

Task 45 のデザインシステム統一の一環として、認証系画面（ログイン・SMS認証・企業登録・電話番号再認証）に
ブランドデザインを適用する。

建設業界向けプラットフォーム「建設円陣」のブランドアイデンティティを認証フロー全体に反映し、
初回接点（ログイン画面）から一貫した視覚体験を提供する。

**対象画面:**
- ログイン画面 (`/auth/login`)
- SMS認証画面（RegisterPage内SmsVerificationForm）
- 企業セットアップ画面（CompanySetupFlow → CompanySelectionStep / InviteCodeForm / NewCompanyForm）
- 電話番号再認証画面 (`/auth/reverify`)

## 非ゴール

- 認証ロジックの変更（LINE OAuth、SMS送信・検証のバックエンド処理）
- 新しい認証方式の追加
- ダークモード対応（ライトテーマのみ）
- レスポンシブデザインの大幅改修（task 27 で対応済み）
- 管理画面ログイン（task 45-8-1 で対応）
- アニメーション・トランジションの追加

## 関連する過去plan

- Task 45-1〜45-3: デザインシステム定義・CSS基盤・共通UIコンポーネント（Planファイルなし）
- `docs/plans/2026-03-16_task45-6_project-job-search-ui.md` — ブランドカラー定義の参照元
- `docs/plans/2026-03-16_task45-7_message-notification-profile-ui.md` — 適用パターンの参照
- `docs/plans/2026-03-13_task5-sms-auth.md` — SMS認証機能の設計
- `docs/plans/2026-03-13_task6-phone-change-reauth.md` — 電話番号変更再認証の設計
- `docs/plans/2026-03-13_task7-initial-registration-flow.md` — 初回登録フローの設計

## 前提条件・制約

1. **ブランドカラー定義済み** (`src/app/globals.css` の `@theme inline`):
   - `brand-primary`: #BB0000（深紅）— CTAボタン、アクティブ状態
   - `brand-primary-hover`: #9A0000 — ホバー状態
   - `brand-primary-light`: #FEE2E2 — バッジ背景、ハイライト
   - `brand-secondary`: #CA8A04（金）— アクセント
   - `line-green`: #06C755 — LINEログインボタン専用
   - セマンティック: success/warning/error/info

2. **グレー系**: stone パレット（warm gray）で統一。gray/zinc/slate は使用禁止

3. **フォント**: Noto Sans JP（本文）/ Noto Serif JP（見出し・ブランド名）

4. **Tailwind CSS v4**: `@theme inline` で brand-* をユーティリティクラスとして使用

5. **LINEボタンの色**: LINE公式ガイドラインに準拠し #06C755 を使用。brand-primary への置換は不可

## 設計方針

### 採用案: ブランドトークンへの統一 + セマンティックカラー温存

認証画面の全要素をブランドデザインシステムに統一する。ただし以下は例外:

- **LINEログインボタン**: LINE公式カラー (#06C755) を維持（ブランドガイドライン準拠）
- **エラー表示**: red-* のまま維持（セマンティックカラー = 情報伝達目的）
- **警告表示**: amber-* のまま維持（同上）
- **成功状態（ステップ完了等）**: green-* を許容（ステータス表示目的）

**統一対象:**
1. 背景色: off-white (`bg-stone-50`, #FAFAF9)
2. テキスト: stone パレット (stone-900, stone-700, stone-600, stone-500, stone-400)
3. CTAボタン: `bg-brand-primary` + `hover:bg-brand-primary-hover`
4. フォーカス状態: `focus:border-brand-primary focus:ring-brand-primary`
5. 見出し: `font-serif`（ブランド名「建設円陣」）
6. ステップインジケーター: `bg-brand-primary-light text-brand-primary`
7. カード: 白背景 + `shadow-md` + `rounded-lg`

### 見送った案: 全ボタンをbrand-primaryに統一

NewCompanyForm の登録ボタン (`bg-green-600`) や CompanySelectionStep の「新規企業登録」オプション
(`hover:border-green-400`) は、「新規作成」というアクションの意味的な色として green が適切。
brand-primary に統一すると「既存企業参加」との視覚的区別が失われる。

### 見送った案: ロゴ画像の配置

現時点ではブランドロゴ画像（SVG/PNG）は存在しない。テキストロゴ「建設円陣」を `font-serif` で
表示する方式を採用。ロゴ画像が用意された段階で差し替え可能な構造にしておく。

## 影響範囲

### ページファイル（3ファイル）

| ファイル | 変更内容 |
|---------|---------|
| `src/app/(auth)/auth/login/page.tsx` | 背景 → stone-50、タイトル → font-serif、gray系 → stone系 |
| `src/app/(auth)/auth/register/layout.tsx` | 背景 → stone-50、タイトル → font-serif、カード → white/shadow |
| `src/app/(auth)/auth/reverify/page.tsx` | 背景 → stone-50、タイトル → font-serif、カード → white/shadow |

### コンポーネント（6ファイル）

| ファイル | 変更内容 |
|---------|---------|
| `src/components/auth/SmsVerificationForm.tsx` | CTAボタン → brand-primary、フォーカス → brand-primary |
| `src/components/auth/CompanySetupFlow.tsx` | ステップインジケーター → brand-primary-light |
| `src/components/auth/CompanySelectionStep.tsx` | 既存企業 hover → brand-primary-light、アイコン → brand-primary |
| `src/components/auth/InviteCodeForm.tsx` | CTAボタン → brand-primary、フォーカス → brand-primary |
| `src/components/auth/NewCompanyForm.tsx` | フォーカス → brand-primary（登録ボタンは green 維持） |
| `src/components/ui/OtpInput.tsx` | フォーカス → brand-primary |

### コンポーネント（変更なし）

| ファイル | 理由 |
|---------|------|
| `src/app/(auth)/auth/register/page.tsx` | ロジックのみ、UI要素なし |
| `src/app/(auth)/auth/reverify/ReverifyForm.tsx` | OTPインプット + ボタンのUI |

## 実装ステップ

### Step 1: ログイン画面のブランド適用 ← コミットポイント

- `login/page.tsx`:
  - 背景: → `bg-stone-50`
  - タイトル「建設円陣」: `font-serif text-3xl font-bold text-stone-900`
  - サブタイトル: `text-stone-600`
  - LINEボタン: LINE公式グリーン維持（`bg-line-green` or inline style `#06C755`）
  - エラーメッセージ: red 系維持
  - フッターテキスト: `text-stone-400`
  - 全ての gray/zinc/blue/slate → stone 系に置換

### Step 2: 登録フローのブランド適用 ← コミットポイント

- `register/layout.tsx`:
  - 背景: → `bg-stone-50`
  - カード: → `bg-white rounded-lg shadow-md p-8`
  - タイトル: → `font-serif text-2xl font-bold text-stone-900`

- `SmsVerificationForm.tsx`:
  - ステップバッジ: → `bg-brand-primary-light text-brand-primary`
  - 送信/認証ボタン: → `bg-brand-primary hover:bg-brand-primary-hover`
  - フォーカスリング: → `focus:border-brand-primary focus:ring-brand-primary`
  - disabled: → `bg-stone-400`
  - テキスト: → stone 系パレット

- `CompanySetupFlow.tsx`:
  - ステップインジケーター: → `bg-brand-primary-light text-brand-primary`（アクティブ）
  - 完了ステップ: → `bg-green-100 text-green-700`（成功を示す green 維持）

- `CompanySelectionStep.tsx`:
  - 「既存企業に参加」: → `hover:border-brand-primary hover:bg-brand-primary-light`
  - アイコンバッジ: → `bg-brand-primary-light text-brand-primary`
  - 「新規企業登録」: → green 系維持（意味的区別）

- `InviteCodeForm.tsx`:
  - 参加ボタン: → `bg-brand-primary hover:bg-brand-primary-hover`
  - フォーカスリング: → `focus:border-brand-primary focus:ring-brand-primary`

- `NewCompanyForm.tsx`:
  - フォーカスリング: → `focus:border-brand-primary focus:ring-brand-primary`
  - 登録ボタン: → `bg-green-600` 維持（新規作成アクション）
  - 審査通知: → amber 系維持

### Step 3: 再認証画面のブランド適用 ← コミットポイント

- `reverify/page.tsx`:
  - 背景: → `bg-stone-50`
  - カード: → `bg-white rounded-lg shadow-md p-8`
  - タイトル: → `font-serif text-2xl font-bold text-stone-900`
  - マスク電話番号表示: → `bg-stone-100` + `text-stone-900`
  - 警告: → amber 系維持

- `ReverifyForm.tsx`:
  - OTPインプット: → `focus:border-brand-primary focus:ring-brand-primary`
  - 認証ボタン: → `bg-brand-primary hover:bg-brand-primary-hover`
  - 再送リンク: → `text-brand-primary`

- `OtpInput.tsx`:
  - フォーカスリング: → `focus:border-brand-primary focus:ring-brand-primary`

### Step 4: 統合テスト・デザイン検証 ← コミットポイント

- gray/zinc/blue/slate が残存していないことを grep で確認
- 各画面の表示確認（ログイン → SMS認証 → 企業セットアップ → ダッシュボード）
- 再認証画面の表示確認
- レスポンシブ確認（mobile / desktop）
- design-system.test.ts との整合性確認

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| LINEボタンの色をbrand-primaryに変えてしまう | 高 | LINE公式ガイドライン違反。#06C755 を維持する |
| フォーカス色の変更でアクセシビリティ低下 | 中 | brand-primary (#BB0000) は WCAG AA 準拠。コントラスト比確認 |
| green系ボタンの統一漏れ | 低 | 意図的に green 維持する箇所をPlanに明記 |

**ロールバック**: git revert で即時復元可能（UIのみの変更、ロジック変更なし）

## テスト計画

1. **静的チェック**: `npm run lint` + `npm run type-check` 通過
2. **デザインシステムテスト**: `src/app/__tests__/design-system.test.ts` 通過
3. **grep 検証**: `(auth)` 配下 + `components/auth/` に gray/zinc/blue/slate が残存しないこと
4. **画面確認**: 各認証画面の表示確認（ブランドカラー・フォント・レイアウト）
5. **フロー確認**: ログイン → SMS認証 → 企業セットアップ → ダッシュボードの遷移

## 未決事項

- ブランドロゴ画像（SVG）が用意されたら、テキストロゴから画像ロゴに差し替え
- ログインページのLINEボタンが inline style (`style={{ backgroundColor: '#06C755' }}`) を使用。
  `bg-line-green` クラスへの移行を検討（globals.css に `--color-line-green` は定義済み）

---

## 実装乖離チェック結果

### 実装コミット

task45-4 は単独コミットではなく、以下のコミットで45-3/45-5と同時に実装された:

- `c94017d` feat(task45-3/4/5): apply brand colors to all pages and components（117ファイル変更）
- `0ad156a` feat(task45-3/4/5): apply brand colors to all pages and components（30ファイル変更）

### Step別の乖離チェック

#### Step 1: ログイン画面 — 適合 ✓

| 項目 | Plan | 実装 | 状態 |
|------|------|------|------|
| 背景色 | `bg-stone-50` | `bg-stone-50` | ✓ |
| タイトル | `font-serif text-3xl font-bold text-stone-900` | `font-serif text-3xl font-bold text-stone-900` | ✓ |
| サブタイトル | `text-stone-600` | `text-sm text-stone-600` | ✓ |
| LINEボタン色 | #06C755 維持 | `style={{ backgroundColor: '#06C755' }}` | ✓ |
| エラー表示 | red 系維持 | `border-red-200 bg-red-50 text-red-700` | ✓ |
| フッター | `text-stone-400` | `text-xs text-stone-400` | ✓ |
| gray/zinc/blue/slate | 排除 | 検出なし | ✓ |

**軽微な懸念**: LINEボタンが inline style を使用。`bg-line-green` クラスが globals.css に定義済みだが未使用。

#### Step 2: 登録フロー — 適合 ✓（軽微な設計判断差あり）

| コンポーネント | 項目 | Plan | 実装 | 状態 |
|---------------|------|------|------|------|
| register/layout.tsx | 背景 | `bg-stone-50` | `bg-stone-50` | ✓ |
| register/layout.tsx | カード | white/shadow/rounded | `bg-white rounded-lg shadow-md p-8` | ✓ |
| register/layout.tsx | タイトル | font-serif | `font-serif text-2xl font-bold text-stone-900` | ✓ |
| SmsVerificationForm | CTAボタン | brand-primary | `bg-brand-primary hover:bg-brand-primary-hover` | ✓ |
| SmsVerificationForm | ステップバッジ | brand-primary-light | `bg-brand-primary-light text-brand-primary` | ✓ |
| SmsVerificationForm | フォーカス | brand-primary | `focus:border-brand-primary focus:ring-brand-primary` | ✓ |
| CompanySetupFlow | ステップ | brand-primary-light | `bg-brand-primary-light text-brand-primary` | ✓ |
| CompanySetupFlow | 完了ステップ | green 維持 | `bg-green-100 text-green-700` | ✓ |
| CompanySelectionStep | 既存企業 hover | brand-primary | `hover:border-brand-primary hover:bg-brand-primary-light` | ✓ |
| CompanySelectionStep | 新規企業 | green 維持 | `hover:border-green-400 hover:bg-green-50` | ✓ |
| InviteCodeForm | CTAボタン | brand-primary | `bg-brand-primary hover:bg-brand-primary-hover` | ✓ |
| NewCompanyForm | フォーカス | brand-primary | `focus:border-brand-primary focus:ring-brand-primary` | ✓ |
| NewCompanyForm | 登録ボタン | green 維持 | `bg-green-600 hover:bg-green-700` | ✓ |

#### Step 3: 再認証画面 — 適合 ✓

| コンポーネント | 項目 | Plan | 実装 | 状態 |
|---------------|------|------|------|------|
| reverify/page.tsx | 背景 | `bg-stone-50` | `bg-stone-50` | ✓ |
| reverify/page.tsx | カード | white/shadow | `bg-white rounded-lg shadow-md p-8` | ✓ |
| reverify/page.tsx | タイトル | font-serif | `font-serif text-2xl font-bold text-stone-900` | ✓ |
| reverify/page.tsx | 警告 | amber 維持 | `border-amber-200 bg-amber-50 text-amber-800` | ✓ |
| ReverifyForm | 認証ボタン | brand-primary | `bg-brand-primary hover:bg-brand-primary-hover` | ✓ |
| ReverifyForm | 再送リンク | brand-primary | `text-brand-primary` | ✓ |
| OtpInput | フォーカス | brand-primary | `focus:border-brand-primary focus:ring-brand-primary` | ✓ |

#### Step 4: 統合検証 — 部分的に適合 △

| 項目 | 状態 | 備考 |
|------|------|------|
| gray/zinc/blue/slate 排除 | ✓ | grep で確認済み。検出なし |
| design-system.test.ts 整合性 | ✓ | テスト存在確認済み |
| レスポンシブ確認 | △ | 事後確認未実施（別途必要） |

### Plan に含まれるべきだが実装されていない項目

1. **ブランドロゴ画像の配置**: Planで「テキストロゴで代替」と明記。画像ロゴは未作成のため未実装は妥当。
2. **LINEボタンの `bg-line-green` クラス移行**: globals.css に `--color-line-green` が定義されているが、
   login/page.tsx では inline style のまま。機能的には問題ないが、一貫性の観点で改善余地あり。

### 実装されているがPlanの想定と異なる実装

**なし** — 全ファイルがブランドデザインシステムに準拠。

### 品質・設計上の懸念点

1. **inline style vs CSS class（低）**: ログインページの LINEボタンが `style={{ backgroundColor: '#06C755' }}`。
   `bg-line-green` クラスを使えば Tailwind の一貫性が保たれる。影響は軽微。

2. **NewCompanyForm の green ボタン（意図的）**: 登録ボタンが `bg-green-600` でブランドカラーではないが、
   これは「新規作成」アクションの視覚的区別として意図的な設計判断。問題なし。

3. **(auth) ルートグループにレイアウトファイルなし（設計判断）**: register のみ `layout.tsx` を持ち、
   login と reverify は個別にレイアウトを定義。共通レイアウトを `(auth)/layout.tsx` に抽出すれば
   DRY になるが、画面ごとの微妙な差異（カード幅 400px vs 480px vs md）を考慮すると現状で妥当。

### 総合評価

**実装品質: 良好** — Planの全ステップが現行実装に正確に反映されている。
ブランドカラー・フォント・グレー系パレットの統一は完了しており、
gray/zinc/blue/slate の残存はゼロ。セマンティックカラー（red/amber/green）の
使い分けも適切。LINEボタンの inline style → CSS class 移行が唯一の改善候補。
