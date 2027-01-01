<template>
  <wd-popup
    :model-value="modelValue"
    position="bottom"
    :close-on-click-modal="!busy"
    custom-style="background: #ffffff; border-radius: 32rpx 32rpx 0 0;"
    @update:model-value="onModelUpdate"
  >
    <view class="manager-panel">
      <view class="manager-head">
        <text class="manager-title">管理便签分类</text>
        <view class="close-wrap" hover-class="btn-hover" @click="close">
          <wd-icon name="close" size="34rpx" color="#6b7280" />
        </view>
      </view>

      <view class="hint-box">
        <text class="hint-text">支持新增、改名、删除。改名会自动更新该分类下的便签；删除分类后，里面的便签会归入「未分类」（便签本身不会删除）。</text>
      </view>

      <!-- 新增分类 -->
      <view class="add-row">
        <view class="add-input-wrap">
          <input
            v-model="newTagName"
            class="add-input"
            type="text"
            maxlength="10"
            placeholder="输入新分类名称（最多 10 字）"
            placeholder-class="input-placeholder"
            confirm-type="done"
            :disabled="busy"
            @confirm="submitAdd"
          />
        </view>
        <view
          class="add-btn"
          :class="{ 'add-btn-disabled': busy || !newTagName.trim() }"
          hover-class="add-btn-hover"
          @click="submitAdd"
        >
          添加
        </view>
      </view>

      <!-- 分类列表 -->
      <scroll-view scroll-y class="tag-scroll">
        <view v-if="!noteTags.length" class="empty-tip">当前没有自定义分类，可以在上方添加</view>

        <view v-for="item in noteTags" :key="item" class="tag-row">
          <template v-if="editingName === item">
            <view class="rename-input-wrap">
              <input
                v-model="editingValue"
                class="rename-input"
                type="text"
                maxlength="10"
                placeholder="输入新名称"
                placeholder-class="input-placeholder"
                confirm-type="done"
                :disabled="busy"
                @confirm="submitRename"
              />
            </view>
            <view class="row-actions">
              <view class="action-btn primary-action" hover-class="btn-hover" @click="submitRename">保存</view>
              <view class="action-btn" hover-class="btn-hover" @click="cancelRename">取消</view>
            </view>
          </template>

          <template v-else>
            <view class="tag-left">
              <view class="tag-dot"></view>
              <text class="tag-name">{{ item }}</text>
              <text class="tag-count">{{ countFor(item) }} 张便签</text>
            </view>
            <view class="row-actions">
              <view class="action-btn primary-action" hover-class="btn-hover" @click="startRename(item)">改名</view>
              <view class="action-btn danger-action" hover-class="btn-hover" @click="confirmDeleteTag(item)">删除</view>
            </view>
          </template>
        </view>
      </scroll-view>

      <view class="done-bar">
        <view class="done-btn" hover-class="add-btn-hover" @click="close">完成</view>
      </view>
    </view>
  </wd-popup>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useNoteTags } from '../composables/useNoteTags'
import { loadNotes, type IdeaNote } from '../composables/useIdeaNotes'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'changed', payload: { type: 'add' | 'rename' | 'delete'; oldName?: string; name?: string }): void
}>()

const { noteTags, addNoteTag, renameNoteTag, deleteNoteTag } = useNoteTags()

const newTagName = ref('')
const editingName = ref('')
const editingValue = ref('')
const busy = ref(false)
const notesSnapshot = ref<IdeaNote[]>(loadNotes())

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      newTagName.value = ''
      editingName.value = ''
      busy.value = false
      notesSnapshot.value = loadNotes()
    }
  }
)

const countFor = (name: string) => notesSnapshot.value.filter((n) => n.tag === name).length

const onModelUpdate = (val: boolean) => {
  if (!val) close()
}

const close = () => {
  if (busy.value) return
  emit('update:modelValue', false)
}

const refreshNotesSnapshot = async () => {
  // 云端改名/删除已由后端改了便签，同步到本地后刷新数量快照
  await new Promise((resolve) => setTimeout(resolve, 80))
  notesSnapshot.value = loadNotes()
}

const submitAdd = async () => {
  if (busy.value) return
  busy.value = true
  try {
    const res = await addNoteTag(newTagName.value)
    if (res.ok && res.name) {
      newTagName.value = ''
      await refreshNotesSnapshot()
      emit('changed', { type: 'add', name: res.name })
      uni.showToast({ title: '已添加分类', icon: 'success' })
    } else if (!res.ok) {
      uni.showToast({ title: res.message, icon: 'none' })
    }
  } finally {
    busy.value = false
  }
}

const startRename = (name: string) => {
  if (busy.value) return
  editingName.value = name
  editingValue.value = name
}

const cancelRename = () => {
  if (busy.value) return
  editingName.value = ''
  editingValue.value = ''
}

const submitRename = async () => {
  if (busy.value || !editingName.value) return
  const oldName = editingName.value
  busy.value = true
  try {
    const res = await renameNoteTag(oldName, editingValue.value)
    if (res.ok && res.name) {
      editingName.value = ''
      editingValue.value = ''
      await refreshNotesSnapshot()
      emit('changed', { type: 'rename', oldName, name: res.name })
      uni.showToast({ title: '分类已改名', icon: 'success' })
    } else if (!res.ok) {
      uni.showToast({ title: res.message, icon: 'none' })
    }
  } finally {
    busy.value = false
  }
}

const confirmDeleteTag = (name: string) => {
  if (busy.value) return
  const count = countFor(name)
  uni.showModal({
    title: `删除分类「${name}」？`,
    content:
      count > 0
        ? `该分类下有 ${count} 张便签，删除后它们会改为「未分类」，便签内容本身不会被删除。`
        : '删除后不影响已有便签内容，可在后续需要时重新新增。',
    confirmText: '删除',
    confirmColor: '#ef4444',
    success: async ({ confirm }) => {
      if (!confirm) return
      busy.value = true
      try {
        const res = await deleteNoteTag(name)
        if (res.ok) {
          await refreshNotesSnapshot()
          emit('changed', { type: 'delete', oldName: name })
          uni.showToast({ title: '分类已删除', icon: 'success' })
        } else {
          uni.showToast({ title: res.message, icon: 'none' })
        }
      } finally {
        busy.value = false
      }
    }
  })
}
</script>

<style scoped>
.manager-panel {
  padding: 32rpx 30rpx calc(28rpx + env(safe-area-inset-bottom));
  background-color: #ffffff;
  box-sizing: border-box;
}

.manager-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.manager-title {
  font-size: 34rpx;
  font-weight: 700;
  color: #1f2937;
}

.close-wrap {
  padding: 6rpx;
  display: flex;
  align-items: center;
}

.btn-hover {
  opacity: 0.6;
}

.hint-box {
  margin-top: 20rpx;
  padding: 18rpx 22rpx;
  border-radius: 16rpx;
  background-color: #f6f8fa;
}

.hint-text {
  font-size: 23rpx;
  line-height: 1.6;
  color: #6b7280;
}

.add-row {
  margin-top: 24rpx;
  display: flex;
  align-items: center;
  gap: 18rpx;
}

.add-input-wrap {
  flex: 1;
  height: 82rpx;
  padding: 0 22rpx;
  border: 2rpx solid #e5e7eb;
  border-radius: 16rpx;
  background-color: #f9fafb;
  display: flex;
  align-items: center;
  box-sizing: border-box;
}

.add-input {
  flex: 1;
  font-size: 27rpx;
  color: #1f2937;
}

.input-placeholder {
  font-size: 24rpx;
  color: #9ca3af;
}

.add-btn {
  width: 132rpx;
  height: 82rpx;
  border-radius: 16rpx;
  background-color: var(--wot-primary-6);
  color: #ffffff;
  font-size: 28rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.add-btn-disabled {
  opacity: 0.55;
}

.add-btn-hover {
  opacity: 0.85;
}

.tag-scroll {
  margin-top: 24rpx;
  max-height: 46vh;
}

.empty-tip {
  padding: 40rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: #9ca3af;
}

.tag-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 0;
  border-bottom: 2rpx solid #f3f4f6;
}

.tag-left {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.tag-dot {
  width: 14rpx;
  height: 14rpx;
  margin-right: 14rpx;
  border-radius: 50%;
  background-color: var(--wot-primary-6);
  flex-shrink: 0;
}

.tag-name {
  font-size: 28rpx;
  font-weight: 600;
  color: #1f2937;
  max-width: 260rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.tag-count {
  margin-left: 14rpx;
  font-size: 21rpx;
  color: #9ca3af;
  flex-shrink: 0;
}

.rename-input-wrap {
  flex: 1;
  height: 68rpx;
  margin-right: 16rpx;
  padding: 0 18rpx;
  border: 2rpx solid var(--wot-primary-6);
  border-radius: 12rpx;
  background-color: #ffffff;
  display: flex;
  align-items: center;
  box-sizing: border-box;
}

.rename-input {
  flex: 1;
  font-size: 27rpx;
  color: #1f2937;
}

.row-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.action-btn {
  padding: 8rpx 16rpx;
  margin-left: 8rpx;
  font-size: 25rpx;
  color: #6b7280;
}

.primary-action {
  color: var(--wot-primary-6);
  font-weight: 600;
}

.danger-action {
  color: #ef4444;
}

.done-bar {
  margin-top: 24rpx;
}

.done-btn {
  height: 86rpx;
  border-radius: 18rpx;
  background-color: var(--wot-primary-1);
  color: var(--wot-primary-6);
  font-size: 28rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
