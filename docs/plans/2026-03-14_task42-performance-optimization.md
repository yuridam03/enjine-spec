# タスク42: パフォーマンス最適化

## 背景/目的

本番リリース（Phase 4）に向け、以下4領域のパフォーマンスを最適化する：
1. **検索クエリの最適化** — 不足インデックスの追加、N+1クエリの解消
2. **画像の最適化** — Next.js Image コンポーネント向けのリモートパターン設定
3. **XMLフィードのキャッシュ戦略** — 求人ボックス・スタンバイのキャッシュ統一
4. **ISRのrevalidate間隔調整** — ページ特性に応じた適切な間隔設定

Requirements: 11（レスポンシブUI）— モバイルユーザーの高速体験に直結

## 非ゴール

- 新規機能の追加
- DB スキーマ変更（インデックス追加のみ）
- CDN 設定・Vercel Edge 構成の変更
- フルテキスト検索の導入
- バンドルサイズ分析・Code splitting 最適化（別タスクで対応）
- Lighthouse スコア改善の網羅的対応

## 関連する過去plan

- `2026-03-14_kyujinbox-xml-feed.md` — 求人ボックスフィード実装。キャッシュ戦略は「タスク42で対応」と明記
- `2026-03-14_stanby-xml-feed.md` — スタンバイフィード実装。同上
- `2026-03-14_public-seo-foundation.md` — ISR 設定方針（企業1時間、案件10分が設計意図）
- `2026-03-14_public-listing-sitemap.md` — 公開一覧ページの ISR・キャッシュ設計
- `2026-03-13_stripe-prefix-id.md` — prefix ID 移行済み（全テーブル）

## 前提条件・制約

- prefix ID 移行済み（全テーブル）
- 本番データなし（開発環境のみ）— `supabase db reset` で全マイグレーション再適用可能
- 画像は全て Next.js `<Image>` コンポーネントを使用済み（`<img>` タグはテストモックのみ）
- `next.config.ts` は現状空（画像ドメイン設定なし）
- 最新マイグレーション番号: `20260314200000`

## 設計方針

### 1. 検索クエリの最適化

#### 1-1. 不足インデックスの追加

既存インデックス（14個）と実際のクエリパターンを照合した結果、以下のインデックスが不足している。

**追加すべきインデックス:**

| テーブル | カラム | 使用箇所 | 優先度 |
|---------|--------|---------|--------|
| `reviews` | `target_company_id` | 企業レビュー取得 API（カーソルページネーション） | CRITICAL |
| `reviews` | `project_id` | レビュー取得時のバッチ JOIN | HIGH |
| `applications` | `applicant_company_id` | 応募一覧取得（企業単位） | HIGH |
| `job_postings` | `company_id` | 求人一覧取得（企業単位）、XMLフィードの JOIN | HIGH |
| `referrals` | `referrer_company_id` | 紹介実績取得 | MEDIUM |

**追加しないインデックス（理由付き）:**

| カラム | 見送り理由 |
|--------|-----------|
| `reviews.reviewer_company_id` | バッチ取得の `IN` クエリで使用されるが、件数が少なく PK index で十分 |
| `users.phone_verified` | boolean 列のインデックスは選択性が低い。search RPC は既にユーザーテーブルを `job_category` 等でフィルタ後に参照しており、追加効果は限定的 |
| `companies.address` (ILIKE) | ILIKE `%keyword%` はインデックスを使用できない（前方一致のみ有効）。GIN trigram インデックス(`pg_trgm`)は過剰 |
| `messages.read_by_user_ids` | 配列カラムの条件検索は GIN index が必要だが、`idx_messages_chat_room_created_at_id` で chat_room_id + created_at が先にフィルタされるため追加効果は限定的 |

#### 1-2. N+1 クエリの解消

**問題箇所:** `src/app/api/chat-rooms/unread-count/route.ts`（L39-53）

現状: `Promise.all` で各チャットルームごとに 1 クエリ → N 個の `messages` テーブル COUNT クエリが発行される

```typescript
// 現状（N+1）
await Promise.all(
  chatRoomIds.map(async (roomId) => {
    const { count } = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('chat_room_id', roomId)
      .gte('created_at', joinedAt)
      .not('read_by_user_ids', 'cs', `{${user.user_id}}`)
    totalUnread += count ?? 0
  })
)
```

**修正方針:** Supabase RPC 関数で一括取得する。

```sql
CREATE OR REPLACE FUNCTION count_unread_messages(
  p_user_id TEXT,
  p_room_ids TEXT[],
  p_joined_ats TIMESTAMPTZ[]
) RETURNS BIGINT AS $$
DECLARE
  total BIGINT := 0;
  i INT;
BEGIN
  -- 空配列 or NULL ガード
  IF p_room_ids IS NULL OR array_length(p_room_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  FOR i IN 1..array_length(p_room_ids, 1) LOOP
    total := total + (
      SELECT COUNT(*)
      FROM messages m
      WHERE m.chat_room_id = p_room_ids[i]
        AND m.created_at >= p_joined_ats[i]
        AND (m.read_by_user_ids IS NULL OR NOT m.read_by_user_ids @> ARRAY[p_user_id])
    );
  END LOOP;
  RETURN total;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;
```

**効果:** N 回の HTTP 往復 → 1 回の RPC 呼び出し。DB 内でループするため接続オーバーヘッドが激減。

**代替案（見送り）:**

- `OR` で全ルーム結合して 1 クエリ: ルームごとの `joined_at` が異なるため不可能
- PostgREST の `in` フィルタ: `gte` が動的（ルームごとに異なる）のため使えない

### 2. 画像の最適化

**問題:** `next.config.ts` が空。Supabase Storage の画像 URL に対する Next.js Image Optimization が機能していない。

**修正:** `remotePatterns` を設定して Supabase Storage URL を許可する。

```typescript
const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        // ローカル開発用（supabase local）
        protocol: 'http',
        hostname: '127.0.0.1',
      },
    ],
  },
}
```

**注意点:**
- 全プロダクションコードが既に `next/image` の `<Image>` を使用済み（21ファイル）。変更不要。
- テストファイルの `<img>` モックは `vi.mock('next/image')` によるもの。変更不要。
- 本番の Supabase URL がサブドメイン付き（`xxx.supabase.co`）のためワイルドカード `*.supabase.co` でマッチ。

### 3. XMLフィードのキャッシュ戦略

**現状の不一致:**

| フィード | `dynamic` | `Cache-Control` | 問題 |
|---------|-----------|-----------------|------|
| 求人ボックス | 未設定（auto） | `public, max-age=3600, s-maxage=3600` | `stale-while-revalidate` なし |
| スタンバイ | `force-dynamic` | `public, s-maxage=3600, stale-while-revalidate=600` | `max-age` なし、`force-dynamic` 不要 |

**統一方針:**

両フィードとも以下に統一する：
- `export const dynamic` を削除（不要。`Cache-Control` で制御十分）
- `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=600`
  - `max-age=300`: ブラウザ/クライアントキャッシュ 5分（デバッグ時のアクセスを考慮）
  - `s-maxage=3600`: CDN/Edge キャッシュ 1時間
  - `stale-while-revalidate=600`: stale レスポンスを最大10分許容しつつバックグラウンド再検証

**スタンバイの `force-dynamic` 削除理由:**
- Route Handler はデフォルトで dynamic（`cookies()`, `headers()` を使わない限り）
- DB クエリの存在で自動的に dynamic rendering になる
- `Cache-Control` ヘッダーで CDN キャッシュを制御しているため `force-dynamic` は二重指定

### 4. ISR の revalidate 間隔調整

**現状:** 全公開ページが一律 `revalidate = 3600`（1時間）

**調整方針:**

| ページ | 現在 | 変更後 | 理由 |
|--------|------|--------|------|
| 企業詳細 `(public)/companies/[id]` | 3600 | 3600 | 企業情報の更新頻度は低い。現状維持 |
| 企業一覧 `(public)/companies` | 3600 | 3600 | 同上。現状維持 |
| 案件詳細 `projects/[id]` | 3600 | 600 | 案件ステータス（公開/締切）は頻繁に変動。10分に短縮。設計意図（public-seo-foundation.md）とも一致 |
| サイトマップ `sitemap.ts` | 3600 | 3600 | 検索エンジンのクロール頻度を考慮すると1時間で十分。現状維持 |

**変更対象:** `src/app/projects/[id]/page.tsx` のみ（3600 → 600）

## 影響範囲

### 新規作成ファイル

| ファイル | 内容 |
|---------|------|
| `supabase/migrations/20260314300000_add_performance_indexes.sql` | 不足インデックス5個 + `count_unread_messages` RPC |

### 既存ファイル変更

| ファイル | 変更内容 |
|---------|---------|
| `next.config.ts` | `images.remotePatterns` 追加 |
| `src/app/api/chat-rooms/unread-count/route.ts` | N+1 解消（RPC 呼び出しに変更） |
| `src/app/feed/kyujinbox.xml/route.ts` | `Cache-Control` に `stale-while-revalidate` 追加、`max-age` 短縮 |
| `src/app/feed/stanby.xml/route.ts` | `force-dynamic` 削除、`Cache-Control` に `max-age` 追加 |
| `src/app/projects/[id]/page.tsx` | `revalidate` を 3600 → 600 に変更 |
| `src/types/database.ts` | 型再生成（RPC 追加のため） |

計: 新規 1 ファイル + 変更 6 ファイル = 7 ファイル

## 実装ステップ

### Step 1: DB インデックス追加 + N+1 解消 RPC 作成 【コミットポイント】

1. `supabase/migrations/20260314300000_add_performance_indexes.sql` を新規作成:
   - `CREATE INDEX idx_reviews_target_company_id ON reviews(target_company_id);`
   - `CREATE INDEX idx_reviews_project_id ON reviews(project_id);`
   - `CREATE INDEX idx_applications_applicant_company_id ON applications(applicant_company_id);`
   - `CREATE INDEX idx_job_postings_company_id ON job_postings(company_id);`
   - `CREATE INDEX idx_referrals_referrer_company_id ON referrals(referrer_company_id);`
   - `CREATE OR REPLACE FUNCTION count_unread_messages(...)` RPC 関数
2. `supabase db reset` で適用
3. `supabase gen types typescript --local > src/types/database.ts` で型再生成

### Step 2: N+1 クエリ修正（チャット未読数） 【コミットポイント】

1. `src/app/api/chat-rooms/unread-count/route.ts` を修正:
   - L38-53 の `Promise.all` ループを、RPC `count_unread_messages` の 1 回呼び出しに置換
   - `joinMap` から `p_room_ids` と `p_joined_ats` の配列を構築:
     - `chatRoomIds` 順でイテレーションし、`joinMap` に `joined_at` が存在するルームのみ配列に追加
     - 欠損（`joinMap.get(roomId)` が `undefined`）は除外し、`p_room_ids` と `p_joined_ats` は同じ長さで構築する
     - 全ルームが欠損で配列が空の場合は RPC を呼ばず `unreadCount: 0` を返却
   - RPC 戻り値（BIGINT）を `unreadCount` として返却

### Step 3: 画像最適化設定 【コミットポイント】

1. `next.config.ts` に `images.remotePatterns` を追加:
   - `*.supabase.co` の `/storage/v1/object/public/**` パスを許可
   - ローカル開発用に `127.0.0.1` も許可
2. `npm run dev` で起動し、画像表示を確認

### Step 4: XMLフィードキャッシュ統一 【コミットポイント】

1. `src/app/feed/kyujinbox.xml/route.ts`:
   - `Cache-Control` を `public, max-age=300, s-maxage=3600, stale-while-revalidate=600` に変更
2. `src/app/feed/stanby.xml/route.ts`:
   - `export const dynamic = 'force-dynamic'` を削除
   - `Cache-Control` を `public, max-age=300, s-maxage=3600, stale-while-revalidate=600` に変更

### Step 5: ISR revalidate 間隔調整 【コミットポイント】

1. `src/app/projects/[id]/page.tsx`:
   - `export const revalidate = 3600` → `export const revalidate = 600` に変更

### Step 6: セルフレビュー・テスト 【最終コミット】

1. `supabase db reset` でマイグレーション全適用確認
2. `npm run type-check` で型エラーゼロ確認
3. `npm run lint` で lint エラーゼロ確認
4. `npm test` でテスト全通過確認
5. `npm run dev` で起動 → 主要 API エンドポイントの動作確認:
   - `GET /api/chat-rooms/unread-count` が RPC 経由で正常動作すること
   - `GET /feed/kyujinbox.xml` のレスポンスヘッダー確認
   - `GET /feed/stanby.xml` のレスポンスヘッダー確認
6. `git diff` で全変更を通読
7. `codex-delegate --role code-reviewer --full-auto` でコードレビュー

## リスクとロールバック

| リスク | 影響度 | 対策 |
|--------|--------|------|
| インデックス追加でマイグレーション失敗 | 低 | カラムは全て存在済み。マイグレーションは `supabase db reset` で単回適用のため `IF NOT EXISTS` は不要 |
| RPC 関数の型不整合 | 中 | `supabase gen types` で型再生成。テストで動作確認 |
| `force-dynamic` 削除でスタンバイが static 化 | 低 | DB クエリの存在で auto-dynamic。`Cache-Control` で CDN 制御。動作確認で検証 |
| ISR 短縮でサーバー負荷増加 | 低 | 案件詳細のみ 3600→600。サービス初期でアクセス数少。Vercel Edge Cache で吸収 |
| `remotePatterns` でセキュリティリスク | 低 | `*.supabase.co` + `/storage/v1/object/public/**` に限定。公開バケットのみ対象 |

**ロールバック:** git revert で即座に戻せる。インデックスは DROP INDEX で削除可能。RPC は DROP FUNCTION で削除可能。

## テスト計画

### DB レベル
- マイグレーション適用成功（`supabase db reset`）
- 新規インデックス 5 個が作成されること（`\di` で確認）
- `count_unread_messages` RPC が正常に呼び出せること

### API レベル
- `GET /api/chat-rooms/unread-count` — 未読数が正しく返ること
- `GET /feed/kyujinbox.xml` — レスポンスヘッダーに `stale-while-revalidate` が含まれること
- `GET /feed/stanby.xml` — レスポンスヘッダーに `max-age=300` が含まれること

### ビルド・型チェック
- `npm run type-check` 通過
- `npm run lint` 通過
- `npm test` 全通過

## 未決事項

1. **`pg_trgm` 拡張による ILIKE 高速化**: `companies.address` や `projects.location` の ILIKE フィルタは現状インデックスなし。データ量増加時（数千社規模）に `pg_trgm` の GIN インデックス導入を検討
2. **sitemap の `generateSitemaps()` 分割**: データ量が 5,000 URL を超えた場合に対応。現時点ではサービス初期のため不要
3. **`unstable_cache` の安定版移行**: `src/app/projects/page.tsx` で使用中の `unstable_cache` が Next.js で安定 API になった際に移行
4. **Bundle Analyzer 導入**: クライアントバンドルサイズの最適化は別タスクで検討

## codex-delegate レビュー結果（2026-03-14）

**Verdict: NEEDS WORK → 修正済み**

| 指摘 | 対応 |
|------|------|
| RPC に `read_by_user_ids IS NULL` の考慮がない | RPC の WHERE 条件に `(m.read_by_user_ids IS NULL OR NOT ...)` を追加 |
| `p_room_ids` / `p_joined_ats` が空/NULL 時のガード不足 | RPC 冒頭に `IF p_room_ids IS NULL OR array_length(...) IS NULL THEN RETURN 0` を追加 |
| `SECURITY DEFINER` に `SET search_path = public` がない | 関数定義に `SET search_path = public` を追加 |
| Step 2 の配列構築手順が曖昧 | `chatRoomIds` 順で `joinMap` から取得し、欠損は除外、同じ長さで構築する手順を明記 |
| インデックス作成が `IF NOT EXISTS` 前提か不明 | リスク表に「`supabase db reset` で単回適用のため不要」と明記 |
