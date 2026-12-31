<template>
  <wd-config-provider>
  <view class="page">
    <view class="profile-card" hover-class="profile-card-hover" @click="openProfileEditor">
      <view class="avatar">
        <image v-if="profile.avatarUrl" :src="profile.avatarUrl" mode="aspectFill" class="avatar-img" />
        <text v-else class="avatar-text">{{ avatarInitial }}</text>
      </view>
      <view class="profile-info">
        <text class="nickname">{{ displayNickname }}</text>
        <text class="slogan">点头像或此处可修改头像与昵称</text>
      </view>
      <view class="edit-pill">编辑</view>
    </view>

    <view class="theme-card">
      <view class="theme-header">
        <text class="theme-title">主题外观</text>
        <text class="theme-current" :style="{ color: currentTheme.color }">{{ currentTheme.name }}</text>
      </view>
      <view class="swatch-grid">
        <view
          v-for="item in themePresets"
          :key="item.key"
          class="swatch-item"
          hover-class="swatch-item-hover"
          @click="onSelectTheme(item.key)"
        >
          <view
            class="swatch-ring"
            :style="{ borderColor: currentThemeKey === item.key ? item.color : 'transparent' }"
          >
            <view class="swatch-dot" :style="{ backgroundColor: item.color }">
              <wd-icon v-if="currentThemeKey === item.key" name="check" size="26rpx" color="#ffffff" />
            </view>
          </view>
          <text class="swatch-name" :class="{ 'swatch-name-active': currentThemeKey === item.key }">
            {{ item.name }}
          </text>
        </view>
      </view>
    </view>

    <view class="menu-wrap">
      <wd-cell-group insert border>
        <wd-cell
          title="AI 模型接入"
          :value="aiModelValueText"
          prefix-icon="mind-mapping"
          icon-size="36rpx"
          size="large"
          center
          ellipsis
          is-link
          @click="goAiModels"
        />
        <wd-cell
          title="关于储物间"
          prefix-icon="info-circle"
          icon-size="36rpx"
          size="large"
          center
          is-link
          @click="showAbout"
        />
        <wd-cell
          title="当前版本"
          value="v1.0.0"
          prefix-icon="tag"
          icon-size="36rpx"
          size="large"
          center
        />
      </wd-cell-group>
    </view>

    <view class="footer">
      <text>储物间 · 实用工具合集</text>
    </view>

    <user-profile-popup v-model="profileEditorVisible" />
    <wd-dialog />
    <wd-toast />
  </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useDialog } from '@wot-ui/ui/components/wd-dialog'
import { useToast } from '@wot-ui/ui/components/wd-toast'
import UserProfilePopup from '../../components/UserProfilePopup.vue'
import { useTheme } from '../../composables/useTheme'
import { loadAiModels } from '../../composables/useAiModels'
import { syncCloudData } from '../../composables/useCloudSync'
import {
  avatarInitial,
  displayNickname,
  getUserProfileState,
  maybeShowProfileGuide
} from '../../composables/useUserProfile'
import { computed, ref } from 'vue'

const { themePresets, currentThemeKey, currentTheme, themeVars, setTheme, applyTabBar } = useTheme()
useConfigProvider({ themeVars })

const dialog = useDialog()
const toast = useToast()
const profile = getUserProfileState()
const profileEditorVisible = ref(false)

const aiModels = ref(loadAiModels())
const aiModelValueText = computed(() => aiModels.value[0]?.modelName || '未配置')

const openProfileEditor = () => {
  profileEditorVisible.value = true
}

onLoad(() => {
  uni.$on('open-profile-editor', openProfileEditor)
})

onUnload(() => {
  uni.$off('open-profile-editor', openProfileEditor)
})

onShow(() => {
  applyTabBar()
  aiModels.value = loadAiModels()
  syncCloudData()
    .then((ok) => {
      if (ok) {
        aiModels.value = loadAiModels()
        maybeShowProfileGuide()
      }
    })
    .catch(() => {})
})

const goAiModels = () => {
  uni.navigateTo({ url: '/pages/ai-model/index' })
}

const onSelectTheme = (key: string) => {
  setTheme(key)
  toast.show(`已切换为「${currentTheme.value.name}」`)
}

const showAbout = () => {
  dialog.alert({
    title: '关于储物间',
    msg: '一个收集实用小工具的微信小程序，希望帮你随手解决生活里的小问题。工具持续添加中～',
    confirmButtonText: '知道了'
  })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 24rpx;
  box-sizing: border-box;
}

.profile-card {
  display: flex;
  align-items: center;
  padding: 48rpx 36rpx;
  background: linear-gradient(135deg, #ffffff 0%, var(--wot-primary-1) 100%);
  border-radius: 24rpx;
}

.profile-card-hover {
  opacity: 0.92;
}

.avatar-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
}

.edit-pill {
  margin-left: auto;
  padding: 8rpx 22rpx;
  font-size: 22rpx;
  font-weight: 600;
  color: var(--wot-primary-6);
  background-color: rgba(255, 255, 255, 0.8);
  border-radius: 999rpx;
}

.avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 120rpx;
  height: 120rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  box-shadow: 0 8rpx 20rpx rgba(15, 23, 42, 0.08);
}

.avatar-text {
  font-size: 52rpx;
  font-weight: 700;
  color: #ffffff;
}

.profile-info {
  display: flex;
  flex-direction: column;
  margin-left: 28rpx;
}

.nickname {
  font-size: 38rpx;
  font-weight: 700;
  color: #1f2937;
}

.slogan {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #6b7280;
}

.theme-card {
  margin-top: 28rpx;
  padding: 32rpx 28rpx;
  background-color: #ffffff;
  border-radius: 24rpx;
}

.theme-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.theme-title {
  font-size: 30rpx;
  font-weight: 600;
  color: #1f2937;
}

.theme-current {
  font-size: 26rpx;
  font-weight: 500;
}

.swatch-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 24rpx 12rpx;
  margin-top: 28rpx;
}

.swatch-item {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.swatch-item-hover {
  opacity: 0.75;
}

.swatch-ring {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 80rpx;
  height: 80rpx;
  border-radius: 50%;
  border: 3rpx solid transparent;
  box-sizing: border-box;
}

.swatch-dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 60rpx;
  height: 60rpx;
  border-radius: 50%;
}

.swatch-name {
  margin-top: 12rpx;
  font-size: 22rpx;
  color: #6b7280;
}

.swatch-name-active {
  font-weight: 600;
  color: #1f2937;
}

.menu-wrap {
  margin-top: 28rpx;
}

/* 修复左侧图标与标题垂直对齐 */
.menu-wrap :deep(.wd-cell__left) {
  align-items: center;
}

.menu-wrap :deep(.wd-cell__prefix) {
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.menu-wrap :deep(.wd-cell__title) {
  line-height: 1.4;
}

.footer {
  margin-top: 80rpx;
  text-align: center;
  font-size: 24rpx;
  color: #b5b9c0;
}
</style>
