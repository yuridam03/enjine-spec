# Task 38: 案件紹介ページ自動生成 — コードレビュー

## 重大な問題（修正済み）

- **XSS in JSON-LD** `[src/app/projects/[id]/page.tsx]`: `dangerouslySetInnerHTML` に `JSON.stringify` の結果を直接流し込んでおり、`</script>` を含む description で XSS 可能
  - 修正: `.replace(/</g, '\\u003c')` でエスケープ
- **null 配列クラッシュ** `[src/components/public/ProjectPageContent.tsx]`: `required_job_categories` / `required_qualifications` が runtime で null の場合 `.length` でクラッシュ
  - 修正: `?? []` で null を吸収

## 改善推奨（対応済み）

- **JSON-LD description 空文字** `[src/lib/seo/project.ts]`: description が空文字のまま JSON-LD に入る
  - 修正: `'建設円陣の案件情報'` フォールバック適用

## 改善推奨（未対応・既存設計制約）

- **ISR 無効化リスク**: `getCurrentUser()` が generateMetadata とページ本体で呼ばれ動的レンダリング化。Task 36 の dual-mode 設計による既存制約
- **getBaseUrl() 例外**: `NEXT_PUBLIC_BASE_URL` 未設定で 500。Task 36 の既存パターンと同一設計

## 総評

主要ロジックは適切。XSS・null クラッシュを修正済み。ISR 無効化は dual-mode パターンの既知トレードオフ。
