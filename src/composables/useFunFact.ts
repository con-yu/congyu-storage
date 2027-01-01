import { ref } from 'vue'
import { loadAiModels, requestOpenAiChatStream } from './useAiModels'

const CACHE_KEY = 'home_fun_fact_cache_v1'
const RECENT_KEY = 'home_fun_fact_recent_v1'
const RETRY_COOLDOWN = 30000

const cachedFact = (() => {
  try {
    const v = uni.getStorageSync(CACHE_KEY)
    return typeof v === 'string' && v ? v : ''
  } catch {
    return ''
  }
})()

// 是否显示整块冷知识横幅：无 AI 模型或请求失败时整块隐藏
export const funFactVisible = ref(false)
export const funFactLoading = ref(false)
export const funFactText = ref<string>('')

let launchedRefreshTriggered = false
let lastFailedAt = 0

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

function charLen(text: string): number {
  return Array.from(text || '').length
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

function hideFact() {
  funFactVisible.value = false
  funFactText.value = ''
}

async function startRefresh(): Promise<void> {
  if (funFactLoading.value) return

  const defaultModel = loadAiModels()[0]
  if (!defaultModel) {
    hideFact()
    return
  }

  const avoidList = [funFactText.value, cachedFact, ...getRecentList()]
    .filter(Boolean)
    .slice(0, 8)

  funFactLoading.value = true
  funFactVisible.value = true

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
    if (cleaned && charLen(cleaned) >= 10) {
      funFactText.value = cleaned
      rememberFact(cleaned)
      lastFailedAt = 0
      return
    }

    // 请求失败或内容无效：整块隐藏，不使用默认兜底
    lastFailedAt = Date.now()
    hideFact()
  } catch {
    funFactLoading.value = false
    lastFailedAt = Date.now()
    hideFact()
  }
}

// 手动点「换一条」刷新
export async function refreshFunFact(manual = false): Promise<void> {
  if (funFactLoading.value) return
  if (!loadAiModels()[0]) {
    hideFact()
    if (manual) {
      uni.showToast({
        title: '请先在「我的 → AI 模型接入」配置模型',
        icon: 'none',
        duration: 2200
      })
    }
    return
  }
  await startRefresh()
}

// 每次启动进入小程序自动刷新一次（若上次已成功生成过，先秒开显示上一条再流式替换）
export function refreshFunFactOnLaunch(): void {
  if (launchedRefreshTriggered) return
  launchedRefreshTriggered = true

  if (!loadAiModels()[0]) {
    hideFact()
    return
  }
  if (cachedFact && !funFactText.value) {
    funFactText.value = cachedFact
  }
  startRefresh().catch(() => {})
}

// 首页 onShow 调用：首次启动时触发启动刷新；若之前因无模型/失败而隐藏，配置模型后回到首页可自动重新生成
export function syncFunFactOnShow(): void {
  if (!launchedRefreshTriggered) {
    refreshFunFactOnLaunch()
    return
  }
  const model = loadAiModels()[0]
  if (!model) {
    hideFact()
    return
  }
  if (funFactVisible.value || funFactLoading.value) return
  if (Date.now() - lastFailedAt < RETRY_COOLDOWN) return
  startRefresh().catch(() => {})
}
