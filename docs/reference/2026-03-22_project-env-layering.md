# Project Env Layering

`~/claude_projects` 配下に新しい project workspace を増やす時は、secret と runtime config を 3 層に分ける。

## Resolution Order

1. `process env`
2. `<project>/.env.local`
3. `~/.openclaw/openclaw.json` の `env.vars`

上ほど優先度が高い。

## 役割分担

- `process env`
  - 一時的な override
  - 手元の検証、緊急切り替え、CI job 単位の差し替えに使う
- `<project>/.env.local`
  - project-scoped source of truth
  - Notion token、Discord webhook、project 固有 API key はここに置く
- `~/.openclaw/openclaw.json` `env.vars`
  - machine-wide fallback
  - 複数 project で共有してよい値だけを置く
  - ここを唯一の正にしない

## なぜこの分け方にするか

- project ごとに secret を閉じ込められる
- OpenClaw の agent 実行環境と手元 shell の差を吸収しやすい
- 新しい project を `~/claude_projects` 配下に追加しても、他 project の secret を漏らしにくい

## 最低限の実装

- `<project>/.env.example` に必要キーを書く
- helper CLI / scripts は同じ 3 層ローダーを使う
- `env-status` 相当の確認コマンドを用意する

## 避けること

- `~/.openclaw/openclaw.json` を唯一の正にする
- project 固有の Notion / Discord secret を global fallback にだけ置く
- 文書では `.env.local` と言いながら、実装は global env にだけ依存する
