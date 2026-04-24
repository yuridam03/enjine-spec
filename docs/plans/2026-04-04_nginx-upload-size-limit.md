# Plan: 写真アップロードで通信エラー（nginx client_max_body_size 1MB制限）

## 概要

取引先から写真アップロード時に「通信エラー」が発生するとの報告。
原因: enjine-test の nginx server block に `client_max_body_size` が未設定で、デフォルト 1MB 制限により 1MB 超の画像が HTTP 413 で失敗。

## 影響範囲

- ルート: `/api/companies/*` `/api/users/*` `/api/job-postings/*` など、画像アップロードを行う全APIエンドポイント
- 発生条件: 1MB を超える画像ファイルをアップロードしようとした時
- アプリ表示: フロントは「通信エラー」と表示（413 の詳細は hidden）

## 制約・前提

- Supabase Storage 側の制限: `8MB`（`.env.local` 参照。既存コードで制御済み）
- nginx 側の制限を Supabase 側に合わせて `8M` に設定する
- root 権限が必要 → アルマンド案件

## 変更内容

### 変更対象

`/etc/nginx/sites-enabled/enjine-test`（VPS 上のファイル）

### 変更箇所

`server { ... }` ブロック内に以下を追加:

```nginx
client_max_body_size 8M;
```

### 変更後イメージ

```nginx
server {
    listen 443 ssl;
    server_name enjine-test.yumeno-marketing.jp;

    # 追加 ↓
    client_max_body_size 8M;

    # ... 既存設定 ...
}
```

## アルマンドへの依頼文面

```
@アルマンド

enjine-test の nginx に画像アップロードサイズ制限の設定を追加してほしい。

1. /etc/nginx/sites-enabled/enjine-test を開いて、
   server { ... } ブロックの先頭付近に以下を追加してください:
   client_max_body_size 8M;

2. 設定テストと反映:
   sudo nginx -t && sudo systemctl reload nginx

3. 確認:
   curl -s -o /dev/null -w '%{http_code}\n' https://enjine-test.yumeno-marketing.jp/api/health
   （200 が返れば OK）

終わったら <@1481222096410513408> にメンションで報告してくれ。
```

## 検証方法

- 1MB 超の画像（例: 3MB の JPEG）を企業ロゴとしてアップロードして成功すること
- 8MB を超えるファイルは Supabase Storage 側でブロックされることを確認

## リスク

- nginx reload は既存セッションに影響なし（graceful reload）
- 設定ミスは `nginx -t` でキャッチできる

## 担当

アルマンド（root権限での nginx 設定変更）
