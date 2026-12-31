<template>
  <wd-popup
    :model-value="modelValue"
    position="center"
    :close-on-click-modal="false"
    custom-style="border-radius: 32rpx; background: #ffffff;"
    @update:model-value="onPopupModelUpdate"
  >
    <view class="popup-card">
      <!-- 标题栏 -->
      <view class="header">
        <view class="title-group">
          <text class="title">{{ isEdit ? '编辑模型' : '添加模型' }}</text>
          <view class="badge-tip">需兼容 OpenAI 的 API</view>
        </view>
        <view class="close-btn" hover-class="icon-btn-hover" @click="close">
          <wd-icon name="close" size="34rpx" color="#6b7280" />
        </view>
      </view>

      <!-- 供应商 -->
      <view class="field">
        <view class="field-head">
          <text class="field-label">供应商</text>
          <text class="doc-link" @click="openDoc">查看文档</text>
        </view>
        <view class="field-box" hover-class="box-hover" @click="chooseProvider">
          <view class="provider-left">
            <view
              class="provider-badge"
              :style="{ backgroundColor: currentPreset.badgeBg, color: currentPreset.badgeColor }"
            >
              {{ currentPreset.shortLabel }}
            </view>
            <text class="field-value">{{ providerName }}</text>
          </view>
          <wd-icon name="down" size="28rpx" color="#9ca3af" />
        </view>
      </view>

      <!-- 模型名称 -->
      <view class="field">
        <view class="field-head">
          <text class="field-label">模型名称</text>
        </view>
        <view class="field-box">
          <input
            v-model="modelName"
            class="field-input"
            type="text"
            placeholder="请选择或输入模型 ID"
            placeholder-class="input-placeholder"
          />
          <view class="arrow-btn" hover-class="icon-btn-hover" @click="choosePresetModel">
            <wd-icon name="down" size="28rpx" color="#6b7280" />
          </view>
        </view>
        <text class="field-hint">支持直接输入模型 ID，或点右侧箭头选择预设模型</text>
      </view>

      <!-- API KEY -->
      <view class="field">
        <view class="field-head">
          <text class="field-label">API KEY</text>
        </view>
        <view class="field-box">
          <input
            v-model="apiKey"
            class="field-input"
            :password="!showKey"
            type="text"
            placeholder="请输入 API Key"
            placeholder-class="input-placeholder"
          />
          <view class="arrow-btn" hover-class="icon-btn-hover" @click="showKey = !showKey">
            <wd-icon :name="showKey ? 'eye' : 'eye-invisible'" size="34rpx" color="#6b7280" />
          </view>
        </view>
        <text class="field-hint">Key 仅保存在本机，不会上传到任何服务器</text>
      </view>

      <!-- 接口地址 Base URL（铅笔图标展开） -->
      <view v-if="showBaseUrl" class="field base-url-field">
        <view class="field-head">
          <text class="field-label">接口地址（Base URL）</text>
          <text class="base-url-reset" @click="resetBaseUrl">恢复默认</text>
        </view>
        <view class="field-box">
          <input
            v-model="baseUrl"
            class="field-input small-font"
            type="text"
            placeholder="https://api.example.com/v1"
            placeholder-class="input-placeholder"
          />
        </view>
        <text class="field-hint">OpenAI 兼容根地址，保存测试时会自动拼接 /chat/completions</text>
      </view>

      <!-- 底部按钮行 -->
      <view class="footer">
        <view
          class="pencil-btn"
          :class="{ 'pencil-btn-active': showBaseUrl }"
          hover-class="icon-btn-hover"
          @click="showBaseUrl = !showBaseUrl"
        >
          <wd-icon
            name="edit"
            size="32rpx"
            :color="showBaseUrl ? 'var(--wot-primary-6)' : '#6b7280'"
          />
        </view>

        <view class="footer-actions">
          <view class="btn-cancel" hover-class="btn-hover" @click="close">取消</view>
          <view class="btn-save" hover-class="btn-save-hover" @click="onSave">保存</view>
        </view>
      </view>
    </view>
  </wd-popup>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AI_PROVIDERS,
  getProviderPreset,
  type AiModelDraft,
  type AiModelItem
} from '../composables/useAiModels'

const props = defineProps<{
  modelValue: boolean
  modelData: AiModelItem | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'save', draft: AiModelDraft): void
}>()

const providerKey = ref('deepseek')
const providerName = ref('深度求索')
const modelName = ref('')
const apiKey = ref('')
const baseUrl = ref('')
const showKey = ref(false)
const showBaseUrl = ref(false)

const isEdit = computed(() => Boolean(props.modelData))

const currentPreset = computed(() => getProviderPreset(providerKey.value))

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    showKey.value = false
    const data = props.modelData
    if (data) {
      providerKey.value = data.providerKey
      providerName.value = data.providerName
      modelName.value = data.modelName
      apiKey.value = data.apiKey
      baseUrl.value = data.baseUrl
      showBaseUrl.value = data.providerKey === 'custom'
    } else {
      // 默认选中第一个预置供应商
      const first = AI_PROVIDERS[0]
      providerKey.value = first.key
      providerName.value = first.name
      modelName.value = first.models[0] || ''
      apiKey.value = ''
      baseUrl.value = first.baseUrl
      showBaseUrl.value = false
    }
  }
)

const onPopupModelUpdate = (val: boolean) => {
  if (!val) close()
}

const close = () => {
  emit('update:modelValue', false)
}

const warn = (title: string) => {
  uni.showToast({ title, icon: 'none' })
}

const chooseProvider = () => {
  uni.showActionSheet({
    itemList: AI_PROVIDERS.map((item) => item.name),
    success: ({ tapIndex }) => {
      const target = AI_PROVIDERS[tapIndex]
      if (!target) return
      providerKey.value = target.key
      providerName.value = target.name
      baseUrl.value = target.baseUrl
      modelName.value = target.models[0] || ''
      if (target.key === 'custom') showBaseUrl.value = true
    }
  })
}

const choosePresetModel = () => {
  const models = currentPreset.value.models
  if (!models.length) {
    warn('自定义供应商请直接在框内输入模型 ID')
    return
  }
  uni.showActionSheet({
    itemList: models,
    success: ({ tapIndex }) => {
      modelName.value = models[tapIndex]
    }
  })
}

const resetBaseUrl = () => {
  baseUrl.value = currentPreset.value.baseUrl
}

const openDoc = () => {
  const url = currentPreset.value.docUrl
  if (!url) return
  uni.setClipboardData({
    data: url,
    success: () => {
      uni.showToast({ title: '文档链接已复制，请到浏览器打开', icon: 'none' })
    }
  })
}

const onSave = () => {
  const trimmedModel = modelName.value.trim()
  const trimmedKey = apiKey.value.trim()
  const trimmedBase = baseUrl.value.trim()

  if (!trimmedModel) {
    warn('请选择或输入模型名称')
    return
  }
  if (!trimmedKey) {
    warn('请输入 API Key')
    return
  }
  if (!trimmedBase) {
    showBaseUrl.value = true
    warn('请填写接口地址 Base URL')
    return
  }

  emit('save', {
    id: props.modelData?.id,
    providerKey: providerKey.value,
    providerName: providerName.value,
    modelName: trimmedModel,
    apiKey: trimmedKey,
    baseUrl: trimmedBase
  })
  close()
}
</script>

<style scoped>
.popup-card {
  width: 650rpx;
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

.title-group {
  display: flex;
  align-items: center;
}

.title {
  font-size: 34rpx;
  font-weight: 700;
  color: #1f2937;
}

.badge-tip {
  margin-left: 16rpx;
  padding: 6rpx 16rpx;
  font-size: 20rpx;
  font-weight: 500;
  color: #b45309;
  background-color: #fef3c7;
  border-radius: 999rpx;
}

.close-btn {
  padding: 6rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.icon-btn-hover {
  opacity: 0.6;
}

.field {
  margin-top: 28rpx;
}

.base-url-field {
  margin-top: 24rpx;
  padding-top: 20rpx;
  border-top: 2rpx dashed #eef0f4;
}

.field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14rpx;
}

.field-label {
  font-size: 26rpx;
  font-weight: 600;
  color: #6b7280;
}

.doc-link,
.base-url-reset {
  font-size: 24rpx;
  color: var(--wot-primary-6);
}

.base-url-reset {
  font-size: 22rpx;
}

.field-box {
  display: flex;
  align-items: center;
  height: 88rpx;
  padding: 0 22rpx;
  border: 2rpx solid #e5e7eb;
  border-radius: 16rpx;
  background-color: #f9fafb;
}

.box-hover {
  background-color: #f3f4f6;
}

.provider-left {
  flex: 1;
  display: flex;
  align-items: center;
}

.provider-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 46rpx;
  height: 46rpx;
  margin-right: 16rpx;
  border-radius: 12rpx;
  font-size: 20rpx;
  font-weight: 700;
}

.field-value {
  font-size: 28rpx;
  color: #1f2937;
  font-weight: 500;
}

.field-input {
  flex: 1;
  height: 100%;
  font-size: 28rpx;
  color: #1f2937;
}

.small-font {
  font-size: 24rpx;
}

.input-placeholder {
  color: #9ca3af;
  font-size: 26rpx;
}

.arrow-btn {
  padding: 12rpx 0 12rpx 20rpx;
  display: flex;
  align-items: center;
}

.field-hint {
  display: block;
  margin-top: 10rpx;
  font-size: 20rpx;
  color: #9ca3af;
}

.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 38rpx;
}

.pencil-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64rpx;
  height: 64rpx;
  border-radius: 14rpx;
  background-color: #f6f7f9;
}

.pencil-btn-active {
  background-color: var(--wot-primary-1);
}

.footer-actions {
  display: flex;
  align-items: center;
  gap: 20rpx;
}

.btn-cancel {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 80rpx;
  padding: 0 38rpx;
  font-size: 28rpx;
  color: #4b5563;
  background-color: #ffffff;
  border: 2rpx solid #dcdfe6;
  border-radius: 14rpx;
}

.btn-hover {
  background-color: #f3f4f6;
}

.btn-save {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 80rpx;
  padding: 0 42rpx;
  font-size: 28rpx;
  font-weight: 600;
  color: #ffffff;
  background-color: var(--wot-primary-6);
  border-radius: 14rpx;
}

.btn-save-hover {
  background-color: var(--wot-primary-7);
}
</style>
