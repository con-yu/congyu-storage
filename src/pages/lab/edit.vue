<template>
  <wd-config-provider>
    <view class="page">
      <!-- 实时纸张预览编辑卡 -->
      <view class="paper-card" :style="{ backgroundColor: paper.bg }">
        <view v-if="pinned" class="pin"></view>
        <view v-else class="tape"></view>

        <textarea
          v-model="content"
          class="content-input"
          :disabled="polishLoading"
          auto-height
          :maxlength="-1"
          :style="{ color: paper.text }"
          :placeholder-style="`color: ${paper.subText}`"
          :placeholder="polishLoading && !content ? 'AI 正在帮你润色文字…' : '在这里记下今天的想法、备忘或待办…'"
        />

        <view class="remark-box">
          <view class="remark-label">
            <wd-icon name="edit" size="22rpx" :color="paper.subText" />
            <text class="remark-label-text" :style="{ color: paper.subText }">备注</text>
          </view>
          <textarea
            v-model="remark"
            class="remark-input"
            auto-height
            :maxlength="-1"
            :style="{ color: paper.subText }"
            :placeholder-style="`color: ${paper.subText}; opacity: 0.7`"
            placeholder="补充一点备注、背景说明或下一步计划…（选填）"
          />
        </view>
      </view>

      <!-- AI 润色工具栏 -->
      <view class="ai-area">
        <view class="ai-toolbar">
          <view
            class="polish-btn"
            :class="{ 'polish-btn-loading': polishLoading }"
            hover-class="polish-btn-hover"
            @click="onAiPolish()"
          >
            <view class="polish-icon" :class="{ 'icon-spin': polishLoading }">
              <wd-icon name="brush" size="28rpx" color="var(--wot-primary-6)" />
            </view>
            <text class="polish-text">{{ polishLoading ? 'AI 润色中…' : `AI 润色 · ${selectedStyle.name}` }}</text>
          </view>

          <view
            v-if="undoStack.length && !polishLoading"
            class="undo-btn"
            hover-class="polish-btn-hover"
            @click="undoPolish"
          >
            <wd-icon name="undo" size="26rpx" color="#6b7280" />
            <text class="undo-text">撤销{{ undoStack.length > 1 ? `(${undoStack.length})` : '' }}</text>
          </view>
        </view>

        <view class="style-row">
          <view
            v-for="style in POLISH_STYLES"
            :key="style.key"
            class="style-chip"
            :class="{ 'style-chip-active': style.key === selectedStyleKey }"
            hover-class="style-chip-hover"
            @click="onSelectStyle(style.key)"
          >
            {{ style.name }}
          </view>
        </view>
      </view>

      <!-- 纸色选择 -->
      <view class="section-card">
        <text class="section-title">便签纸色</text>
        <view class="color-row">
          <view
            v-for="item in PAPER_COLORS"
            :key="item.key"
            class="color-ring"
            :style="{ borderColor: colorKey === item.key ? 'var(--wot-primary-6)' : 'transparent' }"
            @click="colorKey = item.key"
          >
            <view class="color-dot" :style="{ backgroundColor: item.bg }">
              <wd-icon v-if="colorKey === item.key" name="check" size="28rpx" :color="item.text" />
            </view>
          </view>
        </view>
      </view>

      <!-- 标签选择 -->
      <view class="section-card">
        <view class="section-head">
          <text class="section-title">便签分类</text>
          <view class="tag-manage-link" hover-class="btn-hover" @click="tagManagerVisible = true">
            <wd-icon name="settings" size="22rpx" color="var(--wot-primary-6)" />
            <text class="tag-manage-text">管理分类</text>
          </view>
        </view>
        <view class="tag-row">
          <view
            v-for="item in tagOptions"
            :key="item.value"
            class="tag-chip"
            :class="{ 'tag-chip-active': tag === item.value }"
            @click="tag = item.value"
          >
            {{ item.label }}
          </view>
        </view>
      </view>

      <!-- 图片九宫格 -->
      <view class="section-card">
        <view class="section-head">
          <text class="section-title">相关图片</text>
          <text class="section-count">{{ images.length }}/9</text>
        </view>
        <view class="img-grid">
          <view v-for="(img, idx) in images" :key="idx" class="img-item-wrap">
            <image class="img-item" :src="img" mode="aspectFill" @click="previewImage(idx)" />
            <view class="img-remove" @click.stop="removeImage(idx)">
              <wd-icon name="close" size="22rpx" color="#ffffff" />
            </view>
          </view>
          <view v-if="images.length < 9" class="img-add" hover-class="img-add-hover" @click="chooseImages">
            <wd-icon name="camera" size="48rpx" color="#9ca3af" />
            <text class="img-add-text">添加图片</text>
          </view>
        </view>
      </view>

      <!-- 置顶开关 -->
      <view class="section-card pin-row" @click="pinned = !pinned">
        <view class="pin-left">
          <wd-icon name="pushpin" size="34rpx" color="#e5484d" />
          <text class="pin-label">置顶这张便签</text>
        </view>
        <wd-switch v-model="pinned" @click.stop />
      </view>

      <!-- 底部操作栏 -->
      <view class="footer-bar">
        <view v-if="editingId" class="delete-btn" hover-class="btn-hover" @click="confirmDelete">
          <wd-icon name="delete" size="32rpx" color="#ef4444" />
          <text class="delete-text">删除</text>
        </view>
        <view class="save-wrap">
          <wd-button type="primary" size="large" block round @click="onSave">保存便签</wd-button>
        </view>
      </view>

      <note-tag-manager-popup v-model="tagManagerVisible" @changed="onTagsChanged" />
      <wd-dialog />
      <wd-toast />
    </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useDialog } from '@wot-ui/ui/components/wd-dialog'
import { useToast } from '@wot-ui/ui/components/wd-toast'
import NoteTagManagerPopup from '../../components/NoteTagManagerPopup.vue'
import { useTheme } from '../../composables/useTheme'
import {
  PAPER_COLORS,
  addNote,
  deleteNoteById,
  getPaperColor,
  loadNotes,
  persistImage,
  removeSavedImages,
  updateNote,
  type NoteDraft
} from '../../composables/useIdeaNotes'
import { useNoteTags } from '../../composables/useNoteTags'
import {
  loadAiModels,
  requestOpenAiChatStream,
  type StreamRequestHandle
} from '../../composables/useAiModels'
import { cloudAvailable, uploadCloudImage } from '../../utils/request'

const { themeVars } = useTheme()
useConfigProvider({ themeVars })

const toast = useToast()
const dialog = useDialog()

const MAX_IMAGES = 9

const editingId = ref('')
const content = ref('')
const remark = ref('')
const images = ref<string[]>([])
const colorKey = ref('cream')
const tag = ref('')
const pinned = ref(false)

// 原便签已有图片，用于保存时清理本次移除的图片文件
let originalImages: string[] = []

onLoad((query) => {
  const id = typeof query?.id === 'string' ? query.id : ''
  if (id) {
    const found = loadNotes().find((item) => item.id === id)
    if (found) {
      editingId.value = found.id
      content.value = found.content
      remark.value = found.remark
      images.value = [...found.images]
      colorKey.value = found.colorKey
      tag.value = found.tag
      pinned.value = found.pinned
      originalImages = [...found.images]
      uni.setNavigationBarTitle({ title: '编辑便签' })
      return
    }
  }
  // 新建便签默认随机一种纸色，更有惊喜感
  const randomPaper = PAPER_COLORS[Math.floor(Math.random() * PAPER_COLORS.length)]
  colorKey.value = randomPaper.key
  uni.setNavigationBarTitle({ title: '写便签' })
})

onUnload(() => {
  polishStream?.abort()
  polishStream = null
  toast.close()
})

const paper = computed(() => getPaperColor(colorKey.value))

// ---------------- AI 润色（多风格） ----------------

interface PolishStyle {
  key: string
  name: string
  instruction: string
}

const POLISH_STYLES: PolishStyle[] = [
  {
    key: 'natural',
    name: '自然通顺',
    instruction:
      '做轻度润色：修正错别字、标点和语病，让表达通顺自然、精炼有温度，尽量保留作者原本的措辞习惯。'
  },
  {
    key: 'concise',
    name: '精炼短句',
    instruction:
      '做精简润色：删去冗余字词和重复表达，把啰嗦的句子改得简洁利落、有节奏感，字数只减不增，短而有力。'
  },
  {
    key: 'literary',
    name: '文艺有画面',
    instruction:
      '做文艺润色：在保留原意基础上加入恰到好处的意象和画面感，让文字更有诗意与美感，清新自然不矫情，不要堆砌华丽辞藻。'
  },
  {
    key: 'humor',
    name: '轻松幽默',
    instruction:
      '做幽默润色：用轻松俏皮、带一点俏皮趣味的方式改写，让人会心一笑，保持自然真诚不尬聊，不要生硬玩梗或过度夸张。'
  },
  {
    key: 'formal',
    name: '清晰正式',
    instruction:
      '做正式润色：用清晰、条理分明、专业得体的书面表达重新组织句子，适合备忘录或工作记录，语气沉稳简洁。'
  }
]

const POLISH_STYLE_STORAGE_KEY = 'idea_lab_polish_style'
const savedStyleKey = uni.getStorageSync(POLISH_STYLE_STORAGE_KEY)
const selectedStyleKey = ref<string>(
  typeof savedStyleKey === 'string' && POLISH_STYLES.some((item) => item.key === savedStyleKey)
    ? savedStyleKey
    : 'natural'
)
const selectedStyle = computed<PolishStyle>(() => {
  return POLISH_STYLES.find((item) => item.key === selectedStyleKey.value) || POLISH_STYLES[0]
})

const polishLoading = ref(false)
const undoStack = ref<string[]>([])
const MAX_UNDO_STEPS = 10
let polishStream: StreamRequestHandle | null = null

const onSelectStyle = (key: string) => {
  if (polishLoading.value) return
  selectedStyleKey.value = key
  uni.setStorageSync(POLISH_STYLE_STORAGE_KEY, key)

  if (content.value.trim()) {
    runPolish()
  } else {
    const target = POLISH_STYLES.find((item) => item.key === key)
    toast.show({ msg: `已选「${target?.name || ''}」风格，写点正文后即可润色`, duration: 1800 })
  }
}

const onAiPolish = () => {
  if (!content.value.trim()) {
    toast.warning('先写点正文再让 AI 润色吧')
    return
  }
  runPolish()
}

const runPolish = async () => {
  if (polishLoading.value) return
  const source = content.value.trim()
  if (!source) return

  const defaultModel = loadAiModels()[0]
  if (!defaultModel) {
    dialog
      .confirm({
        title: '需要先配置 AI 模型',
        msg: '「AI 润色」使用你在「AI 模型接入」中配置的默认模型（列表第一位）。是否前往配置？',
        confirmButtonText: '去配置'
      })
      .then(() => {
        uni.navigateTo({ url: '/pages/ai-model/index' })
      })
      .catch(() => {})
    return
  }

  // 多步历史栈备份，可连续尝试多种风格后逐步还原
  undoStack.value = [...undoStack.value.slice(-(MAX_UNDO_STEPS - 1)), content.value]
  polishLoading.value = true
  content.value = ''

  const style = selectedStyle.value
  const contextHint = remark.value.trim()
    ? `（仅供你理解上下文、不要写进正文的背景备注：${remark.value.trim()}）`
    : ''

  const systemPrompt =
    `你是一个便签文字润色助手。${style.instruction}` +
    '硬性要求：严格保留原意和事实细节，不添加原文没有的信息，不改动原有换行结构，' +
    '不要添加标题、序号、引号、解释或任何前缀后缀，只输出润色后的便签正文本身。'

  const handle = requestOpenAiChatStream(
    defaultModel,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: source + contextHint }
    ],
    (fullText) => {
      content.value = fullText
    }
  )
  polishStream = handle
  const result = await handle.promise
  if (polishStream === handle) polishStream = null
  polishLoading.value = false

  if (result.ok && result.content.trim()) {
    content.value = result.content.trim()
    toast.show({ msg: `「${style.name}」润色完成，可换风格继续试`, duration: 1800 })
    return
  }

  // 失败只回退本次压栈的快照，保留更早的撤销记录
  content.value = undoStack.value.pop() ?? source
  if (result.error.includes('已取消')) return
  if (result.error.length > 42 || result.error.includes('合法域名')) {
    dialog.alert({
      title: 'AI 润色失败',
      msg: result.error,
      confirmButtonText: '知道了'
    })
  } else {
    toast.show({ msg: result.error, duration: 3000, position: 'middle' })
  }
}

const undoPolish = () => {
  if (!undoStack.value.length || polishLoading.value) return
  const snapshot = undoStack.value.pop()
  if (snapshot !== undefined) {
    content.value = snapshot
    toast.show({
      msg: undoStack.value.length ? '已撤销上一步，还能继续撤销' : '已还原最初的原稿',
      duration: 1600
    })
  }
}

const { noteTags } = useNoteTags()
const tagManagerVisible = ref(false)

const tagOptions = computed(() => [
  { label: '无标签', value: '' },
  ...noteTags.value.map((item) => ({ label: item, value: item }))
])

const onTagsChanged = (payload: { type: 'add' | 'rename' | 'delete'; oldName?: string; name?: string }) => {
  if (payload.type === 'rename' && payload.oldName && payload.name && tag.value === payload.oldName) {
    tag.value = payload.name
  } else if (payload.type === 'delete' && payload.oldName && tag.value === payload.oldName) {
    tag.value = ''
  }
}

const chooseImages = () => {
  const remain = MAX_IMAGES - images.value.length
  if (remain <= 0) {
    toast.show('最多添加 9 张图片')
    return
  }
  uni.chooseImage({
    count: remain,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      const rawPaths = res.tempFilePaths
      const allPaths = Array.isArray(rawPaths) ? rawPaths : rawPaths ? [rawPaths] : []
      const tempPaths = allPaths.slice(0, remain)
      if (!tempPaths.length) return

      if (cloudAvailable.value) {
        // 云端模式：直接上传到服务器，使用返回的 HTTPS 地址
        toast.loading('上传图片中…')
        Promise.all(tempPaths.map((filePath) => uploadCloudImage(filePath).catch(() => '')))
          .then((urls) => {
            const uploaded = urls.filter(Boolean)
            if (!uploaded.length) {
              toast.show({ msg: '图片上传失败，请检查网络后重试', position: 'middle' })
              return
            }
            images.value = [...images.value, ...uploaded].slice(0, MAX_IMAGES)
          })
          .finally(() => {
            toast.close()
          })
        return
      }

      // 本地模式：保存为小程序本地持久文件
      toast.loading('保存图片中…')
      Promise.all(tempPaths.map(persistImage))
        .then((savedPaths) => {
          images.value = [...images.value, ...savedPaths].slice(0, MAX_IMAGES)
        })
        .finally(() => {
          toast.close()
        })
    }
  })
}

const previewImage = (index: number) => {
  uni.previewImage({
    urls: images.value,
    current: index
  })
}

const removeImage = (index: number) => {
  images.value.splice(index, 1)
}

const onSave = async () => {
  if (polishLoading.value) {
    toast.show('正在润色中，请稍候再保存')
    return
  }
  if (!content.value.trim() && images.value.length === 0) {
    toast.warning('写点正文或加张图片再保存吧')
    return
  }
  const draft: NoteDraft = {
    content: content.value,
    remark: remark.value,
    images: [...images.value],
    colorKey: colorKey.value,
    tag: tag.value,
    pinned: pinned.value
  }

  try {
    if (editingId.value) {
      await updateNote(editingId.value, draft)
    } else {
      await addNote(draft)
    }
  } catch {
    toast.show({ msg: '保存失败，请检查网络后重试', position: 'middle' })
    return
  }

  // 本地模式：清理本次编辑中移除且未再引用的本地图片（云端模式由服务端自动清理）
  if (!cloudAvailable.value) {
    const removedFiles = originalImages.filter((path) => !images.value.includes(path))
    if (removedFiles.length) {
      removeSavedImages(removedFiles)
    }
  }

  uni.navigateBack()
}

const confirmDelete = () => {
  if (!editingId.value) return
  dialog
    .confirm({
      title: '删除这张便签？',
      msg: '便签和里面的图片都会被移除，不可恢复。',
      confirmButtonText: '删除'
    })
    .then(async () => {
      try {
        await deleteNoteById(editingId.value)
        uni.navigateBack()
      } catch {
        toast.show({ msg: '删除失败，请检查网络后重试', position: 'middle' })
      }
    })
    .catch(() => {})
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 36rpx 24rpx 200rpx;
  box-sizing: border-box;
  background-color: #f6f8fa;
  background-image: radial-gradient(#dde3ec 1.5rpx, transparent 1.5rpx);
  background-size: 32rpx 32rpx;
}

.paper-card {
  position: relative;
  padding: 44rpx 32rpx 32rpx;
  border-radius: 24rpx;
  box-shadow: 0 10rpx 26rpx rgba(31, 41, 55, 0.07);
  transition: background-color 0.25s ease;
}

.ai-area {
  margin-top: 22rpx;
  padding: 0 4rpx;
}

.ai-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.style-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
  margin-top: 20rpx;
}

.style-chip {
  padding: 10rpx 22rpx;
  font-size: 22rpx;
  color: #6b7280;
  background-color: #ffffff;
  border: 2rpx solid #eceef2;
  border-radius: 999rpx;
  transition: all 0.2s ease;
}

.style-chip-active {
  color: #ffffff;
  font-weight: 600;
  background-color: var(--wot-primary-6);
  border-color: var(--wot-primary-6);
}

.style-chip-hover {
  opacity: 0.8;
}

.polish-btn {
  display: flex;
  align-items: center;
  padding: 12rpx 26rpx;
  border-radius: 999rpx;
  background-color: #ffffff;
  border: 2rpx solid var(--wot-primary-3);
  box-shadow: 0 4rpx 12rpx rgba(15, 23, 42, 0.04);
}

.polish-btn-loading {
  opacity: 0.75;
}

.polish-btn-hover {
  background-color: var(--wot-primary-1);
}

.polish-icon {
  display: flex;
  align-items: center;
  justify-content: center;
}

.polish-icon.icon-spin {
  animation: polishSpin 1.1s linear infinite;
}

@keyframes polishSpin {
  to {
    transform: rotate(360deg);
  }
}

.polish-text {
  margin-left: 10rpx;
  font-size: 25rpx;
  font-weight: 600;
  color: var(--wot-primary-6);
}

.undo-btn {
  display: flex;
  align-items: center;
  padding: 12rpx 22rpx;
  border-radius: 999rpx;
  background-color: #ffffff;
  box-shadow: 0 4rpx 12rpx rgba(15, 23, 42, 0.03);
}

.undo-text {
  margin-left: 8rpx;
  font-size: 23rpx;
  color: #6b7280;
}

.tape {
  position: absolute;
  top: -16rpx;
  left: 50%;
  width: 128rpx;
  height: 34rpx;
  margin-left: -64rpx;
  background-color: rgba(255, 255, 255, 0.62);
  border-left: 2rpx dashed rgba(255, 255, 255, 0.9);
  border-right: 2rpx dashed rgba(255, 255, 255, 0.9);
  transform: rotate(-4deg);
  border-radius: 4rpx;
}

.pin {
  position: absolute;
  top: 14rpx;
  left: 50%;
  width: 30rpx;
  height: 30rpx;
  margin-left: -15rpx;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ff8a7a, #e5484d 70%);
  box-shadow: 2rpx 5rpx 8rpx rgba(0, 0, 0, 0.22);
}

.content-input {
  width: 100%;
  min-height: 120rpx;
  font-size: 32rpx;
  font-weight: 600;
  line-height: 1.5;
  box-sizing: border-box;
}

.remark-box {
  margin-top: 24rpx;
  padding-top: 20rpx;
  border-top: 2rpx dashed rgba(0, 0, 0, 0.12);
}

.remark-label {
  display: flex;
  align-items: center;
  margin-bottom: 10rpx;
}

.remark-label-text {
  margin-left: 8rpx;
  font-size: 22rpx;
  font-weight: 600;
}

.remark-input {
  width: 100%;
  min-height: 64rpx;
  font-size: 25rpx;
  line-height: 1.45;
  box-sizing: border-box;
}

.section-card {
  margin-top: 24rpx;
  padding: 30rpx;
  background-color: #ffffff;
  border-radius: 24rpx;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.section-title {
  font-size: 28rpx;
  font-weight: 600;
  color: #1f2937;
}

.section-count {
  font-size: 24rpx;
  color: #9ca3af;
}

.tag-manage-link {
  display: flex;
  align-items: center;
  padding: 4rpx 12rpx;
}

.tag-manage-text {
  margin-left: 6rpx;
  font-size: 24rpx;
  font-weight: 600;
  color: var(--wot-primary-6);
}

.color-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 24rpx;
}

.color-ring {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 84rpx;
  height: 84rpx;
  border-radius: 50%;
  border: 3rpx solid transparent;
  box-sizing: border-box;
  transition: border-color 0.2s ease;
}

.color-dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 62rpx;
  height: 62rpx;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1rpx rgba(0, 0, 0, 0.05);
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-top: 24rpx;
}

.tag-chip {
  padding: 10rpx 26rpx;
  font-size: 24rpx;
  color: #6b7280;
  background-color: #f6f7f9;
  border: 2rpx solid transparent;
  border-radius: 999rpx;
}

.tag-chip-active {
  color: var(--wot-primary-6);
  font-weight: 600;
  background-color: var(--wot-primary-1);
  border-color: var(--wot-primary-5);
}

.img-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20rpx;
  margin-top: 24rpx;
}

.img-item-wrap {
  position: relative;
  height: 200rpx;
}

.img-item {
  width: 100%;
  height: 100%;
  border-radius: 16rpx;
  background-color: #f3f4f6;
}

.img-remove {
  position: absolute;
  top: -12rpx;
  right: -12rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40rpx;
  height: 40rpx;
  border-radius: 50%;
  background-color: rgba(31, 41, 55, 0.72);
}

.img-add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 200rpx;
  border: 2rpx dashed #d1d5db;
  border-radius: 16rpx;
  background-color: #fafbfc;
}

.img-add-hover {
  background-color: #f3f4f6;
}

.img-add-text {
  margin-top: 10rpx;
  font-size: 22rpx;
  color: #9ca3af;
}

.pin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.pin-left {
  display: flex;
  align-items: center;
}

.pin-label {
  margin-left: 14rpx;
  font-size: 28rpx;
  font-weight: 500;
  color: #1f2937;
}

.footer-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 20rpx 28rpx calc(24rpx + env(safe-area-inset-bottom));
  background-color: #ffffff;
  box-shadow: 0 -4rpx 20rpx rgba(15, 23, 42, 0.05);
}

.delete-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 88rpx;
  padding: 0 26rpx;
  border-radius: 44rpx;
  background-color: #fef2f2;
}

.btn-hover {
  opacity: 0.75;
}

.delete-text {
  margin-left: 8rpx;
  font-size: 28rpx;
  font-weight: 500;
  color: #ef4444;
}

.save-wrap {
  flex: 1;
}
</style>
