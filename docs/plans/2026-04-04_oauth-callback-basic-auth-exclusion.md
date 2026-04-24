### Basic認証からLINE/Google/Apple OAuth callbackを除外
- **背景/目的**: test 環境 `enjine-test.yumeno-marketing.jp` の nginx Basic 認証が OAuth callback にも適用されており、`/api/auth/line/callback`、`/api/auth/google/callback`、`/api/auth/apple/callback` で 401 challenge が挟まる。その結果、OAuth の state / session cookie が途切れてアプリ側 callback が 400 を返し、LINE / Google / Apple ログインが完走できない。nginx 側だけで callback 3 パスを Basic 認証対象外にし、通常画面の Basic 認証は維持する。
- **非ゴール**: Next.js アプリコード、Supabase 認証実装、OAuth provider 設定、cookie 属性、Basic 認証の ID / PW 自体は変更しない。本番環境の nginx 変更や test 環境の他パスの公開範囲見直しも対象外とする。
- **関連する過去plan**: `docs/plans/2026-03-17_task43-deploy-test-environment.md` の test 環境 nginx / callback URL 前提、`docs/plans/2026-03-30_task43-10_test-env-process-ownership-unification.md` の root 作業はアルマンド担当という運用、`docs/plans/2026-03-25_task57-2_social-callback-provider-migration.md` の Google / Apple callback パス前提を参照する。
- **前提条件・制約**: 変更対象は test 環境 VPS 上の nginx 設定ファイル `/etc/nginx/sites-enabled/enjine-test`（または実体の `sites-available` 側）だけ。root 権限が必要なのでアルマンド依頼案件とし、アプリの再デプロイやコード変更は行わない。Apple callback は `POST /api/auth/apple/callback` のため、Basic 認証除外は HTTP メソッドに依存しない exact path 単位で入れる。shared snippet や他 vhost へ影響する共通ファイルの分離・編集はこの Plan の対象外とし、callback location には site config 単体で完結する形で既存 upstream location の必要 directive を引き継ぐ。
- **設計方針**: server block 全体または `location /` に掛かっている Basic 認証はそのまま残し、callback 3 パスだけ exact match の `location = ...` を追加して `auth_basic off;` を明示する。除外対象は `/api/auth/line/callback`、`/api/auth/google/callback`、`/api/auth/apple/callback` のみで、login 開始 URL や管理画面などその他パスは従来どおり Basic 認証下に残す。OAuth callback は provider 側から query / form_post 付きで直接叩かれるため、callback path で 401 を返さないことを最優先の受け入れ条件にする。
- **影響範囲**: test 環境 nginx の server block、Basic 認証の適用境界、OAuth callback の到達性、切替後の疎通確認手順に影響する。アプリリポジトリ内では Plan / handoff 文面以外の変更は不要。
- **nginx設定例**:
  ```nginx
  server {
      server_name enjine-test.yumeno-marketing.jp;

      # callback だけは Basic 認証を外す
      location = /api/auth/line/callback {
          auth_basic off;
          proxy_pass http://127.0.0.1:3037;
          proxy_http_version 1.1;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
          proxy_set_header X-Forwarded-Proto $scheme;
      }

      location = /api/auth/google/callback {
          auth_basic off;
          proxy_pass http://127.0.0.1:3037;
          proxy_http_version 1.1;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
          proxy_set_header X-Forwarded-Proto $scheme;
      }

      location = /api/auth/apple/callback {
          auth_basic off;
          proxy_pass http://127.0.0.1:3037;
          proxy_http_version 1.1;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
          proxy_set_header X-Forwarded-Proto $scheme;
      }

      location / {
          auth_basic "Restricted";
          auth_basic_user_file /etc/nginx/.htpasswd;
          proxy_pass http://127.0.0.1:3037;
          proxy_http_version 1.1;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
          proxy_set_header X-Forwarded-Proto $scheme;
      }
  }
  ```
  shared snippet を編集せず、callback 用 exact location を site config 内で追加または修正して閉じる。既存 callback path が共通 snippet に依存している場合は、その snippet を直接変更せず、必要な upstream directive だけを callback location に明示的に複写する。重要なのは「3つの callback path だけ `auth_basic off;` を exact match で先に定義する」こと。
- **役割分担**: アルマンドの完了条件は root 権限が必要な config 編集、backup、`nginx -t`、reload、callback 3 パスの curl 検証、negative control 検証、失敗時 rollback までとする。実機 OAuth smoke は test アカウント保有者（ヒクグモまたは依頼元）が fresh private window で実施し、インフラ作業の完了判定とは分離する。
- **実装ステップ**:
  1. `readlink -f /etc/nginx/sites-enabled/enjine-test` で実体ファイルを特定し、既存 config に callback 向け exact / regex location が無いかを確認したうえで、編集前ファイルを timestamp 付きで backup する。あわせて `sudo nginx -T > /tmp/enjine-test.nginx.before.$(date +%Y%m%d-%H%M%S).conf` を取得し、callback 3 パスと protected path の baseline header を保存する。
  2. `nginx -T` の出力を基準に、callback 3 パスへ効いている auth 系 directive と upstream 系 directive を切り分ける。`auth_basic`、`auth_basic_user_file`、`auth_request`、`allow` / `deny`、`satisfy`、`return 401/403`、`limit_except` など access-control 系 directive が shared include / snippet に混ざっている場合はその include を callback location へ再利用しない。site config 1ファイルで閉じるため、必要な upstream directive だけを callback location に明示的に複写し、変更点を `auth_basic off;` のみに限定する。Basic 以外の access control が callback path に必須で絡んでいて site config 単体では安全に切り分けられない場合は、この Plan では変更せず再設計へ切り替える。
  3. `location = /api/auth/line/callback`、`location = /api/auth/google/callback`、`location = /api/auth/apple/callback` を追加または既存 exact location を修正し、各 location に `auth_basic off;` と Step 2 で確定した upstream 設定を入れる。
  4. `sudo nginx -t` で構文検証する。ここで失敗した場合はそのままにせず、timestamp 付き backup から元ファイルを復元して再度 `sudo nginx -t` する。成功した場合だけ `sudo systemctl reload nginx` を実行し、exit code が 0 で `systemctl is-active nginx` が `active` のままであることを確認する。reload 失敗時も backup 復元 -> `sudo nginx -t` -> 再 reload まで実施する。
  5. callback 3 パスを provider 実トラフィックに近い形で `curl -sS -o /dev/null -D -` で確認し、pre-change baseline と比較して `WWW-Authenticate: Basic` challenge が消えていることを確認する。結果は `401` ではなく、`WWW-Authenticate: Basic` も返らず、`404` / `5xx` でもないことを必須条件とする。リダイレクトは `3xx` を許容し、Apple は `Content-Type: application/x-www-form-urlencoded` と dummy の `code/state` 付き POST で確認する。
  6. negative control は次のコマンドで固定する: `curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/admin/login`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/api/auth/line/login`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/api/auth/google/login`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/api/auth/apple/login`。これらが未認証で引き続き `401` を返すことを確認し、除外範囲が callback 3 パスだけに留まっていることを確認する。callback probe が `404` / `5xx` / `WWW-Authenticate: Basic` を返した場合、または protected-path probe が `401` でなくなった場合は、timestamp 付き backup を復元して `sudo nginx -t && sudo systemctl reload nginx` で即ロールバックする。ここまでをアルマンドの完了条件とし、実機 OAuth smoke はヒクグモまたは依頼元が fresh private window で LINE / Google / Apple を各1回ずつ実施し、成功条件を「callback 後に 400 ではなく `/auth/register` かログイン後画面へ遷移すること」として別途確認する。
- **リスクとロールバック**: callback location に upstream chain の一部を複写し忘れると、Basic 認証は外れても upstream 連携が壊れる。`location` の置き場所や記述ミスで意図せず広い公開範囲になる可能性もあるため、exact match 以外は使わない。ロールバックは「timestamp 付き backup から元ファイルを復元し、`sudo nginx -t && sudo systemctl reload nginx` を実行する」を正とし、既存 callback location を修正した場合もこの手順で戻す。`nginx -t` 失敗時も同様に直ちに backup から復元する。
- **テスト計画**: 編集前に `curl -sS -o /dev/null -D - "https://enjine-test.yumeno-marketing.jp/api/auth/line/callback?code=dummy&state=dummy"`、`curl -sS -o /dev/null -D - "https://enjine-test.yumeno-marketing.jp/api/auth/google/callback?code=dummy&state=dummy"`、`curl -sS -o /dev/null -D - -X POST -H 'Content-Type: application/x-www-form-urlencoded' --data 'code=dummy&state=dummy' https://enjine-test.yumeno-marketing.jp/api/auth/apple/callback`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/admin/login`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/api/auth/line/login`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/api/auth/google/login`、`curl -sS -o /dev/null -D - https://enjine-test.yumeno-marketing.jp/api/auth/apple/login` を採取して baseline を保存する。変更後は同じコマンドを再実行し、callback 3 パスでは `WWW-Authenticate: Basic` が消え、`401` でも `404` / `5xx` でもないこと、negative control では引き続き `401` が維持されることを差分で確認する。最後に LINE / Google / Apple の実機確認は fresh private window で各1回ずつ行い、成功条件を「callback 後に 400 で落ちず、`/auth/register` またはログイン後画面へ遷移すること」とする。
- **アルマンド依頼文面**:
  ```text
  enjine-test の nginx 設定変更をお願いします。

  事象:
  - test 環境の Basic認証が OAuth callback にも掛かっていて、LINE / Google / Apple ログイン時に callback で 401 challenge が入り、cookie / state が切れて 400 になります。

  対応内容:
  - まず `readlink -f /etc/nginx/sites-enabled/enjine-test` で実体ファイルを確認し、編集前ファイルを timestamp 付きで backup してください。
  - あわせて `sudo nginx -T > /tmp/enjine-test.nginx.before.$(date +%Y%m%d-%H%M%S).conf` を取得し、callback 3 パスが現在どの `server` / `location` / `include` chain にマッチしているか確認してください。
  - 編集前に callback 3 パスと `https://enjine-test.yumeno-marketing.jp/`、`/admin/login`、`/api/auth/*/login` の header を採取し、現状の Basic challenge を保存してください。
  - `/etc/nginx/sites-enabled/enjine-test`（実体が `sites-available` ならそちら）で、次の3パスだけ Basic認証対象外にしてください。
    - `/api/auth/line/callback`
    - `/api/auth/google/callback`
    - `/api/auth/apple/callback`
  - 既に callback 用 location があればそれを修正、無ければ exact match の location を3本追加してください。
  - upstream 側の共通 include / snippet を再利用する場合は、その中に `auth_basic` / `auth_basic_user_file` / `auth_request` / `allow` / `deny` / `satisfy` / `return 401/403` / `limit_except` が混ざっていないか確認してください。混ざっている場合はその include を callback へ使わず、現在の該当 location 本体から必要 directive を site config 内の callback location に複写し、差分は `auth_basic off;` だけにしてください。
  - それ以外の画面・API は従来どおり Basic認証ありのままで大丈夫です。

  反映確認:
  - `sudo nginx -t`
  - `sudo systemctl reload nginx`
  - `nginx -t` が失敗したら backup から即復元して再度 `nginx -t` してください
  - reload 後は `systemctl is-active nginx` が `active` のままか確認してください
  - callback 3パスは provider 実トラフィックに近い形で叩き、pre-change baseline と比較して `WWW-Authenticate: Basic` が消え、`401` ではなく `404` / `5xx` でもないこと
  - `https://enjine-test.yumeno-marketing.jp/`、`/admin/login`、`/api/auth/line/login`、`/api/auth/google/login`、`/api/auth/apple/login` は引き続き `401` のままであること
  - callback probe が失敗したり protected path が `401` でなくなったら、backup 復元 -> `nginx -t` -> reload で即ロールバックしてください

  補足:
  - アプリコード変更はありません。nginx 設定だけの対応です。
  - ここまでをアルマンド側の完了条件とし、LINE / Google / Apple の実機ログイン確認は fresh private window で test アカウント保有者が別途行います。
  ```
- **未決事項**: Basic 認証以外の access control が callback path の実効設定に混ざっており、site config 1ファイル内の exact location 複写だけでは安全に切り分けられない場合は、この Plan では対応せず再設計へ切り替える。`auth_basic off;` 自体は `server` スコープの Basic 認証を `location` 単位で上書きできる想定だが、実設定で差異があればその場で最小差分に閉じる。
