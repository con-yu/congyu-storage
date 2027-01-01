import { ref } from 'vue'
import { loadAiModels, requestOpenAiChatStream } from './useAiModels'

// 内置精选冷知识库：未配置 AI 模型或请求失败时兜底，保证横幅永远有内容
const BUILTIN_FACTS = [
  '章鱼有三个心脏，其中两个专门负责给鳃供血，主心脏在游泳时还会停跳。',
  '香蕉在植物学上属于浆果，而草莓反而不是真正的浆果。',
  '长颈鹿的舌头大约 50 厘米长，而且是蓝黑色的，可以防止长时间吃树叶被晒伤。',
  '蜂蜜几乎不会变质：考古学家在古埃及金字塔里发现过三千多年前的蜂蜜，依然可以食用。',
  '人类打喷嚏时气流速度最高可达每小时 160 公里，比台风的风速还要快。',
  '北极熊的皮肤其实是黑色的，看起来雪白的毛其实是透明的中空管。',
  '海獭睡觉时会手牵手，防止自己和同伴在海上漂流时被水流冲散。',
  '打火机比火柴更早被发明出来，现代打火机的前身出现在 16 世纪。',
  '企鹅大便的力量能把便便喷射到离自己身体 40 厘米远的地方。',
  '大象是少数会照镜子认出自己、并能理解镜子用途的动物之一。',
  '人的左右鼻孔会轮流值班主导呼吸，大约每隔几个小时换一次班。',
  '宇航员在国际空间站里因为脊柱舒展，身高会比在地球时高出约 5 厘米。',
  '考拉的指纹和人类极其相似，甚至连专家在显微镜下都难以区分。',
  '袋鼠不会倒退走路，因为它的长尾巴和后腿结构让它只能向前跳。',
  '云朵的重量超乎想象：一朵普通的积云大约相当于 100 头大象那么重，却能飘在空中。'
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
  return Array.from(s).slice(0, 85).join('')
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
          '你是一个博学又有趣的冷知识讲解员。请给出 1 条真实可靠、有趣冷门、让人看了会惊讶"居然是这样"的冷知识，涵盖动物、植物、历史、人体、宇宙、日常生活等广泛领域，避免常识性烂大街话题。要求：只输出这一条冷知识本身，35~60 个汉字左右，把事实和趣味点说清楚，不要标题、不要序号、不要引号、不要"你知道吗"开头、不要解释或 Markdown 格式。'
      },
      {
        role: 'user',
        content: avoidList.length
          ? `请给一条新冷知识，不要与以下最近出现过的内容重复或相似：\n${avoidList.map((x) => `- ${x}`).join('\n')}`
          : '请给我一条有趣的新奇冷知识。'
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
