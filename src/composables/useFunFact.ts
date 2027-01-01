import { ref } from 'vue'
import { loadAiModels, requestOpenAiChatStream } from './useAiModels'

// 内置精选冷知识库：未配置 AI 模型或请求失败时兜底，保证横幅永远有内容
const BUILTIN_FACTS = [
  '牛仔裤上那个硬币大小的迷你口袋，最初是 1873 年为淘金工人的怀表设计的「表袋」，如今成了揣零钱的小宝藏。',
  '银行卡和早期信用卡的数字做成凸起，是因为早年刷卡要用复写纸拓印卡号留底，凸起来才印得清楚。',
  '微波炉门上的金属网其实是个防护罩，网孔比微波波长短能挡住辐射，却能让可见光透过来，所以你能看到里面的食物。',
  '键盘字母按 QWERTY 排列不是最科学的顺序，而是当年为了放慢老式打字员的敲击速度、减少字键卡住才这样排的。',
  '超市入口常摆鲜花、面包房特意放在靠里位置，就是为了用花香和现烤香气让你多逛几排货架。',
  '雨后泥土那股清新的味道叫「潮土油味」，其实是土壤里放线菌产生的土臭素被雨滴溅到空气里，人类对它的气味特别敏感。',
  '方便面的面条做成弯的，不是为了好看，而是弯弯的更不容易压碎，泡的时候受热也更均匀。',
  '电梯里装镜子，不光是为了让你整理造型，还能冲淡封闭空间里等待的焦躁感，也方便坐轮椅的人倒着出电梯。',
  '泡面里的蔬菜包和酱包分开装，是因为脱水蔬菜和油酱包的防腐工艺、灌装速度完全不同，混在一起容易受潮变质。',
  '切洋葱眼泪直流，是洋葱细胞里的酶反应释放出刺激性气体引发了流泪反射；把洋葱放冰箱冷藏一会儿再切，就不会那么冲。',
  '苹果切开一会儿就变黄褐色，其实是果肉里的多酚氧化酶接触空气引起的，滴几滴柠檬汁就能延缓变黑。',
  '吐司边比中间硬，是因为烘烤时四周受热更多、水分蒸发更快；很多人嫌弃的面包边，纤维和矿物质含量反而更高。',
  '盒装牛奶能常温放几个月，是因为经过超高温瞬时杀菌后灌进了无菌包装；冷藏鲜奶只做低温杀菌，所以几天内就得喝完。',
  '镜子其实没有把左右颠倒：它只是把前后翻了个面，你举右手映出「左手」，是因为你下意识把自己想象成了对面转身的人。',
  '空调制冷时外机呼呼吹热风不是坏了，它只是把屋里的热量搬到了室外，室内越凉，外面吹出的热风就越多。',
  '番茄被当成蔬菜吃，法律上却算水果——1887 年美国最高法院还专门判过它该按蔬菜收税，因为当时关税只对蔬菜征。',
  '泡腾片丢进水里咕嘟冒泡，是柠檬酸和小苏打相遇产生二氧化碳；别拿滚烫开水冲，否则会破坏里面的维生素 C。',
  '保温杯能保温并不靠发热，而是两层内胆之间抽了真空，几乎断掉了热传导和对流，只是把热量关在了杯子里。'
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
          '你是一位懂生活的「生活冷知识」科普作者兼段子手。请给出 1 条贴近日常生活的冷知识，让人看完会心一笑，并忍不住感叹「原来如此」。题材必须来自生活日常场景：吃喝（食物、饮料、厨房、超市、外卖）、穿戴出行（衣服口袋、鞋子、通勤、交通）、家居电器（空调、微波炉、电梯、保温杯、镜子、洗衣机）、身体小现象（切洋葱流泪、苹果变褐、打哈欠、骨头响）、常见物品的设计原因、日常俗语与习惯的来历、常见小动物的有趣行为等。要求：1) 只输出这一条冷知识本身，40~70 个汉字左右；2) 一定要和大家的生活有共鸣，带具体场景或细节，语气轻松口语化、可以俏皮幽默，结尾带一点「原来如此」的聪明小反转，让人会心一笑；3) 不要深海、宇宙、核废料、考古遗址等冷僻宏大题材，不要被说烂的冷知识（章鱼三个心脏、蜂蜜不会变质、长颈鹿舌头是蓝色、打喷嚏时速160公里、香蕉是浆果、太空会长高、云像大象那么重等全都不要）；4) 不要标题、不要序号、不要引号、不要以"你知道吗"或"冷知识"开头、不要解释或 Markdown 格式。'
      },
      {
        role: 'user',
        content: avoidList.length
          ? `请给一条贴近生活、让人会心一笑的新冷知识，不要与以下最近出现过的内容重复或相似：\n${avoidList.map((x) => `- ${x}`).join('\n')}`
          : '请给我一条贴近生活、让人会心一笑的冷知识。'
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
