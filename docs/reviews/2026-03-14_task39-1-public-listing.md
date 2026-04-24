# Code Review: Task 39-1 公開サイト一覧ページ

**Date**: 2026-03-14
**Reviewer**: codex-delegate (code-reviewer)

## 重大な問題（修正済み）

1. **ページクランプの順序不正（company-list.ts / project-list.ts）**
   - データ取得後にページをクランプしていたため、範囲外ページで空配列が返る可能性
   - 修正: count-first アプローチに変更（カウント取得 → クランプ → データ取得）

2. **null required_job_categories（project-list.ts）**
   - DB が `required_job_categories: null` を返す可能性を未処理
   - 修正: データ層で `null → []` に正規化 + コンポーネントで `?.length` 防御

## 改善推奨（修正済み）

1. **カウントクエリの inner join 不足（project-list.ts）**
   - カウントクエリが companies を inner join していなかったため、非アクティブ企業の案件も件数に含まれていた
   - 修正: `select('id, companies!inner(id)', { count: 'exact', head: true })`

2. **公開ビューのキャッシュ未適用（projects/page.tsx）**
   - 修正: `unstable_cache` + `revalidate: 3600` + tags を追加

## 軽微

- なし

## 総評

修正後は count-first ページネーション、null 安全性、inner join の整合性、キャッシュ戦略すべてが適切。品質良好。
