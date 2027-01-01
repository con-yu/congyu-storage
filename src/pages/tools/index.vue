<template>
  <wd-config-provider>
  <view class="page">
    <view class="banner">
      <view class="banner-circle banner-circle-lg"></view>
      <view class="banner-circle banner-circle-sm"></view>

      <view class="banner-head">
        <view class="banner-label">
          <wd-icon name="bulb" size="32rpx" color="#ffffff" />
          <text class="banner-label-text">冷知识</text>
          <view class="banner-ai-badge">{{ funFactSource === 'ai' ? 'AI 生成' : '精选知识' }}</view>
        </view>
        <view
          class="banner-refresh"
          :class="{ 'banner-refresh-disabled': funFactLoading }"
          hover-class="banner-refresh-hover"
          @click="onRefreshFact"
        >
          <view class="refresh-spin-wrap" :class="{ 'icon-spin': funFactLoading }">
            <wd-icon name="refresh" size="24rpx" color="#ffffff" />
          </view>
          <text class="banner-refresh-text">{{ funFactLoading ? '生成中' : '换一条' }}</text>
        </view>
      </view>

      <text
        class="banner-fact"
        :class="{ 'banner-fact-thinking': funFactLoading && !funFactText }"
      >{{ funFactLoading ? (funFactText || 'AI 正在构思冷知识…') : funFactText }}<text
          v-if="funFactLoading && funFactText"
          class="stream-cursor"
        >▍</text></text>

      <view class="banner-foot">
        <text class="banner-foot-text">{{ funFactSource === 'ai' ? '每次进入小程序为你更新一条' : '内置精选冷知识 · 接入 AI 可实时生成' }}</text>
      </view>
    </view>

    <view class="search-wrap">
      <wd-search
        v-model="keyword"
        placeholder="搜索工具"
        hide-cancel
        variant="filled"
        custom-style="padding: 0; background: transparent;"
      />
    </view>

    <view class="section-header">
      <text class="section-title">{{ keyword ? '搜索结果' : '全部工具' }}</text>
      <text class="section-count">{{ filteredTools.length }} 个</text>
    </view>

    <view v-if="filteredTools.length" class="tool-grid">
      <view
        v-for="item in filteredTools"
        :key="item.name"
        class="tool-card"
        hover-class="tool-card-hover"
        @click="onToolClick(item)"
      >
        <view class="tool-icon" :style="{ backgroundColor: item.bgColor }">
          <wd-icon :name="item.icon" size="52rpx" :color="item.color" />
        </view>
        <text class="tool-name">{{ item.name }}</text>
        <text class="tool-desc">{{ item.desc }}</text>
      </view>
    </view>

    <view v-else class="empty">
      <wd-icon name="search-line" size="72rpx" color="#c4c4c4" />
      <text class="empty-text">没有找到相关工具</text>
    </view>

  </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useTheme } from '../../composables/useTheme'
import {
  funFactLoading,
  funFactSource,
  funFactText,
  refreshFunFact,
  refreshFunFactOnLaunch
} from '../../composables/useFunFact'

const { themeVars, applyTabBar } = useTheme()
useConfigProvider({ themeVars })

onShow(() => {
  applyTabBar()
  // 进入小程序时自动刷新一条冷知识（同一次会话只自动触发一次）
  refreshFunFactOnLaunch()
})

const onRefreshFact = () => {
  if (funFactLoading.value) return
  refreshFunFact(true).catch(() => {})
}

interface ToolItem {
  name: string
  desc: string
  icon: string
  color: string
  bgColor: string
  path: string
}

const keyword = ref('')

// 仅展示已上线、可直接跳转的工具，后续新工具完成后在此追加
const tools: ToolItem[] = [
  {
    name: '便签笔记',
    desc: '随手记录文字与日常',
    icon: 'edit',
    color: '#0d9488',
    bgColor: '#e6f7f5',
    path: '/pages/lab/index'
  },
  {
    name: '密码生成',
    desc: '随机/短语密码',
    icon: 'lock',
    color: '#ea580c',
    bgColor: '#fff0e8',
    path: '/pages/password/index'
  },
  {
    name: 'Chorus 直播',
    desc: '大厅与实时弹幕',
    icon: 'mic',
    color: '#7c3aed',
    bgColor: '#f1ebff',
    path: '/pages/chorus/hall'
  }
]

const filteredTools = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return tools
  return tools.filter(
    (item) => item.name.toLowerCase().includes(kw) || item.desc.toLowerCase().includes(kw)
  )
})

const onToolClick = (item: ToolItem) => {
  uni.navigateTo({ url: item.path })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 24rpx 24rpx 40rpx;
  box-sizing: border-box;
}

.banner {
  position: relative;
  overflow: hidden;
  min-height: 230rpx;
  padding: 30rpx 32rpx 28rpx;
  border-radius: 24rpx;
  background: linear-gradient(135deg, var(--wot-primary-6) 0%, var(--wot-primary-5) 100%);
  box-shadow: 0 12rpx 28rpx rgba(15, 23, 42, 0.08);
  box-sizing: border-box;
}

.banner-head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.banner-label {
  display: flex;
  align-items: center;
}

.banner-label-text {
  margin-left: 10rpx;
  font-size: 26rpx;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.95);
  letter-spacing: 2rpx;
}

.banner-ai-badge {
  margin-left: 14rpx;
  padding: 3rpx 14rpx;
  font-size: 19rpx;
  font-weight: 600;
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.22);
  border-radius: 999rpx;
}

.banner-refresh {
  display: flex;
  align-items: center;
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.2);
}

.banner-refresh-hover {
  opacity: 0.8;
}

.banner-refresh-disabled {
  opacity: 0.82;
}

.banner-refresh-text {
  margin-left: 8rpx;
  font-size: 23rpx;
  color: #ffffff;
}

.refresh-spin-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
}

.icon-spin {
  animation: iconSpin 1.1s linear infinite;
}

@keyframes iconSpin {
  to {
    transform: rotate(360deg);
  }
}

.banner-fact {
  position: relative;
  display: block;
  margin-top: 22rpx;
  min-height: 88rpx;
  font-size: 31rpx;
  font-weight: 600;
  line-height: 1.55;
  color: #ffffff;
  word-break: break-word;
}

.banner-fact-thinking {
  animation: thinkingPulse 1.4s ease-in-out infinite;
}

@keyframes thinkingPulse {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 0.95;
  }
}

.stream-cursor {
  margin-left: 2rpx;
  font-weight: 400;
  animation: cursorBlink 0.8s step-end infinite;
}

@keyframes cursorBlink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0;
  }
}

.banner-foot {
  position: relative;
  margin-top: 18rpx;
}

.banner-foot-text {
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.75);
}

.banner-circle {
  position: absolute;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.12);
}

.banner-circle-lg {
  width: 240rpx;
  height: 240rpx;
  right: -60rpx;
  top: -80rpx;
}

.banner-circle-sm {
  width: 120rpx;
  height: 120rpx;
  right: 90rpx;
  bottom: -60rpx;
}

.search-wrap {
  margin-top: 24rpx;
  border-radius: 24rpx;
  background-color: #ffffff;
  overflow: hidden;
  box-shadow: 0 4rpx 16rpx rgba(15, 23, 42, 0.04);
}

.section-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 36rpx 6rpx 22rpx;
}

.section-title {
  font-size: 32rpx;
  font-weight: 600;
  color: #1f2937;
}

.section-count {
  font-size: 24rpx;
  color: #9ca3af;
}

.tool-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20rpx;
}

.tool-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 30rpx 12rpx 26rpx;
  background-color: #ffffff;
  border-radius: 20rpx;
}

.tool-card-hover {
  opacity: 0.75;
  transform: scale(0.98);
}

.tool-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100rpx;
  height: 100rpx;
  border-radius: 28rpx;
}

.tool-name {
  margin-top: 20rpx;
  font-size: 26rpx;
  font-weight: 600;
  color: #1f2937;
}

.tool-desc {
  margin-top: 8rpx;
  font-size: 20rpx;
  color: #9ca3af;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 100rpx 0;
}

.empty-text {
  margin-top: 20rpx;
  font-size: 26rpx;
  color: #9ca3af;
}
</style>
