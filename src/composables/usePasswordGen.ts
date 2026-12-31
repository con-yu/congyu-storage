export type PasswordMode = 'random' | 'phrase'

export interface PasswordSettings {
  mode: PasswordMode
  length: number
  wordCount: number
  uppercase: boolean
  lowercase: boolean
  numbers: boolean
  symbolsEnabled: boolean
  symbols: string
  atLeastOne: boolean
  excludeAmbiguous: boolean
  noConsecutiveRepeat: boolean
  customExclude: string
  phraseSeparator: string
  phraseCapitalize: boolean
  autoClearClipboard: boolean
  recordHistory: boolean
}

export const DEFAULT_PASSWORD_SETTINGS: PasswordSettings = {
  mode: 'random',
  length: 20,
  wordCount: 4,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbolsEnabled: true,
  symbols: '!@#$%^&*()-_=+',
  atLeastOne: true,
  excludeAmbiguous: false,
  noConsecutiveRepeat: true,
  customExclude: '',
  phraseSeparator: '-',
  phraseCapitalize: false,
  autoClearClipboard: true,
  recordHistory: false
}

const UPPERCASE_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const LOWERCASE_POOL = 'abcdefghijklmnopqrstuvwxyz'
const DIGITS_POOL = '0123456789'
const AMBIGUOUS_CHARS = '0O1lI'
const SCRAMBLE_POOL = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%&*'

export const SYMBOL_PRESETS = [
  { key: 'daily', name: '日常通用', symbols: '!@#$%^&*()-_=+' },
  { key: 'full', name: '高强度全符号', symbols: '!@#$%^&*()-_=+[]{}:;,.?<>/~|' },
  { key: 'simple', name: '无括号引号', symbols: '!@#$%^&*_+-=?' }
]

// 离线常用英文单词库（约 300 个易拼写的具体名词/形容词），用于易记密码短语模式
const WORD_BANK = (
  'apple river cloud maple tiger ocean stone garden rocket sunset mountain coffee pencil window ' +
  'silver forest bridge lantern meadow falcon harbor planet velvet thunder copper ember orbit ' +
  'crystal willow breeze comet meadow canyon coral anchor compass timber meadow hazel quartz ' +
  'saffron cedar horizon valley island glacier meadow blossom summit prairie olive indigo amber ' +
  'sparrow raven otter panda koala badger salmon trout heron crane robin lynx moose bison deer ' +
  'horse sheep goat sheep camel llama zebra giraffe penguin dolphin whale seal turtle gecko lizard ' +
  'butterfly dragonfly beetle spider cricket ladybug honeybee firefly moth snail clam oyster pearl ' +
  'coral jade ruby emerald sapphire diamond topaz opal onyx garnet quartz obsidian granite marble ' +
  'pumpkin orange lemon lime mango peach plum cherry berry grape melon kiwi papaya coconut pineapple ' +
  'banana apricot fig date raisin walnut almond pecan cashew peanut hazelnut chestnut pistachio ' +
  'carrot radish turnip potato tomato cucumber pepper chili cabbage lettuce spinach broccoli kale ' +
  'celery asparagus zucchini eggplant mushroom garlic onion ginger turmeric cinnamon nutmeg clove ' +
  'vanilla cocoa coffee tea latte mocha espresso cappuccino muffin croissant bagel pancake waffle ' +
  'pretzel biscuit cookie cracker brownie cupcake pudding custard caramel toffee fudge nougat ' +
  'castle palace tower cottage cabin cottage lodge hut tent igloo cottage bungalow mansion chalet ' +
  'bicycle scooter motorcycle airplane helicopter balloon rocket submarine sailboat canoe kayak ' +
  'compass map telescope microscope camera lens binoculars lantern candle torch flashlight bulb ' +
  'hammer wrench screwdriver pliers drill saw ladder rope chain pulley lever gear spring bolt nut ' +
  'piano guitar violin cello flute trumpet drum harp banjo ukulele accordion harmonica clarinet ' +
  'saxophone trombone tuba xylophone marimba tambourine cymbals gong chime bell whistle horn organ ' +
  'castle kingdom empire republic island peninsula continent glacier volcano crater canyon ravine ' +
  'waterfall lagoon lagoon bay gulf cape cliff peak ridge valley meadow field pasture orchard grove'
).trim().split(/\s+/).filter((w, i, arr) => w.length >= 3 && arr.indexOf(w) === i)

export function loadPasswordSettings(): PasswordSettings {
  try {
    const saved = uni.getStorageSync('password_gen_settings_v1')
    if (saved && typeof saved === 'object') {
      return { ...DEFAULT_PASSWORD_SETTINGS, ...saved }
    }
  } catch {
    // 使用默认配置
  }
  return { ...DEFAULT_PASSWORD_SETTINGS }
}

export function savePasswordSettings(settings: PasswordSettings) {
  uni.setStorageSync('password_gen_settings_v1', { ...settings })
}

// 拒绝采样 + crypto.getRandomValues（可用时），保证整数均匀无模偏差
function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0
  const cryptoObj = (globalThis as any).crypto
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const range = 0x100000000
    const limit = Math.floor(range / maxExclusive) * maxExclusive
    const arr = new Uint32Array(1)
    let value = 0
    do {
      cryptoObj.getRandomValues(arr)
      value = arr[0]
    } while (value >= limit)
    return value % maxExclusive
  }
  return Math.floor(Math.random() * maxExclusive)
}

function dedupeAndFilter(raw: string, settings: PasswordSettings): string {
  const excludeSet = new Set<string>()
  for (const ch of settings.customExclude || '') excludeSet.add(ch)
  if (settings.excludeAmbiguous) {
    for (const ch of AMBIGUOUS_CHARS) excludeSet.add(ch)
  }
  const seen = new Set<string>()
  let result = ''
  for (const ch of raw) {
    if (excludeSet.has(ch) || seen.has(ch)) continue
    seen.add(ch)
    result += ch
  }
  return result
}

function randomCharFrom(pool: string): string {
  return pool.charAt(secureRandomInt(pool.length))
}

export function generatePassword(settings: PasswordSettings): string {
  if (settings.mode === 'phrase') {
    return generatePhrase(settings)
  }
  return generateRandomChars(settings)
}

function generatePhrase(settings: PasswordSettings): string {
  const count = Math.max(2, Math.min(6, Math.round(settings.wordCount) || 4))
  const words: string[] = []
  for (let i = 0; i < count; i++) {
    let word = WORD_BANK[secureRandomInt(WORD_BANK.length)]
    // 避免相邻重复单词
    let guard = 0
    while (words.length && word === words[words.length - 1] && guard < 20) {
      word = WORD_BANK[secureRandomInt(WORD_BANK.length)]
      guard++
    }
    if (settings.phraseCapitalize && word.length) {
      word = word.charAt(0).toUpperCase() + word.slice(1)
    }
    words.push(word)
  }

  const sep = settings.phraseSeparator
  if (settings.numbers) {
    const num = String(secureRandomInt(900) + 100)
    // 插入倒数第二个位置，读起来更自然，例如 maple-river-482-cloud
    const insertPos = Math.max(1, words.length - 1)
    words.splice(insertPos, 0, num)
  }
  return words.join(sep)
}

function generateRandomChars(settings: PasswordSettings): string {
  const pools: string[] = []
  if (settings.uppercase) {
    const p = dedupeAndFilter(UPPERCASE_POOL, settings)
    if (p) pools.push(p)
  }
  if (settings.lowercase) {
    const p = dedupeAndFilter(LOWERCASE_POOL, settings)
    if (p) pools.push(p)
  }
  if (settings.numbers) {
    const p = dedupeAndFilter(DIGITS_POOL, settings)
    if (p) pools.push(p)
  }
  if (settings.symbolsEnabled) {
    const p = dedupeAndFilter(settings.symbols || '', settings)
    if (p) pools.push(p)
  }

  const unionPool = dedupeAndFilter(pools.join(''), { ...settings, excludeAmbiguous: false, customExclude: '' })
  if (!unionPool) return ''

  const length = Math.max(4, Math.min(64, Math.round(settings.length) || 20))
  const chars: string[] = []

  if (settings.atLeastOne) {
    const requiredCount = Math.min(length, pools.length)
    for (let i = 0; i < requiredCount; i++) {
      chars.push(randomCharFrom(pools[i]))
    }
  }

  while (chars.length < length) {
    chars.push(randomCharFrom(unionPool))
  }

  // Fisher-Yates 洗牌，保证“每类至少一个”后位置依然均匀随机
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1)
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }

  // 从左到右消除连续重复：替换时不与前一个相同、也不与后一个相同，一遍即可收敛
  if (settings.noConsecutiveRepeat && unionPool.length > 1) {
    for (let i = 1; i < chars.length; i++) {
      if (chars[i] === chars[i - 1]) {
        const candidates: string[] = []
        for (let k = 0; k < unionPool.length; k++) {
          const c = unionPool.charAt(k)
          const next = i + 1 < chars.length ? chars[i + 1] : ''
          if (c !== chars[i - 1] && c !== next) candidates.push(c)
        }
        if (candidates.length) {
          chars[i] = randomCharFrom(candidates.join(''))
        }
      }
    }
  }

  return chars.join('')
}

export interface StrengthResult {
  bits: number
  level: string
  color: string
  percent: number
  tip: string
}

export function evaluatePasswordStrength(password: string, settings: PasswordSettings): StrengthResult {
  if (!password) {
    return { bits: 0, level: '未生成', color: '#94a3b8', percent: 0, tip: '' }
  }

  let bits = 0
  if (settings.mode === 'phrase') {
    const wordEntropy = Math.log2(WORD_BANK.length) * Math.max(2, Math.min(6, settings.wordCount))
    bits = wordEntropy + (settings.numbers ? Math.log2(900) : 0)
  } else {
    const poolParts = [
      settings.uppercase ? UPPERCASE_POOL : '',
      settings.lowercase ? LOWERCASE_POOL : '',
      settings.numbers ? DIGITS_POOL : '',
      settings.symbolsEnabled ? settings.symbols : ''
    ].join('')
    const effectivePool = dedupeAndFilter(poolParts, settings)
    const size = Math.max(1, effectivePool.length)
    bits = password.length * Math.log2(size)
  }

  let level = '弱'
  let color = '#ef4444'
  let tip = '较容易被穷举破解，建议增加长度或字符类型'
  if (bits >= 85) {
    level = '极强'
    color = '#10b981'
    tip = '高强度密码，适合重要账户使用'
  } else if (bits >= 60) {
    level = '强'
    color = '#38bdf8'
    tip = '强度良好，日常使用足够安全'
  } else if (bits >= 40) {
    level = '中等'
    color = '#f59e0b'
    tip = '一般强度，敏感账户建议提升到 60 bits 以上'
  }

  const percent = Math.min(100, Math.max(8, Math.round((bits / 120) * 100)))
  return { bits: Math.round(bits * 10) / 10, level, color, percent, tip }
}

// ---------------- 生成历史（默认关闭记录） ----------------

export interface PasswordHistoryItem {
  id: string
  value: string
  createdAt: number
}

const HISTORY_STORAGE_KEY = 'password_gen_history_v1'

export function loadPasswordHistory(): PasswordHistoryItem[] {
  try {
    const raw = uni.getStorageSync(HISTORY_STORAGE_KEY)
    if (!Array.isArray(raw)) return []
    return raw.filter((item) => item && typeof item.value === 'string').slice(0, 20)
  } catch {
    return []
  }
}

export function recordPasswordHistory(values: string[]) {
  const valid = values.filter(Boolean)
  if (!valid.length) return
  let list = loadPasswordHistory()
  for (const value of valid) {
    list = list.filter((item) => item.value !== value)
    list.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      value,
      createdAt: Date.now()
    })
  }
  list = list.slice(0, 20)
  uni.setStorageSync(HISTORY_STORAGE_KEY, list)
}

export function clearPasswordHistory() {
  uni.removeStorageSync(HISTORY_STORAGE_KEY)
}

// ---------------- 复制与定时清空剪贴板 ----------------

let clipboardTimer: ReturnType<typeof setTimeout> | null = null

export function copyPasswordText(text: string, autoClear: boolean, onDone?: () => void) {
  if (!text) return
  if (clipboardTimer) {
    clearTimeout(clipboardTimer)
    clipboardTimer = null
  }

  uni.setClipboardData({
    data: text,
    showToast: false,
    success: () => {
      uni.showToast({
        title: autoClear ? '已复制，60 秒后自动清空剪贴板' : '密码已复制',
        icon: 'none',
        duration: 2000
      })
      onDone?.()

      if (autoClear) {
        clipboardTimer = setTimeout(() => {
          clipboardTimer = null
          // 仅当剪贴板仍是该密码时才清空，不误清用户后来复制的内容
          uni.getClipboardData({
            success: (res) => {
              if (res.data === text) {
                uni.setClipboardData({ data: '', showToast: false })
              }
            }
          })
        }, 60000)
      }
    }
  })
}

// 供老虎机滚动动效使用的随机占位字符
export function randomScrambleChar(): string {
  return randomCharFrom(SCRAMBLE_POOL)
}
