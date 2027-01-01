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
  return Array.from(s).slice(0, 60).join('')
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
          '你是一位极简风格的冷知识播报员。请输出 1 条贴近生活的冷知识，用干脆利落的事实陈述句说完就收尾，参考这种腔调："人一生大约要排出 40 吨粪便"。要求：1) 只陈述事实本身，一句话说完就结束，长度控制在 15~35 个汉字左右，越精炼越好；2) 可以有具体数字、名称或日常场景细节，直白有信息量；3) 必须是纯陈述句，不要任何评价、感叹、调侃、抖机灵、道理总结或反问（禁止"原来如此""真神奇""太有意思了""是不是很惊讶""没想到吧"之类的评价和互动）；4) 题材贴近日常生活：吃喝（食物、饮料、厨房、超市）、穿戴出行（口袋、衣服、通勤）、家居电器（空调、微波炉、电梯、保温杯、镜子）、身体小现象（切洋葱流泪、苹果变褐、打哈欠、骨头响）、常见物品的设计原因、日常俗语习惯来历、常见小动物日常等；不要深海、宇宙、核废料、考古遗址等冷僻宏大题材，不要被说烂的（章鱼三个心脏、蜂蜜不会变质、长颈鹿舌头是蓝色、打喷嚏时速160公里、香蕉是浆果、太空会长高、云像大象那么重等）；5) 不要标题、不要序号、不要引号、不要以"你知道吗"或"冷知识"开头、不要解释或 Markdown 格式。'
      },
      {
        role: 'user',
        content: avoidList.length
          ? `请给一条全新的简短事实型生活冷知识，不要与以下最近出现过的内容重复或相似：\n${avoidList.map((x) => `- ${x}`).join('\n')}`
          : '请给我一条简短、像事实陈述句一样直接的生活冷知识。'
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
    if (cleaned && charLen(cleaned) >= 8) {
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
