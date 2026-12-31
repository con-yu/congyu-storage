<template>
  <wd-popup
    :model-value="modelValue"
    position="center"
    :close-on-click-modal="false"
    custom-style="border-radius: 32rpx; background: #ffffff;"
    @update:model-value="onPopupModelUpdate"
  >
    <view class="popup-card">
      <view class="header">
        <text class="title">编辑个人资料</text>
        <view class="close-btn" hover-class="btn-hover" @click="close">
          <wd-icon name="close" size="34rpx" color="#6b7280" />
        </view>
      </view>

      <view class="avatar-section">
        <!-- 微信头像昵称填写能力：chooseAvatar 唤起官方选头像面板 -->
        <button
          open-type="chooseAvatar"
          class="avatar-choose-btn"
          hover-class="btn-hover"
          @chooseavatar="onChooseAvatar"
        >
          <image v-if="previewAvatarUrl" class="preview-img" :src="previewAvatarUrl" mode="aspectFill" />
          <view
            v-else
            class="preview-fallback"
            :style="{ backgroundColor: avatarStyle.bg, color: avatarStyle.text }"
          >
            {{ previewInitial }}
          </view>
          <view class="avatar-camera-badge">
            <wd-icon name="camera" size="24rpx" color="#ffffff" />
          </view>
        </button>
        <text class="avatar-tip">点上方头像：真机选「使用微信头像」，电脑选图片文件</text>
      </view>

      <view class="wx-guide">
        <text class="wx-guide-title">快捷使用微信头像昵称（真机生效）</text>
        <text class="wx-guide-line">1. 点上方头像 → 面板里点「微信头像」一键选中</text>
        <text class="wx-guide-line">2. 点昵称框 → 键盘上方点「微信昵称」一键填入</text>
      </view>

      <view class="field">
        <text class="field-label">昵称</text>
        <view class="input-box">
          <input
            v-model="nickname"
            class="nick-input"
            type="nickname"
            maxlength="20"
            placeholder="点击输入或选择微信昵称"
            placeholder-class="input-placeholder"
          />
        </view>
        <text class="field-hint">最多 20 个字，修改后直播间里的昵称也会同步更新</text>
      </view>

      <view class="footer">
        <view class="btn-cancel" hover-class="btn-hover" @click="close">取消</view>
        <view class="btn-save" :class="{ 'btn-save-disabled': saving }" hover-class="btn-save-hover" @click="onSave">
          {{ saving ? '保存中…' : '保存' }}
        </view>
      </view>
    </view>
  </wd-popup>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cloudAvailable, uploadCloudImage } from '../utils/request'
import { avatarStyleFor, displayNickname, getUserProfileState, updateUserProfile } from '../composables/useUserProfile'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'saved'): void
}>()

const profile = getUserProfileState()
const nickname = ref('')
const previewAvatarUrl = ref('')
const pendingAvatarPath = ref('')
const saving = ref(false)

const avatarStyle = computed(() => avatarStyleFor(nickname.value || displayNickname.value))
const previewInitial = computed(() => Array.from(nickname.value.trim() || displayNickname.value)[0] || '储')

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    nickname.value = profile.value.profileCustomized ? profile.value.nickname : displayNickname.value
    previewAvatarUrl.value = profile.value.avatarUrl || ''
    pendingAvatarPath.value = ''
    saving.value = false
  }
)

const onPopupModelUpdate = (val: boolean) => {
  if (!val) close()
}

const close = () => {
  if (saving.value) return
  emit('update:modelValue', false)
}

const onChooseAvatar = (e: any) => {
  const url = e?.detail?.avatarUrl
  if (!url) return
  pendingAvatarPath.value = String(url)
  previewAvatarUrl.value = String(url)
}

const saveLocalFile = (tempPath: string): Promise<string> => {
  return new Promise((resolve) => {
    uni.saveFile({
      tempFilePath: tempPath,
      success: (res) => resolve(res.savedFilePath || tempPath),
      fail: () => resolve(tempPath)
    })
  })
}

const onSave = async () => {
  if (saving.value) return
  const nick = nickname.value.trim()
  if (!nick) {
    uni.showToast({ title: '请输入昵称', icon: 'none' })
    return
  }

  saving.value = true
  try {
    let avatarUrl = profile.value.avatarUrl
    if (pendingAvatarPath.value) {
      if (cloudAvailable.value) {
        avatarUrl = await uploadCloudImage(pendingAvatarPath.value)
      } else {
        avatarUrl = await saveLocalFile(pendingAvatarPath.value)
      }
    }
    await updateUserProfile({ nickname: nick, avatarUrl })
    saving.value = false
    uni.showToast({ title: '资料已保存', icon: 'success' })
    emit('saved')
    emit('update:modelValue', false)
  } catch (err: any) {
    saving.value = false
    uni.showToast({ title: err?.message || '保存失败，请检查网络', icon: 'none' })
  }
}
</script>

<style scoped>
.popup-card {
  width: 640rpx;
  padding: 36rpx 32rpx 32rpx;
  box-sizing: border-box;
  background-color: #ffffff;
  border-radius: 32rpx;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.title {
  font-size: 34rpx;
  font-weight: 700;
  color: #1f2937;
}

.close-btn {
  padding: 8rpx;
  display: flex;
  align-items: center;
}

.btn-hover {
  opacity: 0.65;
}

.avatar-section {
  margin-top: 32rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.avatar-choose-btn {
  position: relative;
  width: 150rpx;
  height: 150rpx;
  padding: 0;
  margin: 0;
  border-radius: 50%;
  background: transparent;
  line-height: normal;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-choose-btn::after {
  border: none;
}

.preview-img,
.preview-fallback {
  width: 150rpx;
  height: 150rpx;
  border-radius: 50%;
}

.preview-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 58rpx;
  font-weight: 700;
}

.avatar-camera-badge {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 44rpx;
  height: 44rpx;
  border-radius: 50%;
  background-color: var(--wot-primary-6);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 4rpx solid #ffffff;
}

.avatar-tip {
  margin-top: 16rpx;
  font-size: 22rpx;
  color: #6b7280;
}

.wx-guide {
  margin-top: 20rpx;
  padding: 18rpx 22rpx;
  border-radius: 16rpx;
  background-color: var(--wot-primary-1);
  display: flex;
  flex-direction: column;
}

.wx-guide-title {
  font-size: 23rpx;
  font-weight: 700;
  color: var(--wot-primary-6);
  margin-bottom: 8rpx;
}

.wx-guide-line {
  font-size: 22rpx;
  color: #4b5563;
  line-height: 1.65;
}

.field {
  margin-top: 28rpx;
}

.field-label {
  display: block;
  margin-bottom: 14rpx;
  font-size: 26rpx;
  font-weight: 600;
  color: #6b7280;
}

.input-box {
  height: 88rpx;
  padding: 0 22rpx;
  border: 2rpx solid #e5e7eb;
  border-radius: 16rpx;
  background-color: #f9fafb;
  display: flex;
  align-items: center;
}

.nick-input {
  flex: 1;
  font-size: 28rpx;
  color: #1f2937;
}

.input-placeholder {
  color: #9ca3af;
  font-size: 26rpx;
}

.field-hint {
  display: block;
  margin-top: 10rpx;
  font-size: 20rpx;
  color: #9ca3af;
}

.footer {
  margin-top: 36rpx;
  display: flex;
  justify-content: flex-end;
  gap: 20rpx;
}

.btn-cancel {
  height: 80rpx;
  padding: 0 36rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  color: #4b5563;
  border: 2rpx solid #dcdfe6;
  border-radius: 14rpx;
  box-sizing: border-box;
}

.btn-save {
  height: 80rpx;
  padding: 0 44rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 600;
  color: #ffffff;
  background-color: var(--wot-primary-6);
  border-radius: 14rpx;
}

.btn-save-disabled {
  opacity: 0.6;
}

.btn-save-hover {
  background-color: var(--wot-primary-7);
}
</style>
