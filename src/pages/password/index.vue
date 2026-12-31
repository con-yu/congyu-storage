<template>
  <wd-config-provider>
    <view class="page">
      <!-- 保险柜仪表盘密码屏 -->
      <view class="vault-card" hover-class="vault-hover" @click="copyMain">
        <view class="vault-head">
          <view class="mode-badge">
            <wd-icon name="lock" size="24rpx" color="#ffffff" />
            <text class="mode-badge-text">{{ settings.mode === 'random' ? '随机密码' : '易记短语' }}</text>
          </view>
          <text class="length-badge">
            {{ settings.mode === 'random' ? `${targetPassword.length} 位` : `${settings.wordCount} 词` }}
          </text>
        </view>

        <view class="pwd-screen">
          <view v-if="!displayPassword" class="pwd-empty">请至少开启一种字符类型</view>
          <view v-else class="pwd-chars">
            <text
              v-for="(ch, idx) in displayChars"
              :key="idx"
              class="pwd-char"
              :class="charClass(ch)"
            >{{ ch }}</text>
          </view>
        </view>

        <view class="legend-row">
          <view class="legend-item"><view class="legend-dot dot-upper"></view><text class="legend-text">大写</text></view>
          <view class="legend-item"><view class="legend-dot dot-lower"></view><text class="legend-text">小写</text></view>
          <view class="legend-item"><view class="legend-dot dot-digit"></view><text class="legend-text">数字</text></view>
          <view class="legend-item"><view class="legend-dot dot-symbol"></view><text class="legend-text">符号</text></view>
          <text class="tap-tip">点屏幕复制</text>
        </view>

        <view class="strength-box">
          <view class="strength-head">
            <text class="strength-title">强度 · {{ strength.level }}</text>
            <text class="strength-bits" :style="{ color: strength.color }">{{ strength.bits }} bits</text>
          </view>
          <view class="strength-track">
            <view
              class="strength-fill"
              :style="{ width: strength.percent + '%', backgroundColor: strength.color }"
            ></view>
          </view>
          <text class="strength-tip">{{ strength.tip }}</text>
        </view>
      </view>

      <!-- 主操作按钮 -->
      <view class="action-row">
        <view class="btn-refresh" hover-class="btn-hover" @click="regenerateWithAnim">
          <view class="icon-wrap" :class="{ 'spin-once': spinning }">
            <wd-icon name="refresh" size="32rpx" color="var(--wot-primary-6)" />
          </view>
          <text class="btn-refresh-text">换一组</text>
        </view>
        <view class="btn-copy" hover-class="btn-copy-hover" @click="copyMain">
          <wd-icon name="copy" size="30rpx" color="#ffffff" />
          <text class="btn-copy-text">一键复制</text>
        </view>
      </view>

      <!-- 生成模式切换 -->
      <view class="mode-tabs">
        <view
          class="mode-tab"
          :class="{ 'mode-tab-active': settings.mode === 'random' }"
          @click="switchMode('random')"
        >
          随机字符密码
        </view>
        <view
          class="mode-tab"
          :class="{ 'mode-tab-active': settings.mode === 'phrase' }"
          @click="switchMode('phrase')"
        >
          易记密码短语
        </view>
      </view>

      <!-- 随机模式专属配置 -->
      <template v-if="settings.mode === 'random'">
        <view class="section-card">
          <view class="card-head">
            <text class="section-title">密码长度</text>
            <view class="num-box">
              <input
                class="num-input"
                type="number"
                :value="settings.length"
                @input="onLengthInput"
                @blur="normalizeLength"
              />
              <text class="num-unit">位</text>
            </view>
          </view>
          <slider
            class="range-slider"
            :value="settings.length"
            :min="4"
            :max="64"
            :active-color="currentTheme.color"
            background-color="#eef0f4"
            block-color="#ffffff"
            :block-size="20"
            @changing="onLengthSlide"
            @change="onLengthSlide"
          />
          <view class="range-marks"><text>4</text><text>64</text></view>
        </view>

        <view class="section-card">
          <text class="section-title">字符类型</text>
          <view class="switch-row">
            <view class="switch-info">
              <text class="switch-label">大写字母</text>
              <text class="switch-sub">A B C D …</text>
            </view>
            <wd-switch v-model="settings.uppercase" />
          </view>
          <view class="switch-row">
            <view class="switch-info">
              <text class="switch-label">小写字母</text>
              <text class="switch-sub">a b c d …</text>
            </view>
            <wd-switch v-model="settings.lowercase" />
          </view>
          <view class="switch-row">
            <view class="switch-info">
              <text class="switch-label">数字</text>
              <text class="switch-sub">0 1 2 3 …</text>
            </view>
            <wd-switch v-model="settings.numbers" />
          </view>
          <view class="switch-row">
            <view class="switch-info">
              <text class="switch-label">特殊符号</text>
              <text class="switch-sub">{{ settings.symbols.slice(0, 6) || '未设置符号' }}</text>
            </view>
            <wd-switch v-model="settings.symbolsEnabled" />
          </view>
          <view class="switch-row sub-rule">
            <text class="switch-label small-label">每类字符至少包含 1 个</text>
            <wd-switch v-model="settings.atLeastOne" />
          </view>
        </view>

        <view v-if="settings.symbolsEnabled" class="section-card">
          <view class="card-head">
            <text class="section-title">特殊符号池</text>
            <text class="count-text">去重后 {{ uniqueSymbolCount }} 种</text>
          </view>
          <view class="chip-row">
            <view
              v-for="item in SYMBOL_PRESETS"
              :key="item.key"
              class="chip"
              :class="{ 'chip-active': settings.symbols === item.symbols }"
              @click="applySymbolPreset(item.symbols)"
            >
              {{ item.name }}
            </view>
          </view>
          <view class="input-box">
            <input
              v-model="settings.symbols"
              class="text-input mono"
              type="text"
              placeholder="自定义符号，例如 !@#$%^&*"
              placeholder-class="input-placeholder"
            />
          </view>
          <text class="field-note">可直接增删符号自定义字符池，重复符号自动去重</text>
        </view>
      </template>

      <!-- 易记短语专属配置 -->
      <template v-else>
        <view class="section-card">
          <view class="card-head">
            <text class="section-title">单词数量</text>
            <text class="count-highlight">{{ settings.wordCount }} 个单词</text>
          </view>
          <slider
            class="range-slider"
            :value="settings.wordCount"
            :min="2"
            :max="6"
            :active-color="currentTheme.color"
            background-color="#eef0f4"
            block-color="#ffffff"
            :block-size="20"
            @changing="onWordCountSlide"
            @change="onWordCountSlide"
          />
          <view class="range-marks"><text>2 词</text><text>6 词</text></view>

          <view class="divider"></view>

          <view class="switch-row">
            <view class="switch-info">
              <text class="switch-label">在单词间插入三位数字</text>
              <text class="switch-sub">例如 maple-river-482-cloud</text>
            </view>
            <wd-switch v-model="settings.numbers" />
          </view>
          <view class="switch-row">
            <view class="switch-info">
              <text class="switch-label">单词首字母大写</text>
              <text class="switch-sub">例如 Maple-River-Cloud</text>
            </view>
            <wd-switch v-model="settings.phraseCapitalize" />
          </view>

          <view class="sep-section">
            <text class="switch-label">连接分隔符</text>
            <view class="chip-row">
              <view
                v-for="item in SEPARATOR_OPTIONS"
                :key="item.label"
                class="chip"
                :class="{ 'chip-active': settings.phraseSeparator === item.value }"
                @click="settings.phraseSeparator = item.value"
              >
                {{ item.label }}
              </view>
            </view>
          </view>
        </view>
      </template>

      <!-- 高级规则（随机模式） -->
      <view v-if="settings.mode === 'random'" class="section-card">
        <text class="section-title">高级规则</text>
        <view class="switch-row">
          <view class="switch-info">
            <text class="switch-label">排除易混淆字符</text>
            <text class="switch-sub">排除 0 / O / o、1 / l / I，手写抄写不易看错</text>
          </view>
          <wd-switch v-model="settings.excludeAmbiguous" />
        </view>
        <view class="switch-row">
          <view class="switch-info">
            <text class="switch-label">避免连续重复字符</text>
            <text class="switch-sub">不出现相邻的两个相同字符，如 aa、11</text>
          </view>
          <wd-switch v-model="settings.noConsecutiveRepeat" />
        </view>
        <view class="custom-exclude-box">
          <text class="switch-label small-label">自定义排除字符</text>
          <view class="input-box compact">
            <input
              v-model="settings.customExclude"
              class="text-input mono"
              type="text"
              placeholder="额外排除任何字符，如 #O1"
              placeholder-class="input-placeholder"
            />
          </view>
        </view>
      </view>

      <!-- 批量候选 5 条 -->
      <view class="section-card">
        <view class="card-head">
          <text class="section-title">批量候选（5 条）</text>
          <view class="batch-refresh" @click="refreshBatch">
            <wd-icon name="circular" size="26rpx" color="var(--wot-primary-6)" />
            <text class="batch-refresh-text">换一批</text>
          </view>
        </view>
        <view class="batch-list">
          <view
            v-for="(item, idx) in batchList"
            :key="idx"
            class="batch-row"
            hover-class="batch-row-hover"
            @click="copyText(item)"
          >
            <text class="batch-pwd">{{ item }}</text>
            <view class="batch-copy-btn">复制</view>
          </view>
        </view>
      </view>

      <!-- 安全与隐私 -->
      <view class="section-card">
        <view class="card-head">
          <text class="section-title">安全与隐私</text>
          <wd-icon name="safe" size="32rpx" color="var(--wot-primary-6)" />
        </view>
        <view class="switch-row">
          <view class="switch-info">
            <text class="switch-label">60 秒后自动清空剪贴板</text>
            <text class="switch-sub">到期时若剪贴板仍是该密码才清空，不打扰后续复制</text>
          </view>
          <wd-switch v-model="settings.autoClearClipboard" />
        </view>
        <view class="switch-row">
          <view class="switch-info">
            <text class="switch-label">在本机记录复制历史</text>
            <text class="switch-sub">默认关闭；开启后仅记录你主动复制过的密码</text>
          </view>
          <wd-switch :model-value="settings.recordHistory" @update:model-value="onToggleHistory" />
        </view>
      </view>

      <!-- 历史记录 -->
      <view v-if="settings.recordHistory" class="section-card">
        <view class="card-head">
          <text class="section-title">本机复制历史（{{ historyList.length }}/20）</text>
          <text class="clear-text" @click="confirmClearHistory">清空</text>
        </view>
        <view v-if="historyList.length" class="batch-list">
          <view
            v-for="item in historyList"
            :key="item.id"
            class="batch-row"
            hover-class="batch-row-hover"
            @click="copyText(item.value)"
          >
            <view class="history-left">
              <text class="batch-pwd">{{ item.value }}</text>
              <text class="history-time">{{ formatHistoryTime(item.createdAt) }}</text>
            </view>
            <view class="batch-copy-btn">复制</view>
          </view>
        </view>
        <text v-else class="field-note empty-history">还没有记录，复制密码后会自动出现在这里</text>
      </view>

      <wd-toast />
    </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useTheme } from '../../composables/useTheme'
import {
  SYMBOL_PRESETS,
  clearPasswordHistory,
  copyPasswordText,
  evaluatePasswordStrength,
  generatePassword,
  loadPasswordHistory,
  loadPasswordSettings,
  randomScrambleChar,
  recordPasswordHistory,
  savePasswordSettings,
  type PasswordMode,
  type PasswordSettings
} from '../../composables/usePasswordGen'

const { themeVars, currentTheme } = useTheme()
useConfigProvider({ themeVars })

const settings = reactive<PasswordSettings>(loadPasswordSettings())
const targetPassword = ref('')
const displayPassword = ref('')
const batchList = ref<string[]>([])
const historyList = ref(loadPasswordHistory())
const spinning = ref(false)

const SEPARATOR_OPTIONS = [
  { label: '连字符 -', value: '-' },
  { label: '点号 .', value: '.' },
  { label: '下划线 _', value: '_' },
  { label: '无分隔', value: '' }
]

let animTimer: ReturnType<typeof setInterval> | null = null
let regenerateTimer: ReturnType<typeof setTimeout> | null = null

onLoad(() => {
  generateNow(true)
})

onUnload(() => {
  if (animTimer) clearInterval(animTimer)
  if (regenerateTimer) clearTimeout(regenerateTimer)
  // 注意：剪贴板 60 秒自动清空定时器刻意不在这里清除，离开页面后仍能保护密码
})

// 配置变更自动持久化并防抖重新生成（不播放老虎机动画，避免拖滑块时眼花缭乱）
watch(
  settings,
  () => {
    savePasswordSettings({ ...settings })
    if (regenerateTimer) clearTimeout(regenerateTimer)
    regenerateTimer = setTimeout(() => {
      generateNow(false)
      refreshBatch()
    }, 140)
  },
  { deep: true }
)

const displayChars = computed(() => displayPassword.value.split(''))
const strength = computed(() => evaluatePasswordStrength(targetPassword.value, { ...settings }))

const uniqueSymbolCount = computed(() => Array.from(new Set(settings.symbols.split(''))).length)

const charClass = (ch: string) => {
  if (ch >= 'A' && ch <= 'Z') return 'char-upper'
  if (ch >= 'a' && ch <= 'z') return 'char-lower'
  if (ch >= '0' && ch <= '9') return 'char-digit'
  return 'char-symbol'
}

const generateNow = (withAnim: boolean) => {
  const pwd = generatePassword({ ...settings })
  targetPassword.value = pwd
  if (animTimer) {
    clearInterval(animTimer)
    animTimer = null
  }

  if (!pwd) {
    displayPassword.value = ''
    return
  }

  if (!withAnim) {
    displayPassword.value = pwd
    return
  }

  const duration = 460
  const intervalMs = 38
  const start = Date.now()

  animTimer = setInterval(() => {
    const progress = (Date.now() - start) / duration
    if (progress >= 1) {
      if (animTimer) clearInterval(animTimer)
      animTimer = null
      displayPassword.value = pwd
      return
    }
    // 左侧字符先定格、右侧仍在滚动，形成老虎机逐字锁定效果
    const lockedCount = Math.floor(pwd.length * Math.pow(progress, 0.72))
    let next = pwd.slice(0, lockedCount)
    for (let i = lockedCount; i < pwd.length; i++) {
      next += randomScrambleChar()
    }
    displayPassword.value = next
  }, intervalMs)
}

const regenerateWithAnim = () => {
  if (!generatePassword({ ...settings })) {
    generateNow(true)
    return
  }
  generateNow(true)
  spinning.value = true
  setTimeout(() => {
    spinning.value = false
  }, 480)
  refreshBatch()
}

const refreshBatch = () => {
  const list: string[] = []
  for (let i = 0; i < 5; i++) {
    const item = generatePassword({ ...settings })
    if (item) list.push(item)
  }
  batchList.value = list
}

const switchMode = (mode: PasswordMode) => {
  settings.mode = mode
  generateNow(true)
  refreshBatch()
}

const applySymbolPreset = (symbols: string) => {
  settings.symbols = symbols
}

const onLengthInput = (e: any) => {
  const val = Number(e.detail.value)
  if (Number.isFinite(val) && val >= 4 && val <= 64) {
    settings.length = Math.round(val)
  }
}

const normalizeLength = () => {
  const num = Math.round(Number(settings.length))
  settings.length = Number.isFinite(num) ? Math.max(4, Math.min(64, num)) : 20
}

const onLengthSlide = (e: any) => {
  settings.length = Number(e.detail.value)
}

const onWordCountSlide = (e: any) => {
  settings.wordCount = Number(e.detail.value)
}

const copyMain = () => {
  copyText(targetPassword.value)
}

const copyText = (text: string) => {
  copyPasswordText(text, settings.autoClearClipboard, () => {
    if (settings.recordHistory) {
      recordPasswordHistory([text])
      historyList.value = loadPasswordHistory()
    }
  })
}

const onToggleHistory = (val: boolean) => {
  settings.recordHistory = val
  if (!val) {
    // 关闭记录时同步清除已保存历史，保护隐私
    clearPasswordHistory()
    historyList.value = []
  }
}

const confirmClearHistory = () => {
  if (!historyList.value.length) return
  uni.showModal({
    title: '清空历史记录？',
    content: '确定清空保存在本机的全部密码复制记录吗？',
    confirmColor: '#ef4444',
    success: ({ confirm }) => {
      if (!confirm) return
      clearPasswordHistory()
      historyList.value = []
    }
  })
}

const formatHistoryTime = (ts: number) => {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 24rpx 24rpx 80rpx;
  box-sizing: border-box;
}

.vault-card {
  padding: 30rpx 28rpx 28rpx;
  border-radius: 28rpx;
  background: linear-gradient(160deg, #182235 0%, #101827 100%);
  box-shadow: 0 16rpx 36rpx rgba(16, 24, 39, 0.22);
  transition: transform 0.2s ease;
}

.vault-hover {
  transform: scale(0.99);
}

.vault-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.mode-badge {
  display: flex;
  align-items: center;
  padding: 6rpx 18rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.1);
}

.mode-badge-text {
  margin-left: 8rpx;
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.9);
}

.length-badge {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.65);
}

.pwd-screen {
  min-height: 168rpx;
  margin-top: 24rpx;
  padding: 28rpx 24rpx;
  border-radius: 18rpx;
  background-color: rgba(6, 12, 24, 0.55);
  box-sizing: border-box;
  display: flex;
  align-items: center;
}

.pwd-empty {
  font-size: 26rpx;
  color: #fca5a5;
}

.pwd-chars {
  display: flex;
  flex-wrap: wrap;
  line-height: 1.5;
}

.pwd-char {
  font-family: 'Courier New', monospace;
  font-size: 38rpx;
  font-weight: 700;
}

.char-upper {
  color: #38bdf8;
}

.char-lower {
  color: #f1f5f9;
}

.char-digit {
  color: #34d399;
}

.char-symbol {
  color: #fbbf24;
}

.legend-row {
  display: flex;
  align-items: center;
  margin-top: 20rpx;
}

.legend-item {
  display: flex;
  align-items: center;
  margin-right: 22rpx;
}

.legend-dot {
  width: 14rpx;
  height: 14rpx;
  margin-right: 8rpx;
  border-radius: 50%;
}

.dot-upper {
  background-color: #38bdf8;
}

.dot-lower {
  background-color: #f1f5f9;
}

.dot-digit {
  background-color: #34d399;
}

.dot-symbol {
  background-color: #fbbf24;
}

.legend-text {
  font-size: 21rpx;
  color: rgba(255, 255, 255, 0.65);
}

.tap-tip {
  margin-left: auto;
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.4);
}

.strength-box {
  margin-top: 26rpx;
}

.strength-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.strength-title {
  font-size: 25rpx;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.92);
}

.strength-bits {
  font-size: 25rpx;
  font-weight: 700;
}

.strength-track {
  height: 12rpx;
  margin-top: 14rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}

.strength-fill {
  height: 100%;
  border-radius: 999rpx;
  transition: width 0.35s ease, background-color 0.35s ease;
}

.strength-tip {
  display: block;
  margin-top: 12rpx;
  font-size: 21rpx;
  color: rgba(255, 255, 255, 0.55);
}

.action-row {
  display: flex;
  gap: 20rpx;
  margin-top: 26rpx;
}

.btn-refresh {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 92rpx;
  border-radius: 20rpx;
  background-color: #ffffff;
  border: 2rpx solid var(--wot-primary-4);
  box-sizing: border-box;
}

.btn-refresh-text {
  margin-left: 12rpx;
  font-size: 29rpx;
  font-weight: 600;
  color: var(--wot-primary-6);
}

.icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
}

.spin-once {
  animation: btnSpin 0.48s ease;
}

@keyframes btnSpin {
  to {
    transform: rotate(360deg);
  }
}

.btn-copy {
  flex: 1.4;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 92rpx;
  border-radius: 20rpx;
  background-color: var(--wot-primary-6);
  box-shadow: 0 10rpx 24rpx rgba(15, 23, 42, 0.1);
}

.btn-copy-hover {
  background-color: var(--wot-primary-7);
}

.btn-copy-text {
  margin-left: 12rpx;
  font-size: 29rpx;
  font-weight: 600;
  color: #ffffff;
}

.btn-hover {
  opacity: 0.85;
}

.mode-tabs {
  display: flex;
  margin-top: 30rpx;
  padding: 8rpx;
  border-radius: 20rpx;
  background-color: #e9edf3;
}

.mode-tab {
  flex: 1;
  text-align: center;
  padding: 16rpx 0;
  font-size: 26rpx;
  font-weight: 500;
  color: #64748b;
  border-radius: 14rpx;
  transition: all 0.2s ease;
}

.mode-tab-active {
  color: #ffffff;
  font-weight: 600;
  background-color: var(--wot-primary-6);
  box-shadow: 0 4rpx 12rpx rgba(15, 23, 42, 0.1);
}

.section-card {
  margin-top: 24rpx;
  padding: 28rpx 30rpx;
  background-color: #ffffff;
  border-radius: 24rpx;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.section-title {
  font-size: 29rpx;
  font-weight: 600;
  color: #1f2937;
}

.num-box {
  display: flex;
  align-items: center;
  padding: 6rpx 16rpx;
  background-color: #f6f7f9;
  border-radius: 12rpx;
}

.num-input {
  width: 64rpx;
  text-align: center;
  font-size: 28rpx;
  font-weight: 700;
  color: var(--wot-primary-6);
}

.num-unit {
  font-size: 22rpx;
  color: #6b7280;
}

.range-slider {
  margin: 22rpx 0 6rpx;
}

.range-marks {
  display: flex;
  justify-content: space-between;
  font-size: 21rpx;
  color: #9ca3af;
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22rpx 0 0;
  margin-top: 18rpx;
  border-top: 2rpx solid #f5f6f8;
}

.section-title + .switch-row {
  border-top: none;
}

.switch-info {
  flex: 1;
  padding-right: 20rpx;
  display: flex;
  flex-direction: column;
}

.switch-label {
  font-size: 27rpx;
  font-weight: 500;
  color: #1f2937;
}

.small-label {
  font-size: 25rpx;
}

.switch-sub {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #9ca3af;
}

.sub-rule {
  padding: 18rpx 20rpx;
  margin-top: 22rpx;
  border-top: none;
  background-color: #f8fafc;
  border-radius: 16rpx;
}

.count-text {
  font-size: 23rpx;
  color: #9ca3af;
}

.count-highlight {
  font-size: 25rpx;
  font-weight: 600;
  color: var(--wot-primary-6);
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-top: 22rpx;
}

.chip {
  padding: 10rpx 24rpx;
  font-size: 23rpx;
  color: #6b7280;
  background-color: #f6f7f9;
  border: 2rpx solid transparent;
  border-radius: 999rpx;
}

.chip-active {
  color: var(--wot-primary-6);
  font-weight: 600;
  background-color: var(--wot-primary-1);
  border-color: var(--wot-primary-4);
}

.input-box {
  margin-top: 22rpx;
  padding: 0 22rpx;
  height: 80rpx;
  border: 2rpx solid #e5e7eb;
  border-radius: 14rpx;
  background-color: #f9fafb;
  display: flex;
  align-items: center;
}

.input-box.compact {
  margin-top: 14rpx;
}

.text-input {
  flex: 1;
  font-size: 26rpx;
  color: #1f2937;
}

.mono {
  font-family: 'Courier New', monospace;
}

.input-placeholder {
  color: #9ca3af;
  font-size: 24rpx;
}

.field-note {
  display: block;
  margin-top: 12rpx;
  font-size: 21rpx;
  color: #9ca3af;
}

.divider {
  height: 2rpx;
  margin: 24rpx 0 4rpx;
  background-color: #f3f4f6;
}

.sep-section {
  margin-top: 24rpx;
  padding-top: 22rpx;
  border-top: 2rpx solid #f5f6f8;
}

.custom-exclude-box {
  margin-top: 24rpx;
}

.batch-refresh {
  display: flex;
  align-items: center;
  padding: 4rpx 0;
}

.batch-refresh-text {
  margin-left: 8rpx;
  font-size: 24rpx;
  color: var(--wot-primary-6);
}

.batch-list {
  margin-top: 16rpx;
}

.batch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 0;
  border-bottom: 2rpx solid #f5f6f8;
}

.batch-row:last-child {
  border-bottom: none;
}

.batch-row-hover {
  opacity: 0.75;
}

.batch-pwd {
  flex: 1;
  font-family: 'Courier New', monospace;
  font-size: 26rpx;
  color: #1f2937;
  word-break: break-all;
  padding-right: 16rpx;
}

.batch-copy-btn {
  flex-shrink: 0;
  padding: 8rpx 22rpx;
  font-size: 22rpx;
  font-weight: 500;
  color: var(--wot-primary-6);
  background-color: var(--wot-primary-1);
  border-radius: 999rpx;
}

.clear-text {
  font-size: 24rpx;
  color: #ef4444;
}

.history-left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding-right: 16rpx;
}

.history-left .batch-pwd {
  padding-right: 0;
}

.history-time {
  margin-top: 6rpx;
  font-size: 20rpx;
  color: #9ca3af;
}

.empty-history {
  margin-top: 20rpx;
}
</style>
