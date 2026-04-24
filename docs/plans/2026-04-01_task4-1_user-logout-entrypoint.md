# 4-1. 一般ユーザーログアウト導線追加

## 背景 / 目的

Task 4 の認証基盤では [api/auth/logout/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/auth/logout/route.ts) が実装済みで、JWT cookie を削除するサーバー側の logout 処理自体は存在する。

ただし、一般ユーザーがその API を叩くための UI 導線が現状ない。

- 認証済みユーザー向けヘッダー [AuthenticatedUserHeader.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.tsx) に logout がない
- SMS認証中 / 企業設定中の登録フローでも logout 導線がない
- 管理者側だけは [AdminSidebar.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/admin/AdminSidebar.tsx) で logout UI がある

この状態は「logout API はあるが一般ユーザーは使えない」片手落ちであり、Task 4 の deliverable である logout 処理が実利用導線として閉じていない。  
本タスクでは、一般ユーザーが画面上から明示的に logout できる状態を作る。

## 非ゴール

- logout API の仕様変更
- JWT / session 設計の見直し
- 退会機能やアカウント削除機能の追加
- LINE 連携解除 UI の再設計
- admin logout 導線の変更
- グローバルな dropdown menu 導入など大きい IA 変更

## 関連 Plan

- [2026-03-12_line-login.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-12_line-login.md)
- [2026-03-25_task56-line-account-unlink.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-25_task56-line-account-unlink.md)
- [2026-03-27_task65_uiux-p2-consistency-cleanup.md](/Users/uenoyama/claude_projects/enjine_app/docs/plans/2026-03-27_task65_uiux-p2-consistency-cleanup.md)

## 現状整理

### 1. サーバー側 logout は存在する

[api/auth/logout/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/auth/logout/route.ts) は `POST` で `enjine_session` cookie を削除する。  
そのため backend 追加は必須ではない。

### 2. 認証済みユーザーには app header が出るが logout がない

ルートレイアウト [layout.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/layout.tsx) は `user && user.phone_verified` のときに [AuthenticatedUserHeader.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.tsx) を表示する。  
しかしこのヘッダーは nav links と notification bell だけで、session 終了操作を持たない。

### 3. 登録途中ユーザーはさらに logout しづらい

`phone_verified=false` のユーザーは authenticated header が出ないため、登録フロー画面から logout する手段がない。

該当画面:

- [register/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/register/page.tsx)
- [SmsVerificationForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/auth/SmsVerificationForm.tsx)
- [CompanySetupFlow.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/auth/CompanySetupFlow.tsx)
- [reverify/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/reverify/page.tsx)

### 4. admin 実装は流用可能な先例がある

[AdminSidebar.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/admin/AdminSidebar.tsx) は `fetch('/api/admin/auth/logout', { method: 'POST' })` → `router.push('/admin/login')` → `router.refresh()` の最小構成で動いている。  
一般ユーザー側も同じ責務分割に寄せるのが自然。

## 仕様方針

### 1. 既存 `/api/auth/logout` をそのまま使う

logout API は既に責務が明確であり、今回の不足は UI 導線だけである。  
新しい route や GET logout は増やさず、既存 `POST /api/auth/logout` を client から呼ぶ。

### 2. logout ロジックは shared client component に集約する

複数画面で同じ `fetch + redirect + error handling` を重複実装しない。  
`useRouter()` と `fetch('/api/auth/logout')` を閉じ込めた shared hook を追加し、表示は各画面側の button が担当する。

想定 variant:

- app header 用の横並び button
- mobile menu 用の full-width row button
- auth/register / reverify 用の text-button or ghost button

shared 化の粒度は「logout 実行ロジック」と「見た目」を分ける。実装契約は次で固定する。

- 新規 hook: `useUserLogout()`
- 返り値: `{ logout, isSubmitting, error, clearError }`
- `logout(): Promise<boolean>` とし、成功時 `true`、失敗時 `false` を返す
- `logout()` は開始時に前回 `error` を内部で消去し、`POST /api/auth/logout` → 成功時 `/auth/login` へ `router.push()` → `router.refresh()`
- `clearError()` は「drawer を開いた時」と「logout button を再度押す前」に呼べるようにし、前回失敗メッセージの持ち越しを防ぐ
- 各画面はその結果を受けて button / error placement だけを描画する

これにより header と auth flow で文言・見た目を変えても、redirect 先や error handling がズレない。

### 3. 一般ユーザーの導線は 2 系統に分けて埋める

#### A. phone_verified 済みユーザー

[AuthenticatedUserHeader.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.tsx) に logout を追加する。

- desktop: notification bell 付近に logout button
- mobile: drawer 最下部に logout row
- 成功時: `/auth/login` へ push し `router.refresh()`
- 失敗時: header/drawer 内でエラーメッセージ表示
- mobile の失敗時は drawer を閉じず、その場にエラー表示する
- mobile の成功時のみ close して `/auth/login` へ遷移する
- mobile で `isSubmitting=true` の間は logout button を disabled にし、閉じる操作と他リンク遷移は許可したままにする

#### B. registration 中ユーザー

`/auth/register` と `/auth/reverify` にも logout 導線を追加する。

- SMS認証画面
- 企業設定フロー
- 再認証画面

登録未完了時は app header が無く、ここを埋めないと「途中で抜ける」操作が存在しないため、明示的にスコープへ入れる。

ただし `register` の企業設定フェーズは `phone_verified=true` 前提で、現状の root layout 条件では app header が出うる。  
そのため placement は、header の非表示条件も含めて次で固定する。

- `shouldHideAuthenticatedUserHeader()` を拡張し、`/auth/register` と `/auth/reverify` では header を描画しない
- これにより registration route では page/layout 側 logout を単独導線にできる

placement はその上で次に固定する。

- `/auth/register`: [register/layout.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/register/layout.tsx) に 1 箇所だけ置き、`SmsVerificationForm` と `CompanySetupFlow` の両方へ共通適用する
- `/auth/reverify`: [reverify/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/reverify/page.tsx) の card header 直下に置く

これにより `SmsVerificationForm` / `CompanySetupFlow` の phase ごとの重複配置を避け、register flow 全体で一貫した位置にできる。

### 4. LINE unlink と logout を混同させない

[profile/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/profile/page.tsx) の LINE認可解除は「認証手段の解除」であり、「現在の session を終了する」logout とは別責務である。  
今回追加する文言は `ログアウト` に統一し、unlink セクションとは並べない。

### 5. admin 実装とは API も UI も分離する

admin 側は `/api/admin/auth/logout` と dark sidebar を持つ。  
一般ユーザー側は `/api/auth/logout` 専用実装に留め、コンポーネント共有はしない。

## 実装対象

- [AuthenticatedUserHeader.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.tsx)
- [AuthenticatedUserHeader.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.test.tsx)
- [api/auth/logout/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/auth/logout/route.ts)
- 新規 shared logout hook
  - 置き場: `src/components/auth/useUserLogout.ts`
- [register/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/register/page.tsx)
- [register/layout.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/register/layout.tsx)
- [SmsVerificationForm.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/auth/SmsVerificationForm.tsx)
- [CompanySetupFlow.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/auth/CompanySetupFlow.tsx)
- [reverify/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/reverify/page.tsx)
- 想定テスト:
  - 新規 [route.test.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/auth/logout/route.test.ts)
  - [AuthenticatedUserHeader.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/components/navigation/AuthenticatedUserHeader.test.tsx)
  - 新規 [layout.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/register/layout.test.tsx)
  - [register/page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/register/page.test.tsx)
  - 新規 `useUserLogout.test.tsx`
  - 新規 [page.test.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/reverify/page.test.tsx)

## 実装ステップ

1. [api/auth/logout/route.ts](/Users/uenoyama/claude_projects/enjine_app/src/app/api/auth/logout/route.ts) の route test を追加し、cookie 削除仕様を先に固定する
2. `src/components/auth/useUserLogout.ts` を追加し、`logout / isSubmitting / error / clearError` の契約を実装する
3. `AuthenticatedUserHeader` 内の `shouldHideAuthenticatedUserHeader()` を拡張し、`/auth/register` `/auth/reverify` では header を出さないようにする
4. `AuthenticatedUserHeader` の desktop に logout button を追加する
5. `AuthenticatedUserHeader` の mobile drawer に logout row と error 表示を追加し、失敗時は drawer 維持・成功時のみ close する
6. [register/layout.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/register/layout.tsx) に logout button を追加し、SMS認証画面と企業設定画面で共通表示する
7. [reverify/page.tsx](/Users/uenoyama/claude_projects/enjine_app/src/app/(auth)/auth/reverify/page.tsx) にも同じ logout button を追加する
8. `AuthenticatedUserHeader.test.tsx` に header 非表示条件、desktop/mobile logout 成功・失敗ケースを追加する
9. `register/layout.test.tsx` と `reverify/page.test.tsx` で配置を固定し、`register/page.test.tsx` は既存 redirect/render 条件の回帰だけ担保する
10. `useUserLogout.test.tsx` で成功・失敗・多重送信防止を担保する

## テスト計画

### Logout API

- `POST /api/auth/logout` が `JWT_COOKIE_NAME` に `maxAge: 0` を設定する
- 成功レスポンスが 200 / `{ success: true }` である

### Header

- desktop で logout button が表示される
- mobile drawer で logout row が表示される
- click 時に `POST /api/auth/logout` が呼ばれる
- 成功時に `/auth/login` へ遷移し `router.refresh()` が呼ばれる
- 失敗時にエラーメッセージが表示される
- `/auth/register` `/auth/reverify` では `AuthenticatedUserHeader` が出ない
- mobile で失敗後に drawer を開き直すと前回 error が残らない

### Registration flow

- `/auth/register` で logout 導線が見える
- `/auth/reverify` で logout 導線が見える
- 共通 component のため header と同じ挙動で logout できる
- `/auth/register` では phase 切替後も同じ位置に logout 導線が残る
- `CompanySetupFlow` で app header と card 内 logout が二重にならない

### 回帰

- admin logout UI/テストには影響しない
- `shouldHideAuthenticatedUserHeader()` の admin 判定は維持される
- LINE unlink UI 文言と衝突しない
- `register/page.test.tsx` の既存 redirect / render 条件を壊さない
- stale JWT でも `/auth/register` `/auth/reverify` では header を抑止できる

## 受け入れ条件

- 一般ユーザーが UI 上から logout できる
- `phone_verified=true` ユーザーは app header から logout できる
- `phone_verified=false` の登録途中ユーザーも `/auth/register` `/auth/reverify` から logout できる
- logout 成功後は `enjine_session` cookie が削除され、保護ルートへ戻らない
- logout 失敗時に silent failure せず、画面上にエラーが出る
- `/auth/register` `/auth/reverify` では logout 導線が二重表示されない
- mobile logout は成功時のみ drawer close、失敗時は開いたまま error 表示になる
- admin logout 実装とは混線しない

## リスク / ロールバック

- auth flow 画面に button を足す位置を誤ると、主導線より logout が強く見える
  - auth flow 側は secondary/ghost 見た目に抑える
- header に button を足すことで右側の密度が上がる
  - desktop は notification bell と並べても崩れない最小ラベルにする
- registration route で root header と card 内導線が二重になるリスク
  - `shouldHideAuthenticatedUserHeader()` を route 単位で拡張して回避する
- component を各画面で重複実装すると将来の redirect 先変更でズレる
  - shared logic に寄せる
- logout 連打で多重 POST が走るリスク
  - hook 側で `isSubmitting` 中の再実行を無視し、button も disabled にする

ロールバックは、shared logout component の利用箇所を戻せばよい。API・DB 変更は伴わない。
