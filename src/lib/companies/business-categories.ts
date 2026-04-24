type RawBusinessCategoryTree = Array<{
  code: string
  label: string
  children: Array<{ code: string; label: string }>
}>

const BUSINESS_CATEGORY_SOURCE = `
### とび・土工工事業
- とび工事・鳶工事
- ひき工事
- 足場等仮設工事
- 重量物の揚重運搬配置工事
- 鉄骨組立て工事・鉄骨建方工事
- コンクリートブロック据付け工事
- 杭打ち工事
- 杭抜き工事
- 場所打ち杭工事
- 土工事・土工工事
- 掘削工事
- 根切り工事
- 発破工事
- 盛土工事
- コンクリート打設工事
- コンクリート圧送工事
- プレストレストコンクリート工事
- 地すべり防止工事
- 地盤改良工事
- ボーリンググラウト工事
- 土留め（山留め）工事・擁壁工事
- 仮締切り工事
- 吹付け工事
- 道路付属物設置工事
- 捨石工事
- 外構工事
- はつり工事
- 足場工事
- 安全施設工事
- アンカー工事
- コンクリート切断・穿孔工事

### 建築工事業
- 建築一式工事
- 住宅基礎工事
- 建築工事
- アスベスト撤去工事（躯体解体含む）

### 土木工事業
- 土木一式工事
- 土木工事
- 推進工事
- 下水道工事

### 舗装工事業
- アスファルト舗装工事
- コンクリート舗装工事
- ブロック舗装工事
- 路盤築造工事
- 舗装工事

### 管工事業
- 冷暖房設備工事・エアコン工事
- 冷凍冷蔵設備工事
- 空調設備工事
- 給排水・給湯設備工事
- 厨房設備工事
- 衛生設備工事
- 浄化槽工事
- 水洗便所設備工事・トイレ工事
- ガス管配管工事
- ダクト工事
- 管内更生工事
- 燃料配管工事
- その他管工事
- 水道工事
- サニタリー配管工事

### 水道施設工事業
- 取水施設工事
- 浄水施設工事
- 配水施設工事
- 下水処理設備工事

### 鋼構造物工事業
- 鉄骨工事
- 橋梁工事
- 鉄塔工事
- 貯蔵用タンク設置工事・製缶工事
- 水門・閘門扉設置工事
- 看板サイン工事
- 鉄工工事
- 鍛冶・溶接工事
- テント・膜構造物工事

### 内装仕上工事業
- インテリア工事
- 天井仕上工事
- 壁張り工事
- 内装間仕切り工事
- 床仕上工事・床工事（OA含む）
- たたみ工事
- ふすま工事
- 家具工事
- 防音工事
- クロス工事
- 内装工事
- 軽量ボード工事（LGS・PB）
- ユニットバス工事
- 化粧フィルム・シート工事
- リペア・補修・修繕工事
- 内装解体工事
- アスベスト撤去工事（内装解体含む）

### 大工工事業
- 大工工事
- 型枠工事
- 造作工事
- 木工工事・木工事
- 大工建方工事
- サイディング工事（木質）

### 石工事業
- 石積み（張り）工事
- コンクリートブロック積み（張り）工事・ブロック工事
- 石工事・石工工事
- 石タイル工事

### 電気工事業
- 発電設備工事
- 送配電線工事
- 引込線工事
- 変電設備工事
- 構内電気設備工事
- 照明設備工事・LED工事
- 電車線工事
- 信号設備工事
- ネオン装置工事
- その他電気工事
- 太陽光発電工事・ソーラーパネル設置工事
- 蓄電池工事
- 幹線工事
- 計装工事
- 電気制御工事

### 塗装工事業
- 塗装工事
- 溶射工事
- ライニング工事
- 布張り仕上工事
- 鋼構造物塗装工事
- 路面標示工事
- 塗床工事
- コーティング工事（抗菌含む）
- 吹き付けアスベスト撤去工事

### しゅんせつ工事業
- しゅんせつ工事・浚渫工事

### 屋根工事業
- 屋根ふき工事
- 屋根工事
- 天窓工事

### タイル・れんが・ブロック工事業
- コンクリートブロック積み（張り）工事・ブロック工事
- レンガ積み（張り）工事・レンガ工事
- タイル張り工事・タイル工事
- 築炉工事
- スレート張り工事
- ALC工事
- サイディング工事（窯業）

### 防水工事業
- アスファルト防水工事
- モルタル防水工事
- シーリング工事
- 塗膜防水工事
- シート防水工事
- 注入防水工事
- 防水工事

### 建具工事業
- 金属製建具取付け工事
- サッシ取付け工事
- 金属製カーテンウォール取付け工事
- シャッター取付け工事
- 自動ドアー取付け工事
- 木製建具取付け工事
- ふすま工事
- 建具工事

### 造園工事業
- 植栽工事
- 地被工事
- 景石工事
- 地ごしらえ工事
- 公園設備工事
- 広場工事
- 園路工事
- 水景工事
- 屋上等緑化工事
- 造園工事

### 板金工事業
- 板金加工取付け工事
- 建築板金工事
- 板金工事
- 金物工事
- サイディング工事（金属）
- 雨樋工事

### 左官工事業
- 左官工事
- モルタル工事
- モルタル防水工事
- 吹付け工事
- とぎ出し工事
- 洗い出し工事

### 機械器具設置工事業
- プラント設備工事
- 運搬機器設置工事・昇降設備工事
- 内燃力発電設備工事
- 集塵機器設置工事
- 給排気機器設置工事
- 揚排水機器設置工事
- ダム用仮設備工事
- 遊戯施設設置工事
- 舞台装置設置工事
- サイロ設置工事
- 立体駐車設備工事

### ガラス工事業
- ガラス加工取付け工事
- ガラス工事
- 窓ガラスフィルム工事

### 鉄筋工事業
- 鉄筋加工組立て工事・鉄筋工事
- ガス圧接工事

### 熱絶縁工事業
- 冷暖房設備工事
- 冷凍冷蔵設備工事
- その他熱絶縁工事（保冷・保温工事）

### 消防施設工事業
- 屋内消火栓設置工事
- スプリンクラー設置工事
- 水噴霧・泡・不燃性ガス等による消火設備工事
- 屋外消火栓設置工事
- 動力消防ポンプ設置工事
- 火災報知設備工事
- 漏電火災警報機設置工事
- 非常警報設備工事
- 避難設備・排煙設備設置工事
- 防災工事
- 消防設備点検

### 電気通信工事業
- 有線電気通信設備工事
- 無線電気通信設備工事
- 放送機械設備工事
- ネットワーク設備工事
- 情報処理設備工事
- TV電波障害防除設備工事
- 情報収集設備工事
- 情報表示設備工事

### 解体工事業
- 工作物解体工事
- 解体工事

### さく井工事業
- さく井工事
- 観測井工事
- 還元井工事
- 温泉掘削工事
- 井戸築造工事
- さく孔工事
- 石油掘削工事
- 天然ガス掘削工事
- 揚水設備工事

### 清掃施設工事業
- ごみ処理施設工事
- し尿処理施設工事

### 清掃業
- ハウスクリーニング
- ビルメンテナンス
- 新築美装工事・引渡清掃
- 高圧水剥離・洗浄工事
- エアコンクリーニング
- 養生クリーニング

### 測量業
- 測量
- 墨出し

### 産業廃棄物処理業
- 産業廃棄物収集運搬
- 産業廃棄物処分
- 特別管理産業廃棄物収集運搬
- 特別管理産業廃棄物処分

### 設計・デザイン業
- 設計・デザイン

### エクステリア業
- エクステリア一式工事

### 宅地建物取引業
- 不動産売買
- 不動産賃貸
- 不動産管理・ビルマネジメント

### 警備業
- 交通誘導警備
- 施設警備

### 運送業
- 一般貨物運送
- 建築資材運搬・搬入
- 重量物運搬
- 荷揚げ・揚重

### その他工事等
- 原状回復工事
- 雑工事
- 設備管理
- 剪定
- 草刈り・除草
- 鉄筋・埋没管探査
- その他工事
`.trim()

function buildBusinessCategoryTree(): RawBusinessCategoryTree {
  const lines = BUSINESS_CATEGORY_SOURCE.split(/\r?\n/)
  const tree: RawBusinessCategoryTree = []
  let current: RawBusinessCategoryTree[number] | null = null

  lines.forEach((line) => {
    const heading = line.match(/^###\s+(.+)$/)
    if (heading) {
      const largeIndex = tree.length + 1
      current = {
        code: `large_${String(largeIndex).padStart(2, '0')}`,
        label: heading[1].trim(),
        children: [],
      }
      tree.push(current)
      return
    }

    const bullet = line.match(/^-+\s+(.+)$/)
    if (!bullet || !current) return

    current.children.push({
      code: `${current.code.replace('large', 'small')}_${String(current.children.length + 1).padStart(2, '0')}`,
      label: bullet[1].trim(),
    })
  })

  return tree
}

export const BUSINESS_CATEGORY_TREE = buildBusinessCategoryTree()
export const BUSINESS_CATEGORY_LARGE_OPTIONS = BUSINESS_CATEGORY_TREE.map(({ code, label }) => ({
  value: code,
  label,
}))
export const BUSINESS_CATEGORY_SMALL_OPTIONS_BY_LARGE = Object.fromEntries(
  BUSINESS_CATEGORY_TREE.map(({ code, children }) => [code, children.map(({ code: childCode, label }) => ({
    value: childCode,
    label,
  }))])
) as Record<string, Array<{ value: string; label: string }>>
export const BUSINESS_CATEGORY_SMALL_TO_LARGE = Object.fromEntries(
  BUSINESS_CATEGORY_TREE.flatMap(({ code, children }) =>
    children.map(({ code: childCode }) => [childCode, code] as const)
  )
) as Record<string, string>
export const BUSINESS_CATEGORY_LABELS = Object.fromEntries(
  BUSINESS_CATEGORY_TREE.flatMap(({ code, label, children }) => [
    [code, label] as const,
    ...children.map(({ code: childCode, label: childLabel }) => [childCode, childLabel] as const),
  ])
) as Record<string, string>

export function isBusinessCategoryLargeCode(code: string): boolean {
  return BUSINESS_CATEGORY_LARGE_OPTIONS.some((option) => option.value === code)
}

export function isBusinessCategorySmallCode(code: string): boolean {
  return code in BUSINESS_CATEGORY_SMALL_TO_LARGE
}

export function getBusinessCategoryLabel(code: string): string | null {
  return BUSINESS_CATEGORY_LABELS[code] ?? null
}

export function groupBusinessCategoryLabels(
  largeCodes: string[] | null | undefined,
  smallCodes: string[] | null | undefined
): Array<{ code: string; label: string; children: string[] }> {
  const selectedLargeCodes = new Set(largeCodes ?? [])
  const grouped = new Map<string, { code: string; label: string; children: string[] }>()

  for (const largeCode of selectedLargeCodes) {
    const label = getBusinessCategoryLabel(largeCode)
    if (!label) continue
    grouped.set(largeCode, { code: largeCode, label, children: [] })
  }

  for (const smallCode of smallCodes ?? []) {
    const parentCode = BUSINESS_CATEGORY_SMALL_TO_LARGE[smallCode]
    const label = getBusinessCategoryLabel(smallCode)
    if (!parentCode || !label) continue

    const parentEntry = grouped.get(parentCode)
    if (parentEntry) {
      parentEntry.children.push(label)
      continue
    }

    const parentLabel = getBusinessCategoryLabel(parentCode)
    if (!parentLabel) continue
    grouped.set(parentCode, {
      code: parentCode,
      label: parentLabel,
      children: [label],
    })
  }

  return Array.from(grouped.values())
}
