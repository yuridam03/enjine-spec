# 2026-03-26 Legacy Users Auth Normalization

## 結論

- `43-7` の archive import では、legacy `users` root docs は意図的に除外されていた。
- raw Firestore export から `users` root docs を別抽出して確認すると、sample `300` 件では profile row は見つからなかった。
- 見えた root docs はほぼすべて `createdAt / isMine / isSystem / lineMessages / updatedAt / userId` を持つ messaging/system row で、current `users` / `user_auth_providers` に安全に正規化できる profile source ではない。

## 根拠

- source inventory: `users_root = 798`
- archive import rule:
  - `scripts/legacy/export_archive_entities.py`
  - `root_kind == "users" and len(path_segments) == 1` は除外
- root sample (`limit 300`) の概要:
  - signature `createdAt|isMine|isSystem|lineMessages|updatedAt|userId`: `293`
  - signature `createdAt|isMine|lineMessages|updatedAt|userId`: `7`
  - profile-ish keys (`displayName`, `email`, `phoneNumber`, `avatarUrl`, `name`) を持つ row: `0`

## 方針

- `59` では、legacy `users` root を current auth に無理に import しない。
- classifier / importer を追加し、profile candidate が現れた場合のみ `upsert_auth_provider_user` を通す。
- 今回の source では candidate `0` 件なので、apply 時も no-op とする。

## 実務上の意味

- current auth は引き続き `user_auth_providers` を正とする。
- legacy `users` root は profile migration source ではなく、旧 LINE 配信/stream 文脈の system row と扱う。
- 実ユーザープロファイル移行が必要なら、別ソースの特定が前提になる。

