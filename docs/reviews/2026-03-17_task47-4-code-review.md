# Code Review: Task 47-4 Badge Application Form + Admin Review Queue UI

**日付:** 2026-03-17
**レビュアー:** codex-delegate (code-reviewer)

---

## 重大な問題（即修正が必要）

1. **`src/app/company/badges/[badgeType]/apply/page.tsx` — 認証チェック欠如**
   - Plan では getCurrentUser() + phone_verified + admin ロール + active 企業の認証を要求
   - 現状は素の Client Component で認証ガードなし
   - **対応:** Server Component ラッパーで認証チェック → Client Component に分離

2. **`src/components/badges/BadgeApplicationForm.tsx` — ドキュメント必須バリデーション欠如**
   - `documentUpload.enabled: true` でも files=0 で送信可能
   - **対応:** validate() 内で enabled 時に files.length >= 1 を必須化

## 改善推奨

1. **Admin 一覧ページのフィルター変更時レースコンディション** — フィルター変更でページリセットのタイミングにズレ。AbortController 導入を推奨
2. **CompanyBadgeSection の identity/antisocial リンクガード** — 申請不可バッジに「申請する」リンク表示。NewBadgeType ガードが必要
3. **existingApplication 再申請 UX** — 差し戻し後の再申請時にフォームへの既存データ投入が未実装
4. **Admin キューページの統計カード** — Plan に記載があるが未実装
5. **Admin 詳細ページの審査履歴** — 同一企業×同一バッジの過去申請一覧が未実装

## 軽微

- 特になし

## 総評

基本的な実装品質は良好。TDD に沿って全テスト通過。重大2件を修正すれば本番投入可能な品質。
