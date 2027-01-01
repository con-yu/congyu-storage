import { ref } from 'vue'
import { loadAiModels, requestOpenAiChatStream } from './useAiModels'

// 内置精选冷知识库：未配置 AI 模型或请求失败时兜底，保证横幅永远有内容
const BUILTIN_FACTS = [
  '抹香鲸睡觉时身体会垂直悬浮在海里，像一根根立着的巨石阵，常常整群一起这样睡好几小时。',
  '南极的鳄冰鱼血液是透明无色的，它没有血红蛋白，直接靠血浆溶解氧气在冰海里存活。',
  '切叶蚁自己并不吃叶子，而是把叶片嚼碎带回巢里种真菌当食物，像在地下经营一座蘑菇农场。',
  '火星上的日落其实是蓝色的：大气中极细的尘埃颗粒对蓝光的散射远强于红光。',
  '木星和土星深处会下「钻石雨」，高压把甲烷分解出的碳挤成钻石颗粒，再缓缓沉入核心。',
  '爱迪生去世时，他的最后一口气被朋友用玻璃试管封存，这支试管至今仍陈列在福特博物馆。',
  '鸭嘴兽没有真正的乳头，母兽的奶水是从皮肤毛孔渗出来的，幼崽舔着皮毛上的奶长大。',
  '海马由雄性负责怀孕和分娩，育儿袋里的受精卵孵出后，雄海马会像按压一样把上百只小海马喷出来。',
  '蓝鲸的心脏差不多有一辆小汽车那么大，粗大的主血管甚至能让一个成年人钻进去。',
  '闪电劈中沙滩时会把沙子瞬间熔化，冷却后变成一根根中空玻璃管，人称「闪电熔岩」。',
  '人体骨骼其实一直在悄悄翻新，旧骨被分解、新骨重建，大约十年全身骨骼就基本换新一遍。',
  '蜜蜂找到蜜源后会跳「摇摆舞」，用舞蹈的角度和时长精确告诉同伴花丛的方向和距离。',
  '古玛雅时期可可豆被当作货币流通，几颗可可豆就能在集市上换一只火鸡。',
  '日本富山湾为一种叫萤火鱿的乌贼而闻名，每年春夜成千上万只发光乌贼随潮涌来，把海湾染成蓝色荧光海。',
  '核废料如果要封存上万年，如何设计「未来人类也能看懂」的警示标志，科学家专门找语言学家和艺术家一起研究。',
  '火烈鸟的粉红色不是天生的，而是吃下富含虾青素的藻类和小虾后，色素慢慢沉积到羽毛里。'
]

const CACHE_KEY = 'home_fun_fact_cache_v1'
const RECENT_KEY = 'home_fun_fact_recent_v1'
const DEFAULT_FACT_TEXT = '今天也来点有趣的冷知识开开胃吧～'

const cached = (() => {
  try {
    const v = uni.getStorageSync(CACHE_KEY)
    return typeof v === 'string' && v ? v : ''
  } catch {
    return ''
  }
})()

export const funFactText = ref<string>(cached || BUILTIN_FACTS[0])
export const funFactLoading = ref(false)
// 当前横幅内容来源：ai = AI 生成，builtin = 内置冷知识
export const funFactSource = ref<'ai' | 'builtin'>(cached ? 'ai' : 'builtin')

let launchedRefreshTriggered = false

function getRecentList(): string[] {
  try {
    const raw = uni.getStorageSync(RECENT_KEY)
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function rememberFact(fact: string) {
  try {
    const list = [fact, ...getRecentList().filter((x) => x !== fact)].slice(0, 12)
    uni.setStorageSync(RECENT_KEY, list)
    uni.setStorageSync(CACHE_KEY, fact)
  } catch {
    // 忽略缓存异常
  }
}

function cleanFactText(raw: string): string {
  let s = String(raw || '').replace(/\s+/g, ' ').trim()
  s = s.replace(/^(\d+[.、)]|[-•*])\s*/, '').trim()
  s = s.replace(/^(冷知识|知识|事实|趣味知识|你知道吗)\s*[:：!！]?\s*/, '').trim()
  s = s.replace(/^你知道吗[，,：:\s]*/, '').trim()
  const pairs: Array<[string, string]> = [
    ['「', '」'],
    ['“', '”'],
    ['"', '"'],
    ["'", "'"],
    ['《', '》']
  ]
  for (const [l, r] of pairs) {
    if (s.length >= 2 && s.startsWith(l) && s.endsWith(r)) {
      s = s.slice(l.length, s.length - r.length).trim()
      break
    }
  }
  return Array.from(s).slice(0, 110).join('')
}

function nextBuiltinFact(): string {
  const recent = new Set([funFactText.value, ...getRecentList()])
  const candidates = BUILTIN_FACTS.filter((item) => !recent.has(item))
  const pool = candidates.length ? candidates : BUILTIN_FACTS
  const picked = pool[Math.floor(Math.random() * pool.length)]
  funFactText.value = picked
  funFactSource.value = 'builtin'
  rememberFact(picked)
  return picked
}

// 生成一条新冷知识（手动点「换一条」或启动自动调用）
export async function refreshFunFact(manual = false): Promise<void> {
  if (funFactLoading.value) return

  const defaultModel = loadAiModels()[0]
  if (!defaultModel) {
    nextBuiltinFact()
    if (manual) {
      uni.showToast({
        title: '未配置 AI 模型，已切换内置冷知识',
        icon: 'none',
        duration: 2200
      })
    }
    return
  }

  const avoidList = [funFactText.value, ...getRecentList()].filter(Boolean).slice(0, 8)

  funFactLoading.value = true
  funFactSource.value = 'ai'
  // 流式期间先清空正文展示逐字输出（避免和旧文混在一起）
  funFactText.value = ''

  const handle = requestOpenAiChatStream(
    defaultModel,
    [
      {
        role: 'system',
        content:
          '你是一位专门挖掘「冷门又上头」冷知识的科普作者。请给出 1 条绝大多数人不知道、反直觉、带具体细节和画面感的有趣冷知识。题材优先从这些方向挑：冷门动物行为、世界历史奇闻、古怪科学实验、古文明习俗、深海与微观世界、宇宙奇观、日常物品的意外来历。不要用被说烂的常见冷知识（例如"章鱼三个心脏""蜂蜜不会变质""长颈鹿舌头是蓝色""打喷嚏时速160公里""香蕉是浆果""太空会长高""云像大象那么重"等一律不要）。要求：1) 只输出这一条冷知识本身，45~75 个汉字左右；2) 开头就抛出一个让人愣一下的硬事实，带具体数字、名称或细节，让人看完想立刻讲给别人听；3) 口语化、有画面感、不啰嗦；4) 不要标题、不要序号、不要引号、不要以"你知道吗"或"冷知识"开头、不要解释或 Markdown 格式。'
      },
      {
        role: 'user',
        content: avoidList.length
          ? `请给一条更冷门有趣的新冷知识，不要与以下最近出现过的内容重复或相似：\n${avoidList.map((x) => `- ${x}`).join('\n')}`
          : '请给我一条足够冷门、让人惊讶的有趣冷知识。'
      }
    ],
    (fullText) => {
      funFactText.value = fullText
    }
  )
  try {
    const result = await handle.promise
    funFactLoading.value = false

    const cleaned = result.ok ? cleanFactText(result.content) : ''
    if (cleaned && charLenSafe(cleaned) >= 10) {
      funFactText.value = cleaned
      funFactSource.value = 'ai'
      rememberFact(cleaned)
      return
    }

    // 失败或返回过短：统一回退到内置精选冷知识，保证横幅干净可读
    nextBuiltinFact()
    if (manual) {
      uni.showToast({
        title: result.ok ? '本次结果不理想，已为你换内置冷知识' : 'AI 暂不可用，已切换内置冷知识',
        icon: 'none',
        duration: 2400
      })
    }
  } catch {
    funFactLoading.value = false
    nextBuiltinFact()
  }
}

function charLenSafe(s: string): number {
  return Array.from(s || '').length
}

// 每次启动进入小程序自动刷新一次（同一小程序会话只自动跑一次，切换 Tab 不重复请求）
export function refreshFunFactOnLaunch(): void {
  if (launchedRefreshTriggered) return
  launchedRefreshTriggered = true
  // 立即切为 AI 来源标签；若无 AI 模型则内部直接走内置库
  if (loadAiModels()[0]) {
    refreshFunFact(false).catch(() => {})
  } else {
    // 未配置模型：换一条不同的内置冷知识，也不显示加载中
    nextBuiltinFact()
  }
}
