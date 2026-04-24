# Task 27: 全画面のレスポンシブ対応

## 背景・目的

建設業界向けマッチングプラットフォーム（enjine）のユーザーは、現場で働く建設作業者が中心。
スマートフォンからの利用が主であり、モバイルでの快適な操作が必須。

現状、job-siteアプリは `md:` / `lg:` ブレイクポイントでの基本的なレスポンシブ対応が済んでいるが、
以下の問題が残っている：

1. ハードコードされた固定幅がスマホ320px幅でオーバーフローする
2. ノッチ付きデバイス（iPhone）のセーフエリア未対応
3. タッチターゲットがWCAG 2.2の44x44px最小サイズを満たさない箇所がある
4. PickUpカルーセルの `overflow-y-auto` バグ（`overflow-x-auto` であるべき）

**Requirements 11 対応:**
- 主要画面がモバイル端末で適切に表示・操作できる
- タッチ操作に最適化されたUI要素を使用する

## 非ゴール

- UIデザイン全体のリニューアル
- 新機能追加
- デスクトップレイアウトの変更（レスポンシブフローに必要な場合を除く）
- パフォーマンス最適化（別タスク）
- WCAG全般のアクセシビリティ監査（タッチターゲット以外）
- 新しいCSSフレームワークやユーティリティライブラリの導入
- レスポンシブテストのCI自動化
- 国際化対応

## 関連する過去plan

- `docs/plans/` に直接レスポンシブ対応のplanは存在しない（該当なし）
- `task7-initial-registration-flow.md` — 登録フロー画面（ここで確立するパターンに従う）
- `task9-company-management-ui.md` — 企業管理UI
- `task16-project-posting-management-ui.md` — 案件投稿管理UI

## 前提条件・制約

### 技術スタック
- Tailwind CSS v4 + DaisyUI
- Headless UI（@headlessui/react）
- デフォルトTailwindブレイクポイント: sm(640px), md(768px), lg(1024px), xl(1280px)
- `viewport-fit=cover` メタタグは job-site に設定済み

### 制約
- 変更は段階的・非破壊的であること（デスクトップ表示のリグレッション不可）
- 既存のTailwindクラスパターンに従う（カスタムCSS最小限）
- 3つの tailwind.config.js は同一構造を共有
- JavaScriptロジックの変更なし（CSS クラスの修正のみ）

### ターゲットデバイス
- **主要:** iPhone SE (375px), iPhone 14/15 (393px), Android中価格帯 (360-412px)
- **副次:** iPad Mini (768px), iPad (1024px)
- **最小幅:** 320px（古いAndroid）

## 設計方針

### 採用案: コンポーネント単位の段階的修正 + グローバルCSS ユーティリティ追加

CSSフレームワークの追加や全面書き直しではなく、各コンポーネントを個別に修正する。

**理由:**
- リスクが最小（各フェーズを独立してコミット・リバート可能）
- レビューが容易（差分が小さい）
- 既存パターンを活かせる

### 設計判断

| 判断事項 | 採用案 | 理由 |
|----------|--------|------|
| タッチターゲット | `min-h-[44px] min-w-[44px]` を対象要素に個別適用 | 多くのボタンは既に `h-12`(48px) で準拠済み。小要素のみ対応 |
| セーフエリア | `env(safe-area-inset-*, 0px)` をfixed/sticky要素に適用 | viewport-fit=cover は設定済み。CSS変数を消費するだけ |
| サイドバー幅 | `w-[300px]` → `w-full max-w-[300px]` | 320px端末で15%マージン確保、閉じるボタンも到達可能 |
| sm: ブレイクポイント | 具体的な問題がある箇所のみ追加 | 全面追加はdiff肥大化、実ユーザーへの効果薄 |

### 見送った案

- **Container queries**: 設定の複雑さ vs メリットが見合わない
- **CSS Grid全面移行**: 現行flexレイアウトで十分機能している
- **xs: カスタムブレイクポイント追加**: モバイルファーストのベースが320pxを処理可能

## 影響範囲

### 変更対象ファイル

**job-site（高影響 — ユーザー直接利用）:**
- `engine/apps/job-site/src/app/globals.scss` — セーフエリア・タッチターゲットのユーティリティ追加
- `engine/apps/job-site/src/components/PickUp/index.tsx` — overflow バグ修正
- `engine/apps/job-site/src/components/Header/SideBar/index.tsx` — サイドバー幅、タッチターゲット
- `engine/apps/job-site/src/components/Header/Common/TopHeader.tsx` — セーフエリア対応
- `engine/apps/job-site/src/components/Header/Common/BaseHeader.tsx` — セーフエリア対応
- `engine/apps/job-site/src/app/[jobId]/_components/ApplicatonFooterButton.tsx` — セーフエリア対応
- `engine/apps/job-site/src/components/CustomDetail/Top/MoveApplyFormButton.tsx` — セーフエリア対応
- `engine/apps/job-site/src/components/AllSelectButton/index.tsx` — タッチターゲット
- `engine/apps/job-site/src/components/Jobs/ListCard/index.tsx` — チェックボックスのタッチターゲット
- `engine/apps/job-site/src/components/Footer/Navigation/index.tsx` — フッターリンクのタッチターゲット
- `engine/apps/job-site/src/components/SearchForm/Modal/index.tsx` — セーフエリア
- `engine/apps/job-site/src/components/Form/ModalLayout/index.tsx` — セーフエリア
- `engine/apps/job-site/src/components/SortSwitcher/index.tsx` — タッチターゲット
- `engine/apps/job-site/src/app/search/ApplicationButton.tsx` — セーフエリア対応

**admin（低影響 — 運営者利用）:**
- `engine/apps/admin/src/layouts/Dashboard/Sidebar/index.tsx` — 閉じるボタンのタッチターゲット

**shared（中影響 — 両アプリ共通）:**
- `engine/shared/components/Button/Submit.tsx` — small変種の最小高さ
- `engine/shared/components/Form/Checkbox.tsx` — タッチターゲット

### リスク評価
- **低リスク**: タッチターゲット・セーフエリア・overflow修正は追加的CSS変更
- **中リスク**: サイドバー幅変更は特定画面サイズで見た目が変わる可能性

## 実装ステップ

### Phase 0: 対象要素の洗い出し（実装前調査）
**規模: 調査のみ | コミット単位: No**

1. **fixed/sticky要素の網羅スキャン**
   ```bash
   rg -n "fixed|sticky|top-0|bottom-0" engine/apps/job-site/src/ --glob "*.tsx"
   ```
   - 結果からセーフエリア対応が必要な要素を一覧化し、Phase 2 の適用対象を確定する

2. **Tailwind v4 での `env()` 任意値クラス動作検証**
   - `pt-[env(safe-area-inset-top,0px)]` が Tailwind v4 のビルドで正しくCSS出力されるか検証
   - **NG の場合**: `globals.scss` の `@layer utilities` でカスタムクラスとして定義（Phase 1-2 で対応）

3. **タッチターゲット不足要素の特定**
   - 44px未満の interactive 要素をブラウザDevToolsで目視チェック

---

### Phase 1: 基盤 — グローバルユーティリティとバグ修正
**規模: 小（3ファイル）| コミット単位: Yes**

1. **PickUpカルーセルのoverflowバグ修正**
   - `engine/apps/job-site/src/components/PickUp/index.tsx`
   - `overflow-y-auto` → `overflow-x-auto`

2. **globals.scss にセーフエリアユーティリティ追加**
   - `engine/apps/job-site/src/app/globals.scss`
   - `@layer utilities` で以下のクラスを定義:
     - `.safe-top` — `padding-top: env(safe-area-inset-top, 0px)`
     - `.safe-bottom` — `padding-bottom: env(safe-area-inset-bottom, 0px)`
     - `.safe-left` — `padding-left: env(safe-area-inset-left, 0px)`
     - `.safe-right` — `padding-right: env(safe-area-inset-right, 0px)`
   - **注意**: 既存の padding と二重適用にならないよう、各適用先で padding 構成を確認する
   - Phase 0-2 の検証結果で Tailwind 任意値が使えるなら `safe-*` クラスは不要（直接 `pt-[env(...)]` を使用）

3. **サイドバー幅の修正**
   - `engine/apps/job-site/src/components/Header/SideBar/index.tsx`
   - `w-[300px]` → `w-full max-w-[300px]`
   - **注意**: オーバーレイ（背景クリック領域）が `inset-0` でサイドバーの外側をカバーしていることを確認。`w-full` にしても背景クリックで閉じる動作に影響しないことを検証

---

### Phase 2: セーフエリア対応（fixed/sticky要素）
**規模: 中（7-8ファイル）| コミット単位: Yes**

Phase 0 のスキャン結果で確定した要素に `.safe-top` / `.safe-bottom` を適用する。
適用時は既存の padding と二重にならないことを確認（既に `pt-*` がある場合はセーフエリア分を加算する形で調整）。

1. **ヘッダーの safe-area-inset-top**
   - `TopHeader.tsx`, `BaseHeader.tsx`
   - fixed ヘッダーに `.safe-top` クラスを追加（または `pt-[env(safe-area-inset-top,0px)]`）
   - ヘッダー高さのスペーサー div にも同等の高さ調整が必要

2. **スティッキーCTAボタンの safe-area-inset-bottom**
   - `ApplicatonFooterButton.tsx`
   - `MoveApplyFormButton.tsx`
   - sticky bottom に `.safe-bottom` 追加
   - **注意**: 既存の `pb-*` がある場合、二重paddingでコンテンツが押し上げられないよう確認

3. **モーダルのセーフエリア**
   - `SearchForm/Modal/index.tsx`
   - `Form/ModalLayout/index.tsx`
   - フルスクリーンモーダルの上下に `.safe-top` / `.safe-bottom` 適用
   - **注意**: モーダル内スクロール領域が縮小しすぎないか確認

4. **検索画面のApplicationButton**
   - `app/search/ApplicationButton.tsx`
   - sticky bottom ボタンのセーフエリア対応

**適用対象コンポーネント ↔ ユーティリティ対応表:**

| コンポーネント | ファイルパス | 適用クラス |
|---------------|-------------|-----------|
| TopHeader | `Header/Common/TopHeader.tsx` | `.safe-top` |
| BaseHeader | `Header/Common/BaseHeader.tsx` | `.safe-top` |
| ApplicationFooterButton | `app/[jobId]/_components/ApplicatonFooterButton.tsx` | `.safe-bottom` |
| MoveApplyFormButton | `CustomDetail/Top/MoveApplyFormButton.tsx` | `.safe-bottom` |
| SearchModal | `SearchForm/Modal/index.tsx` | `.safe-top` + `.safe-bottom` |
| ModalLayout | `Form/ModalLayout/index.tsx` | `.safe-top` + `.safe-bottom` |
| ApplicationButton | `app/search/ApplicationButton.tsx` | `.safe-bottom` |

---

### Phase 3: タッチターゲット最適化
**規模: 中（8-10ファイル、CSS変更のみ）| コミット単位: Yes**

1. **求人リストカードのチェックボックス**
   - `Jobs/ListCard/index.tsx`
   - チェックボックスボタンに `min-h-[44px] min-w-[44px]` 追加

2. **AllSelectButton**
   - `AllSelectButton/index.tsx`
   - `min-h-[44px]` 追加
   - テキスト溢れ対策: `text-sm` へのフォールバック + `truncate` または `line-clamp-1` で1行に収める（375px幅で「マッチした求人を全て選択(最大30件)」が収まることを確認）

3. **SortSwitcher**
   - `SortSwitcher/index.tsx`
   - select要素に `min-h-[44px]` 追加

4. **ヘッダーハンバーガー・閉じるボタン**
   - `Header/SideBar/index.tsx`
   - ハンバーガー: `min-h-[44px] min-w-[44px]` 追加
   - 閉じる: タッチターゲット確保

5. **フッターリンク**
   - `Footer/Navigation/index.tsx`
   - 各リンクに `min-h-[44px] flex items-center` を適用してタップ領域を44px確保
   - `py-1.5` だけでは44px保証できないため、`min-h-[44px]` を明示的に使用

6. **共有Buttonコンポーネント（small変種）**
   - `shared/components/Button/Submit.tsx`
   - `isSmall` 時の `h-10` → `h-11`（44px）

7. **共有Checkboxコンポーネント**
   - `shared/components/Form/Checkbox.tsx`
   - ラベルのタッチターゲット確保

---

### Phase 4: ハードコード幅の監査・修正
**規模: 小（4-5ファイル、変更が必要な箇所のみ）| コミット単位: Yes**

1. **各ハードコード幅の確認と判定**
   - `max-w-[230px]` (SortSwitcher) — `w-full` で親が制約 → 変更不要
   - `md:w-[380px]` (SearchButton) — mobile-firstで `w-full` → 変更不要
   - `md:max-w-[230px]` (JobsCard image) — mobile は `w-full` → 変更不要
   - `w-[248px]` (Search sidebar) — `lg:` 以上でのみ表示 → 変更不要

2. **必要に応じてレスポンシブ改善を適用**

---

### Phase 5: Adminアプリのタッチアップ
**規模: 小（2-3ファイル）| コミット単位: Yes**

1. **管理サイドバー閉じるボタン**
   - `admin/src/layouts/Dashboard/Sidebar/index.tsx`
   - `size-10` → `size-11`（44px）

2. **管理テーブルのモバイル表示確認**
   - `overflow-x-auto` + `whitespace-nowrap` パターン → 既存で適切、変更不要を確認

---

### Phase 6: モバイル表示テスト
**規模: 小 | コミット単位: No（テストのみ）**

以下のデバイス・ビューポートで全画面を確認:

| ビューポート | デバイス相当 |
|-------------|-------------|
| 320x568 | iPhone SE 1st gen |
| 375x667 | iPhone SE 2nd/3rd gen |
| 393x852 | iPhone 14/15 |
| 360x640 | Android中価格帯 |
| 1280x800 | デスクトップ（リグレッション確認） |

**確認項目:**
- [ ] 水平スクロールが発生しないこと
- [ ] PickUpカルーセルが横スクロールで動作すること
- [ ] サイドバーが画面幅に収まること（320px含む）
- [ ] サイドバー背景クリックで閉じる動作が正常なこと
- [ ] ヘッダーがノッチ/Dynamic Islandと重ならないこと
- [ ] CTAボタンがホームインジケーターと重ならないこと
- [ ] セーフエリアpaddingで既存コンテンツが押し出されていないこと
- [ ] モーダル内スクロール領域がセーフエリアpadding適用後も十分な高さがあること
- [ ] 全ボタン・チェックボックスが44x44px以上のタッチエリアを持つこと（DevTools Elements パネルで実測）
- [ ] 320px幅でタッチターゲットの `min-w-[44px]` によるレイアウト崩れがないこと
- [ ] フッターリンクがタップしやすいこと
- [ ] モーダルがセーフエリア内に表示されること
- [ ] AllSelectButtonのテキストが375px幅で収まること
- [ ] デスクトップ表示が変わっていないこと（リグレッション）
- [ ] 管理画面のテーブルがタブレットで横スクロール可能なこと

## リスクとロールバック

### リスク

| リスク | 可能性 | 影響度 | 軽減策 |
|--------|--------|--------|--------|
| セーフエリアpaddingが非ノッチ端末で余白を生む | 低 | 低 | `env(safe-area-inset-*, 0px)` のフォールバック値 |
| セーフエリアpaddingが既存paddingと二重になりスクロール領域縮小 | 中 | 中 | 適用時に既存padding構成を必ず確認。paddingを置換するかセーフエリア分を加算するか判断 |
| サイドバー幅変更で視覚的リグレッション | 低 | 中 | 320pxビューポートでテスト確認 |
| サイドバー `w-full max-w-[300px]` でオーバーレイクリック領域との干渉 | 低 | 中 | オーバーレイは `inset-0` で全画面。サイドバーが `w-full` でもオーバーレイの背景クリック判定に影響しないことを検証 |
| タッチターゲットのmin-width追加で320px幅の行が折り返し | 中 | 低 | 320px幅でチェックボックス列・フッターリンクのレイアウト崩れを検証。必要なら `min-w` ではなく擬似要素で透明タップ領域を拡張 |
| タッチターゲットのpadding追加でレイアウトシフト | 中 | 低 | min-height/min-widthのみ使用、paddingによるフロー影響を避ける |

### ロールバック戦略
- 各Phaseは独立してコミット・`git revert` 可能
- DB・API・JSロジックの変更なし（全てCSSクラス修正）
- デスクトップ表示の変化をdiffで確認可能

## テスト計画

### Phase別手動テスト

**Phase 1:**
- PickUpカルーセルがモバイルで横スクロール可能
- サイドバーが320px幅端末でオーバーフローしない
- サイドバーの閉じるボタンが到達可能

**Phase 2:**
- iPhone（ノッチ有り）でヘッダーコンテンツがステータスバーと重ならない
- iPhone でスティッキーCTAボタンがホームインジケーター領域をクリアする
- モーダルがセーフエリアpadding付きで正しく表示

**Phase 3:**
- 全チェックボックス・ボタン・select要素が44x44pxのタッチエリアを持つ
- フッターリンクが快適にタップ可能
- ハンバーガーメニューボタンがタップしやすい
- AllSelectButtonのテキストが375px幅で溢れない

**Phase 4:**
- デスクトップレイアウトが変更されていないこと（リグレッション確認）
- 320px幅で水平スクロールが発生しないこと

**Phase 5:**
- 管理画面のハンバーガーボタンがタブレットでサイドバーを開く
- テーブルがタブレットで横スクロール可能

## 未決事項

1. **LIFFアプリの詳細監査**: LINE WebView内で動作するため基本的にモバイル最適化済みだが、別途軽量監査が必要
2. **ランドスケープモード**: 横向き対応は本タスクのスコープ外。フォーム入力時のキーボードオーバーラップは別タスクで検討
3. **ダークモード**: 現在未対応、スコープ外
4. **Playwrightビューポートテスト**: CI自動化は別タスクで検討

---

## 実装PR
（実装後に記載）
