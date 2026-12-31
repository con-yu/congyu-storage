<template>
  <wd-config-provider>
  <view class="page">
    <view class="banner">
      <view class="banner-circle banner-circle-lg"></view>
      <view class="banner-circle banner-circle-sm"></view>
      <view class="banner-title">储物间</view>
      <view class="banner-subtitle">实用小工具合集 · 持续收纳中</view>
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

    <wd-toast />
  </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useToast } from '@wot-ui/ui/components/wd-toast'
import { useTheme } from '../../composables/useTheme'

const { themeVars, applyTabBar } = useTheme()
useConfigProvider({ themeVars })

onShow(() => {
  applyTabBar()
})

interface ToolItem {
  name: string
  desc: string
  icon: string
  color: string
  bgColor: string
  path?: string
}

const toast = useToast()
const keyword = ref('')

// 工具列表，补充 path 即自动支持点击跳转
const tools: ToolItem[] = [
  {
    name: '奇思妙想实验台',
    desc: '灵感便签实验板',
    icon: 'bulb',
    color: '#0d9488',
    bgColor: '#e6f7f5',
    path: '/pages/lab/index'
  },
  { name: '单位换算', desc: '长度/重量/温度', icon: 'swap', color: '#d97706', bgColor: '#fff4e5' },
  { name: '科学计算器', desc: '四则运算进阶', icon: 'number', color: '#2563eb', bgColor: '#e8f0ff' },
  { name: '随机数', desc: '摇号/抽签/决定', icon: 'dice', color: '#16a34a', bgColor: '#e9f9ef' },
  { name: '二维码工具', desc: '生成与识别', icon: 'qrcode', color: '#7c3aed', bgColor: '#f2edff' },
  { name: '颜色转换', desc: 'HEX / RGB', icon: 'brush', color: '#e11d48', bgColor: '#ffedf2' },
  { name: '倒计时', desc: '专注与提醒', icon: 'clock-circle', color: '#0891b2', bgColor: '#e6f8fb' },
  {
    name: '密码生成',
    desc: '随机/短语密码',
    icon: 'lock',
    color: '#ea580c',
    bgColor: '#fff0e8',
    path: '/pages/password/index'
  },
  { name: '日期计算', desc: '间隔天数推算', icon: 'calendar-line', color: '#4f46e5', bgColor: '#eef0ff' },
  { name: '文本处理', desc: '去重/统计/转换', icon: 'edit', color: '#0d9488', bgColor: '#e7f8f5' }
]

const filteredTools = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return tools
  return tools.filter(
    (item) => item.name.toLowerCase().includes(kw) || item.desc.toLowerCase().includes(kw)
  )
})

const onToolClick = (item: ToolItem) => {
  if (item.path) {
    uni.navigateTo({ url: item.path })
    return
  }
  toast.show('功能开发中，敬请期待')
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
  padding: 44rpx 36rpx;
  border-radius: 24rpx;
  background: linear-gradient(135deg, var(--wot-primary-6) 0%, var(--wot-primary-5) 100%);
  box-shadow: 0 12rpx 28rpx rgba(15, 23, 42, 0.08);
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

.banner-title {
  position: relative;
  font-size: 44rpx;
  font-weight: 700;
  color: #ffffff;
  letter-spacing: 2rpx;
}

.banner-subtitle {
  position: relative;
  margin-top: 14rpx;
  font-size: 26rpx;
  color: rgba(255, 255, 255, 0.88);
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
