<template>
  <wd-config-provider>
    <view class="page">
      <!-- 默认模型概览卡 -->
      <view class="overview-card">
        <view class="overview-head">
          <view class="overview-title-wrap">
            <wd-icon name="mind-mapping" size="34rpx" color="var(--wot-primary-6)" />
            <text class="overview-title">全局 AI 模型</text>
          </view>
          <text class="overview-count">共 {{ models.length }} 个</text>
        </view>
        <view v-if="models.length" class="current-default">
          <text class="current-label">当前默认模型</text>
          <view class="current-value-row">
            <text class="current-model">{{ models[0].modelName }}</text>
            <text class="current-provider">{{ models[0].providerName }}</text>
          </view>
        </view>
        <view v-else class="current-default empty-default">
          <text class="empty-default-text">还未接入模型，点击下方「添加模型」配置你的第一个 AI 模型</text>
        </view>
        <text class="overview-desc">拖动调整顺序，排在第一位的模型即为全局默认模型。</text>
      </view>

      <!-- 排序提示 -->
      <view v-if="models.length" class="list-tip">
        <text>点卡片编辑 · 长按菜单删除 · 按住右侧 ≡ 手柄拖动排序</text>
      </view>

      <!-- 可拖拽模型列表 -->
      <view
        v-if="models.length"
        class="drag-list"
        :style="{ height: listHeightPx + 'px' }"
      >
        <view
          v-for="(item, index) in models"
          :key="item.id"
          class="model-slot"
          :class="{ 'slot-dragging': draggingId === item.id }"
          :style="slotStyle(index, item.id)"
          @click="openEdit(item)"
          @longpress="openActions(item)"
        >
          <view
            class="model-card"
            :class="{ 'model-card-dragging': draggingId === item.id }"
          >
            <view
              class="provider-icon"
              :style="{
                backgroundColor: getPreset(item.providerKey).badgeBg,
                color: getPreset(item.providerKey).badgeColor
              }"
            >
              {{ getPreset(item.providerKey).shortLabel }}
            </view>

            <view class="model-info">
              <view class="model-title-row">
                <text class="provider-name">{{ item.providerName }}</text>
                <view v-if="index === 0" class="default-pill">默认</view>
              </view>
              <text class="model-id">{{ item.modelName }}</text>

              <!-- 测试结果状态 -->
              <view v-if="testingIds.includes(item.id)" class="test-status">
                <text class="testing-text">正在测试连通性…</text>
              </view>
              <view
                v-else-if="testResults[item.id]"
                class="test-status"
                @click.stop="showTestDetail(item.id)"
              >
                <view
                  class="status-dot"
                  :style="{ backgroundColor: testResults[item.id].ok ? '#10b981' : '#ef4444' }"
                ></view>
                <text
                  class="status-text"
                  :style="{ color: testResults[item.id].ok ? '#059669' : '#dc2626' }"
                >{{ testResults[item.id].shortText }}</text>
              </view>
            </view>

            <view class="model-actions">
              <view
                class="test-btn"
                :class="{ 'test-btn-loading': testingIds.includes(item.id) }"
                hover-class="btn-hover"
                @click.stop="runTest(item)"
              >
                测试
              </view>

              <view
                class="drag-handle"
                @touchstart.stop="onDragStart($event, index)"
                @touchmove.stop.prevent="onDragMove"
                @touchend.stop="onDragEnd"
                @touchcancel.stop="onDragEnd"
                @click.stop
              >
                <wd-icon name="unordered-list" size="38rpx" color="#9ca3af" />
              </view>
            </view>
          </view>
        </view>
      </view>

      <!-- 空状态 -->
      <view v-else class="empty">
        <wd-icon name="mind-mapping" size="100rpx" color="#cbd5e1" />
        <text class="empty-title">还没有配置 AI 模型</text>
        <text class="empty-sub">支持 DeepSeek、硅基流动、通义千问、智谱、Kimi 及自定义接口</text>
      </view>

      <!-- 域名配置提示 -->
      <view class="domain-tip">
        <text class="domain-tip-title">测试前请留意</text>
        <text class="domain-tip-text">
          1. 微信开发者工具测试：请在「详情 → 本地设置」勾选「不校验合法域名…」。{'\n'}
          2. 真机调试：请开启调试模式。正式发布需在公众平台配置 request 合法域名。{'\n'}
          3. Key 采用 BYOK 模式，只保存在你自己的手机本地。
        </text>
      </view>

      <!-- 底部添加按钮 -->
      <view class="footer-bar">
        <wd-button type="primary" size="large" block round @click="openAdd">+ 添加模型</wd-button>
      </view>

      <ai-model-popup v-model="popupVisible" :model-data="editingModel" @save="onSaveModel" />
    </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import AiModelPopup from '../../components/AiModelPopup.vue'
import { useTheme } from '../../composables/useTheme'
import { syncCloudData } from '../../composables/useCloudSync'
import {
  deleteAiModel,
  getProviderPreset,
  loadAiModels,
  saveAiModels,
  testAiModelConnection,
  upsertAiModel,
  type AiModelDraft,
  type AiModelItem
} from '../../composables/useAiModels'

const { themeVars } = useTheme()
useConfigProvider({ themeVars })

const models = ref<AiModelItem[]>(loadAiModels())
const popupVisible = ref(false)
const editingModel = ref<AiModelItem | null>(null)

onShow(() => {
  // 先展示本地缓存，云端登录/同步成功后刷新
  syncCloudData()
    .then((ok) => {
      if (ok) models.value = loadAiModels()
    })
    .catch(() => {})
})

const getPreset = (key: string) => getProviderPreset(key)

// ---------------- 弹窗与增删改 ----------------

const openAdd = () => {
  editingModel.value = null
  popupVisible.value = true
}

const openEdit = (item: AiModelItem) => {
  if (draggingId.value) return
  editingModel.value = item
  popupVisible.value = true
}

const onSaveModel = async (draft: AiModelDraft) => {
  try {
    const { list, saved } = await upsertAiModel(draft)
    models.value = list
    // 编辑后清除旧的测试结果
    const nextResults = { ...testResults.value }
    delete nextResults[saved.id]
    testResults.value = nextResults

    if (!draft.id) {
      uni.showToast({ title: '已添加到列表末尾，拖到首位可设为默认', icon: 'none' })
    }
  } catch {
    uni.showToast({ title: '保存失败，请检查网络后重试', icon: 'none' })
  }
}

const openActions = (item: AiModelItem) => {
  uni.showActionSheet({
    itemList: ['编辑模型', '删除模型'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0) {
        openEdit(item)
      } else if (tapIndex === 1) {
        uni.showModal({
          title: '删除模型配置？',
          content: `确定移除「${item.providerName} · ${item.modelName}」吗？`,
          confirmColor: '#ef4444',
          success: ({ confirm }) => {
            if (!confirm) return
            deleteAiModel(item.id)
              .then((list) => {
                models.value = list
                const nextResults = { ...testResults.value }
                delete nextResults[item.id]
                testResults.value = nextResults
              })
              .catch(() => {
                uni.showToast({ title: '删除失败，请检查网络后重试', icon: 'none' })
              })
          }
        })
      }
    }
  })
}

// ---------------- 连通性测试 ----------------

interface TestRecord {
  ok: boolean
  shortText: string
  detail: string
}

const testingIds = ref<string[]>([])
const testResults = reactive<Record<string, TestRecord>>({})

const runTest = async (item: AiModelItem) => {
  if (testingIds.value.includes(item.id)) return
  testingIds.value = [...testingIds.value, item.id]
  const result = await testAiModelConnection(item)
  testingIds.value = testingIds.value.filter((id) => id !== item.id)

  testResults[item.id] = result.ok
    ? {
        ok: true,
        shortText: result.message,
        detail: `接口地址：${item.baseUrl}\n模型：${item.modelName}\n响应耗时：${result.latencyMs}ms`
      }
    : {
        ok: false,
        shortText: '连接失败 · 点击查看详情',
        detail: `${result.message}\n\n接口地址：${item.baseUrl}\n模型：${item.modelName}`
      }
}

const showTestDetail = (id: string) => {
  const record = testResults[id]
  if (!record) return
  uni.showModal({
    title: record.ok ? '连通性测试通过' : '连通性测试失败',
    content: record.detail,
    showCancel: false,
    confirmText: '知道了',
    confirmColor: '#0d9488'
  })
}

// ---------------- 拖动排序（固定行高 FLIP 让位算法） ----------------

const CARD_RPX = 156
const GAP_RPX = 20
const CARD_PX = uni.upx2px(CARD_RPX)
const GAP_PX = uni.upx2px(GAP_RPX)
const STEP_PX = CARD_PX + GAP_PX

const listHeightPx = computed(() =>
  models.value.length ? models.value.length * STEP_PX - GAP_PX : 0
)

const draggingId = ref('')
const dragStartIndex = ref(0)
const dragCurrentIndex = ref(0)
const deltaY = ref(0)
let startClientY = 0

const slotStyle = (index: number, id: string) => {
  const y = getItemY(index, id)
  const isDrag = draggingId.value === id
  return {
    height: `${CARD_PX}px`,
    transform: `translate3d(0, ${y}px, 0)`,
    zIndex: isDrag ? 50 : 1,
    transition: isDrag ? 'none' : 'transform 0.2s ease'
  } as Record<string, string | number>
}

const getItemY = (index: number, id: string): number => {
  if (!draggingId.value) return index * STEP_PX
  if (id === draggingId.value) {
    return dragStartIndex.value * STEP_PX + deltaY.value
  }
  if (
    dragStartIndex.value < dragCurrentIndex.value &&
    index > dragStartIndex.value &&
    index <= dragCurrentIndex.value
  ) {
    return (index - 1) * STEP_PX
  }
  if (
    dragStartIndex.value > dragCurrentIndex.value &&
    index >= dragCurrentIndex.value &&
    index < dragStartIndex.value
  ) {
    return (index + 1) * STEP_PX
  }
  return index * STEP_PX
}

const onDragStart = (e: TouchEvent, index: number) => {
  const touch = e.touches && e.touches[0]
  startClientY = touch ? touch.clientY : 0
  draggingId.value = models.value[index].id
  dragStartIndex.value = index
  dragCurrentIndex.value = index
  deltaY.value = 0
}

const onDragMove = (e: TouchEvent) => {
  if (!draggingId.value) return
  const touch = e.touches && e.touches[0]
  if (!touch) return
  const dy = touch.clientY - startClientY
  deltaY.value = dy
  const target = Math.round(dy / STEP_PX) + dragStartIndex.value
  dragCurrentIndex.value = Math.max(0, Math.min(models.value.length - 1, target))
}

const onDragEnd = () => {
  if (!draggingId.value) return
  const next = [...models.value]
  const from = next.findIndex((item) => item.id === draggingId.value)
  if (from !== -1 && from !== dragCurrentIndex.value) {
    const [moved] = next.splice(from, 1)
    next.splice(dragCurrentIndex.value, 0, moved)
    models.value = next
    saveAiModels(next)
      .then((list) => {
        models.value = list
      })
      .catch(() => {
        models.value = loadAiModels()
        uni.showToast({ title: '排序同步失败，请检查网络', icon: 'none' })
      })
  }
  draggingId.value = ''
  deltaY.value = 0
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 24rpx 24rpx 200rpx;
  box-sizing: border-box;
}

.overview-card {
  padding: 30rpx 32rpx;
  border-radius: 24rpx;
  background-color: #ffffff;
  box-shadow: 0 6rpx 20rpx rgba(15, 23, 42, 0.04);
}

.overview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.overview-title-wrap {
  display: flex;
  align-items: center;
}

.overview-title {
  margin-left: 12rpx;
  font-size: 30rpx;
  font-weight: 700;
  color: #1f2937;
}

.overview-count {
  font-size: 24rpx;
  color: #9ca3af;
}

.current-default {
  margin-top: 22rpx;
  padding: 22rpx 24rpx;
  border-radius: 18rpx;
  background-color: var(--wot-primary-1);
}

.current-label {
  font-size: 22rpx;
  color: var(--wot-primary-7);
  font-weight: 500;
}

.current-value-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10rpx;
}

.current-model {
  font-size: 30rpx;
  font-weight: 700;
  color: #1f2937;
}

.current-provider {
  font-size: 24rpx;
  color: var(--wot-primary-6);
  font-weight: 600;
}

.empty-default {
  background-color: #f8fafc;
}

.empty-default-text {
  font-size: 25rpx;
  color: #64748b;
  line-height: 1.5;
}

.overview-desc {
  display: block;
  margin-top: 20rpx;
  font-size: 23rpx;
  color: #6b7280;
}

.list-tip {
  margin: 28rpx 4rpx 20rpx;
  font-size: 22rpx;
  color: #9ca3af;
}

.drag-list {
  position: relative;
  width: 100%;
}

.model-slot {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  will-change: transform;
}

.model-card {
  display: flex;
  align-items: center;
  width: 100%;
  height: 100%;
  padding: 0 22rpx;
  box-sizing: border-box;
  background-color: #ffffff;
  border-radius: 20rpx;
  box-shadow: 0 4rpx 14rpx rgba(15, 23, 42, 0.04);
}

.model-card-dragging {
  box-shadow: 0 16rpx 36rpx rgba(15, 23, 42, 0.16);
  opacity: 0.96;
}

.provider-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 76rpx;
  height: 76rpx;
  margin-right: 20rpx;
  flex-shrink: 0;
  border-radius: 18rpx;
  font-size: 24rpx;
  font-weight: 700;
}

.model-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.model-title-row {
  display: flex;
  align-items: center;
}

.provider-name {
  font-size: 27rpx;
  font-weight: 600;
  color: #1f2937;
}

.default-pill {
  margin-left: 12rpx;
  padding: 2rpx 12rpx;
  font-size: 19rpx;
  font-weight: 600;
  color: var(--wot-primary-6);
  background-color: var(--wot-primary-1);
  border-radius: 999rpx;
}

.model-id {
  margin-top: 6rpx;
  font-size: 23rpx;
  color: #6b7280;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.test-status {
  display: flex;
  align-items: center;
  margin-top: 6rpx;
}

.testing-text {
  font-size: 20rpx;
  color: var(--wot-primary-6);
}

.status-dot {
  width: 12rpx;
  height: 12rpx;
  margin-right: 8rpx;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-text {
  font-size: 20rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  max-width: 310rpx;
}

.model-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  margin-left: 12rpx;
}

.test-btn {
  padding: 10rpx 22rpx;
  font-size: 24rpx;
  font-weight: 500;
  color: var(--wot-primary-6);
  background-color: var(--wot-primary-1);
  border-radius: 999rpx;
}

.test-btn-loading {
  opacity: 0.5;
}

.btn-hover {
  opacity: 0.75;
}

.drag-handle {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24rpx 8rpx 24rpx 20rpx;
  touch-action: none;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 90rpx 32rpx 70rpx;
  background-color: #ffffff;
  border-radius: 24rpx;
  margin-top: 28rpx;
}

.empty-title {
  margin-top: 26rpx;
  font-size: 30rpx;
  font-weight: 600;
  color: #475569;
}

.empty-sub {
  margin-top: 14rpx;
  font-size: 24rpx;
  color: #94a3b8;
  text-align: center;
  line-height: 1.5;
}

.domain-tip {
  margin-top: 32rpx;
  padding: 24rpx 26rpx;
  border-radius: 20rpx;
  background-color: #f8fafc;
  border: 2rpx solid #edf0f4;
}

.domain-tip-title {
  display: block;
  font-size: 23rpx;
  font-weight: 600;
  color: #64748b;
  margin-bottom: 10rpx;
}

.domain-tip-text {
  font-size: 21rpx;
  color: #94a3b8;
  line-height: 1.65;
}

.footer-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 20rpx 28rpx calc(24rpx + env(safe-area-inset-bottom));
  background-color: #ffffff;
  box-shadow: 0 -4rpx 20rpx rgba(15, 23, 42, 0.05);
}
</style>
