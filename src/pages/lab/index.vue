<template>
  <wd-config-provider>
    <view class="page">
      <!-- 灵感火花脑洞卡片（AI 实时生成） -->
      <view class="prompt-card">
        <view class="prompt-head">
          <view class="prompt-label">
            <wd-icon name="bulb" size="30rpx" color="#ffffff" />
            <text class="prompt-label-text">灵感火花</text>
            <view class="prompt-ai-badge">AI 生成</view>
          </view>
          <view
            class="prompt-refresh"
            :class="{ 'prompt-refresh-disabled': promptLoading }"
            hover-class="prompt-refresh-hover"
            @click="nextPrompt"
          >
            <view class="refresh-icon-wrap" :class="{ 'icon-spin': promptLoading }">
              <wd-icon name="refresh" size="24rpx" color="#ffffff" />
            </view>
            <text class="prompt-refresh-text">{{ promptLoading ? '思考中' : '换一条' }}</text>
          </view>
        </view>
        <text
          :key="promptFlipKey"
          class="prompt-text"
          :class="{ 'prompt-thinking': promptLoading && !promptText }"
        >{{ promptLoading ? (promptText || 'AI 正在构思脑洞…') : promptText }}<text
          v-if="promptLoading && promptText"
          class="stream-cursor"
        >▍</text></text>
      </view>

      <!-- 分类筛选 -->
      <view class="filter-bar">
        <view
          v-for="item in filterOptions"
          :key="item.key"
          class="chip"
          :class="{ 'chip-active': activeTag === item.key }"
          @click="activeTag = item.key"
        >
          {{ item.label }}
        </view>
      </view>
      <view class="meta-bar">
        <text class="meta-hint">点击编辑 · 长按（或点 ⋮）置顶与删除</text>
        <text class="meta-count">{{ filteredNotes.length }} 张便签</text>
      </view>

      <!-- 双列错落拼贴墙 -->
      <view v-if="filteredNotes.length" class="wall">
        <view class="wall-col">
          <view
            v-for="note in columns.left"
            :key="note.id"
            class="note-card"
            :class="{
              'note-entering': enteringIds.includes(note.id),
              'note-removing': removingIds.includes(note.id)
            }"
            :style="cardStyle(note)"
            @click="goEdit(note.id)"
            @longpress="openActions(note)"
          >
            <view v-if="note.pinned" class="pin"></view>
            <view v-else class="tape"></view>

            <view class="note-content" :style="{ color: getPaper(note.colorKey).text }">{{ note.content }}</view>

            <!-- 图片区：1 张大图，多图 2x2 宫格 -->
            <image
              v-if="note.images.length === 1"
              class="note-img-single"
              :src="note.images[0]"
              mode="aspectFill"
              @click.stop="previewImages(note, 0)"
            />
            <view v-else-if="note.images.length > 1" class="note-img-grid">
              <view
                v-for="(img, idx) in note.images.slice(0, 4)"
                :key="idx"
                class="note-img-cell"
                @click.stop="previewImages(note, idx)"
              >
                <image class="note-img-thumb" :src="img" mode="aspectFill" />
                <view v-if="idx === 3 && note.images.length > 4" class="note-img-more">
                  +{{ note.images.length - 4 }}
                </view>
              </view>
            </view>

            <view
              v-if="note.remark"
              class="note-remark"
              :style="{ color: getPaper(note.colorKey).subText }"
            >{{ note.remark }}</view>

            <view class="note-footer">
              <text
                v-if="note.tag"
                class="note-tag"
                :style="{ color: getPaper(note.colorKey).subText }"
              >{{ note.tag }}</text>
              <text v-else></text>
              <view class="note-footer-right">
                <text class="note-time" :style="{ color: getPaper(note.colorKey).subText }">
                  {{ formatNoteTime(note.updatedAt) }}
                </text>
                <view class="more-btn" @click.stop="openActions(note)">
                  <wd-icon name="more-vertical" size="28rpx" :color="getPaper(note.colorKey).subText" />
                </view>
              </view>
            </view>
          </view>
        </view>

        <view class="wall-col">
          <view
            v-for="note in columns.right"
            :key="note.id"
            class="note-card"
            :class="{
              'note-entering': enteringIds.includes(note.id),
              'note-removing': removingIds.includes(note.id)
            }"
            :style="cardStyle(note)"
            @click="goEdit(note.id)"
            @longpress="openActions(note)"
          >
            <view v-if="note.pinned" class="pin"></view>
            <view v-else class="tape"></view>

            <view class="note-content" :style="{ color: getPaper(note.colorKey).text }">{{ note.content }}</view>

            <image
              v-if="note.images.length === 1"
              class="note-img-single"
              :src="note.images[0]"
              mode="aspectFill"
              @click.stop="previewImages(note, 0)"
            />
            <view v-else-if="note.images.length > 1" class="note-img-grid">
              <view
                v-for="(img, idx) in note.images.slice(0, 4)"
                :key="idx"
                class="note-img-cell"
                @click.stop="previewImages(note, idx)"
              >
                <image class="note-img-thumb" :src="img" mode="aspectFill" />
                <view v-if="idx === 3 && note.images.length > 4" class="note-img-more">
                  +{{ note.images.length - 4 }}
                </view>
              </view>
            </view>

            <view
              v-if="note.remark"
              class="note-remark"
              :style="{ color: getPaper(note.colorKey).subText }"
            >{{ note.remark }}</view>

            <view class="note-footer">
              <text
                v-if="note.tag"
                class="note-tag"
                :style="{ color: getPaper(note.colorKey).subText }"
              >{{ note.tag }}</text>
              <text v-else></text>
              <view class="note-footer-right">
                <text class="note-time" :style="{ color: getPaper(note.colorKey).subText }">
                  {{ formatNoteTime(note.updatedAt) }}
                </text>
                <view class="more-btn" @click.stop="openActions(note)">
                  <wd-icon name="more-vertical" size="28rpx" :color="getPaper(note.colorKey).subText" />
                </view>
              </view>
            </view>
          </view>
        </view>
      </view>

      <!-- 空状态 -->
      <view v-else class="empty">
        <wd-icon name="bulb" size="96rpx" color="#cbd5e1" />
        <text class="empty-title">{{ activeTag === 'all' ? '实验板还空着呢' : '这个分类下还没有便签' }}</text>
        <text class="empty-sub">{{ activeTag === 'all' ? '把脑子里一闪而过的想法贴上来吧' : '换个分类看看，或新建一张试试' }}</text>
        <view class="empty-btn">
          <wd-button v-if="activeTag === 'all'" type="primary" round @click="goEdit()">
            贴上第一张灵感
          </wd-button>
          <wd-button v-else type="primary" plain round @click="activeTag = 'all'">查看全部便签</wd-button>
        </view>
      </view>

      <!-- 悬浮新建按钮 -->
      <view class="fab" hover-class="fab-hover" @click="goEdit()">
        <wd-icon name="plus" size="52rpx" color="#ffffff" />
      </view>

      <wd-dialog />
      <wd-toast />
    </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onShow, onUnload } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useDialog } from '@wot-ui/ui/components/wd-dialog'
import { useToast } from '@wot-ui/ui/components/wd-toast'
import { useTheme } from '../../composables/useTheme'
import {
  NOTE_TAGS,
  deleteNoteById,
  formatNoteTime,
  getNoteTilt,
  getPaperColor,
  loadNotes,
  toggleNotePin,
  type IdeaNote
} from '../../composables/useIdeaNotes'
import {
  loadAiModels,
  requestOpenAiChatStream,
  type StreamRequestHandle
} from '../../composables/useAiModels'
import { syncCloudData } from '../../composables/useCloudSync'

const { themeVars } = useTheme()
useConfigProvider({ themeVars })

const dialog = useDialog()
const toast = useToast()

const notes = ref<IdeaNote[]>(loadNotes())
const activeTag = ref('all')
const enteringIds = ref<string[]>([])
const removingIds = ref<string[]>([])
let isFirstLoad = true
let animSeedIndex = 0

// ---------------- AI 灵感火花（流式 SSE 输出） ----------------

const PROMPT_CACHE_KEY = 'idea_lab_ai_prompt_cache'
const DEFAULT_PROMPT_HINT = '点右上角「换一条」，让 AI 帮你迸一个新脑洞吧 ✨'

const cachedPrompt = uni.getStorageSync(PROMPT_CACHE_KEY)
const promptText = ref<string>(typeof cachedPrompt === 'string' && cachedPrompt ? cachedPrompt : DEFAULT_PROMPT_HINT)
const promptLoading = ref(false)
const promptFlipKey = ref(0)
let activeStream: StreamRequestHandle | null = null

onUnload(() => {
  activeStream?.abort()
  activeStream = null
})

const cleanAiPrompt = (raw: string): string => {
  let s = raw.replace(/\s+/g, ' ').trim()
  // 去掉模型可能带的序号与前缀（如 “1.”、“脑洞：”、“Q:”）
  s = s.replace(/^(\d+[.、)]|[-•*])\s*/, '').trim()
  s = s.replace(/^(脑洞|灵感|创意|问题|问句)\s*[:：]\s*/, '').trim()
  // 去掉首尾成对引号或书名号
  const pairs: Array<[string, string]> = [
    ['「', '」'],
    ['“', '”'],
    ['"', '"'],
    ["'", "'"],
    ['《', '》']
  ]
  for (const [left, right] of pairs) {
    if (s.length >= 2 && s.startsWith(left) && s.endsWith(right)) {
      s = s.slice(left.length, s.length - right.length).trim()
      break
    }
  }
  return s
}

const showConfigGuide = () => {
  dialog
    .confirm({
      title: '需要先配置 AI 模型',
      msg: '灵感火花现在由 AI 实时生成。请先在「我的 → AI 模型接入」添加模型，并确认列表第一位是你想用的默认模型。',
      confirmButtonText: '去配置'
    })
    .then(() => {
      uni.navigateTo({ url: '/pages/ai-model/index' })
    })
    .catch(() => {})
}

const nextPrompt = async () => {
  if (promptLoading.value) return
  const defaultModel = loadAiModels()[0]
  if (!defaultModel) {
    showConfigGuide()
    return
  }

  const previousPrompt = promptText.value !== DEFAULT_PROMPT_HINT ? promptText.value : ''
  promptLoading.value = true
  promptText.value = ''
  promptFlipKey.value += 1

  const streamHandle = requestOpenAiChatStream(
    defaultModel,
    [
      {
        role: 'system',
        content:
          '你是一个充满想象力和生活情趣的脑洞创意官。请给出 1 条新颖、具体、有画面感的脑洞小问题或灵感点子，最好把日常事物和反常的想象结合在一起，轻松有趣，不要老套。要求：只输出这一条脑洞本身，控制在 20~45 个汉字以内，不要序号、不要引号、不要解释、不要任何前缀或 Markdown 格式。'
      },
      {
        role: 'user',
        content: previousPrompt
          ? `请生成一个和这条完全不同方向的新脑洞，避免重复或相似：「${previousPrompt}」`
          : '请给我一个新奇有趣的脑洞问题或灵感点子。'
      }
    ],
    (fullText) => {
      promptText.value = fullText
    }
  )
  activeStream = streamHandle
  const result = await streamHandle.promise
  if (activeStream === streamHandle) activeStream = null
  promptLoading.value = false

  if (result.ok) {
    const cleaned = cleanAiPrompt(result.content)
    if (!cleaned) {
      promptText.value = previousPrompt || DEFAULT_PROMPT_HINT
      toast.show({ msg: '这次模型返回为空，再点一次试试', position: 'middle' })
      return
    }
    promptText.value = cleaned
    uni.setStorageSync(PROMPT_CACHE_KEY, cleaned)
    return
  }

  // 失败或中途断网：已有流式部分内容则保留部分内容，否则恢复原脑洞
  const partial = cleanAiPrompt(result.content)
  if (partial && partial.length >= 8) {
    promptText.value = partial
    toast.show({ msg: '连接中断，已保留已生成的部分内容', duration: 2600, position: 'middle' })
    return
  }

  promptText.value = previousPrompt || DEFAULT_PROMPT_HINT
  if (result.error.includes('已取消')) return

  if (result.error.length > 42 || result.error.includes('合法域名')) {
    dialog.alert({
      title: 'AI 生成失败',
      msg: result.error,
      confirmButtonText: '知道了'
    })
  } else {
    toast.show({ msg: result.error, duration: 3000, position: 'middle' })
  }
}

const filterOptions = [
  { key: 'all', label: '全部' },
  ...NOTE_TAGS.map((tag) => ({ key: tag, label: tag })),
  { key: '__untagged__', label: '未分类' }
]

const applyNotes = (fresh: IdeaNote[]) => {
  const prevIds = new Set(notes.value.map((item) => item.id))
  const added: string[] = []
  fresh.forEach((item) => {
    if (isFirstLoad || !prevIds.has(item.id)) {
      added.push(item.id)
    }
  })
  notes.value = fresh
  enteringIds.value = Array.from(new Set([...enteringIds.value, ...added]))
  animSeedIndex = 0
  isFirstLoad = false
}

onShow(() => {
  // 先展示本地缓存实现秒开，云端登录/同步成功后自动刷新为最新数据
  applyNotes(loadNotes())
  syncCloudData()
    .then((ok) => {
      if (ok) applyNotes(loadNotes())
    })
    .catch(() => {})
})

const getPaper = (key: string) => getPaperColor(key)

const filteredNotes = computed(() => {
  return notes.value.filter((item) => {
    if (activeTag.value === 'all') return true
    if (activeTag.value === '__untagged__') return !item.tag
    return item.tag === activeTag.value
  })
})

// 按估算高度均衡分配到左右两列，形成真正的瀑布错落感
const columns = computed(() => {
  const left: IdeaNote[] = []
  const right: IdeaNote[] = []
  let leftWeight = 0
  let rightWeight = 0
  for (const note of filteredNotes.value) {
    const weight =
      note.content.length * 26 +
      note.remark.length * 20 +
      (note.images.length === 1 ? 220 : note.images.length > 1 ? 280 : 0) +
      120
    if (leftWeight <= rightWeight) {
      left.push(note)
      leftWeight += weight
    } else {
      right.push(note)
      rightWeight += weight
    }
  }
  return { left, right }
})

const cardStyle = (note: IdeaNote) => {
  const idx = animSeedIndex++
  return {
    backgroundColor: getPaper(note.colorKey).bg,
    '--rot': `${getNoteTilt(note.id)}deg`,
    animationDelay: `${Math.min(idx, 12) * 45}ms`
  } as Record<string, string>
}

const previewImages = (note: IdeaNote, current: number) => {
  uni.previewImage({
    urls: note.images,
    current
  })
}

const goEdit = (id?: string) => {
  uni.navigateTo({
    url: id ? `/pages/lab/edit?id=${id}` : '/pages/lab/edit'
  })
}

const openActions = (note: IdeaNote) => {
  if (removingIds.value.includes(note.id)) return
  uni.showActionSheet({
    itemList: [note.pinned ? '取消图钉置顶' : '钉到实验板顶部', '编辑便签', '删除便签'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0) {
        toggleNotePin(note.id)
          .then(() => {
            notes.value = loadNotes()
          })
          .catch(() => {
            toast.show({ msg: '操作失败，请检查网络后重试', position: 'middle' })
          })
      } else if (tapIndex === 1) {
        goEdit(note.id)
      } else if (tapIndex === 2) {
        confirmDelete(note)
      }
    }
  })
}

const confirmDelete = (note: IdeaNote) => {
  dialog
    .confirm({
      title: '丢掉这张灵感？',
      msg: '便签和里面的图片都会被移除，不可恢复。',
      confirmButtonText: '删除'
    })
    .then(() => {
      // 先播放“揉纸消散”动画，结束后再移除数据与磁盘/云端图片
      removingIds.value = [...removingIds.value, note.id]
      setTimeout(async () => {
        try {
          await deleteNoteById(note.id)
          notes.value = notes.value.filter((item) => item.id !== note.id)
        } catch {
          notes.value = loadNotes()
          toast.show({ msg: '删除失败，请检查网络后重试', position: 'middle' })
        } finally {
          removingIds.value = removingIds.value.filter((item) => item !== note.id)
        }
      }, 340)
    })
    .catch(() => {})
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 24rpx 24rpx 200rpx;
  box-sizing: border-box;
  background-color: #f6f8fa;
  background-image: radial-gradient(#dde3ec 1.5rpx, transparent 1.5rpx);
  background-size: 32rpx 32rpx;
}

.prompt-card {
  padding: 28rpx 30rpx 32rpx;
  border-radius: 24rpx;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  box-shadow: 0 12rpx 28rpx rgba(15, 23, 42, 0.1);
}

.prompt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.prompt-label {
  display: flex;
  align-items: center;
}

.prompt-label-text {
  margin-left: 10rpx;
  font-size: 24rpx;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.94);
  letter-spacing: 1rpx;
}

.prompt-ai-badge {
  margin-left: 14rpx;
  padding: 3rpx 14rpx;
  font-size: 19rpx;
  font-weight: 600;
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.22);
  border-radius: 999rpx;
}

.prompt-refresh {
  display: flex;
  align-items: center;
  padding: 6rpx 18rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.2);
}

.prompt-refresh-hover {
  opacity: 0.8;
}

.prompt-refresh-text {
  margin-left: 6rpx;
  font-size: 22rpx;
  color: #ffffff;
}

.prompt-refresh-disabled {
  opacity: 0.82;
}

.refresh-icon-wrap {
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

.prompt-text {
  display: block;
  margin-top: 16rpx;
  font-size: 32rpx;
  font-weight: 700;
  line-height: 1.45;
  color: #ffffff;
  animation: flipText 0.38s ease;
  transition: opacity 0.2s ease;
}

.prompt-thinking {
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

@keyframes flipText {
  0% {
    opacity: 0;
    transform: translateY(16rpx) scale(0.98);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin-top: 28rpx;
}

.chip {
  padding: 10rpx 24rpx;
  font-size: 24rpx;
  color: #6b7280;
  background-color: #ffffff;
  border-radius: 999rpx;
  border: 2rpx solid #eceef2;
  transition: all 0.2s ease;
}

.chip-active {
  color: #ffffff;
  font-weight: 600;
  background-color: var(--wot-primary-6);
  border-color: var(--wot-primary-6);
}

.meta-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 20rpx 4rpx 20rpx;
}

.meta-hint,
.meta-count {
  font-size: 21rpx;
  color: #9ca3af;
}

.wall {
  display: flex;
  align-items: flex-start;
  gap: 22rpx;
}

.wall-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 26rpx;
}

.note-card {
  position: relative;
  padding: 34rpx 22rpx 18rpx;
  border-radius: 20rpx;
  box-shadow: 0 8rpx 20rpx rgba(31, 41, 55, 0.06);
  transform: rotate(var(--rot, 0deg));
  transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.22s ease;
}

/* 入场：贴纸落下回弹（backwards 避免动画结束后覆盖 :active 按压缩放） */
.note-entering {
  animation: stickIn 0.52s cubic-bezier(0.2, 0.85, 0.3, 1.15) backwards;
}

@keyframes stickIn {
  0% {
    opacity: 0;
    transform: translateY(-44rpx) scale(1.12) rotate(-7deg);
  }
  65% {
    opacity: 1;
    transform: translateY(6rpx) scale(0.96) rotate(2deg);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1) rotate(var(--rot, 0deg));
  }
}

/* 按压：像手指按住纸的一角，回正并微缩 */
.note-card:active {
  transform: rotate(0deg) scale(0.96);
  box-shadow: 0 16rpx 30rpx rgba(31, 41, 55, 0.13);
}

/* 删除：揉皱后旋转吸走 */
.note-removing {
  animation: crumbleOut 0.34s ease-in forwards;
  pointer-events: none;
}

@keyframes crumbleOut {
  0% {
    transform: scale(1) rotate(var(--rot, 0deg));
    opacity: 1;
  }
  35% {
    transform: scale(0.88, 0.92) rotate(7deg);
    opacity: 0.85;
  }
  100% {
    transform: scale(0.15) translateY(-80rpx) rotate(28deg);
    opacity: 0;
  }
}

.tape {
  position: absolute;
  top: -14rpx;
  left: 50%;
  width: 112rpx;
  height: 32rpx;
  margin-left: -56rpx;
  background-color: rgba(255, 255, 255, 0.62);
  border-left: 2rpx dashed rgba(255, 255, 255, 0.9);
  border-right: 2rpx dashed rgba(255, 255, 255, 0.9);
  transform: rotate(-4deg);
  box-shadow: 0 2rpx 5rpx rgba(0, 0, 0, 0.05);
  border-radius: 4rpx;
}

.pin {
  position: absolute;
  top: 10rpx;
  left: 50%;
  width: 28rpx;
  height: 28rpx;
  margin-left: -14rpx;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ff8a7a, #e5484d 70%);
  box-shadow: 2rpx 5rpx 8rpx rgba(0, 0, 0, 0.22);
}

.note-content {
  font-size: 28rpx;
  font-weight: 600;
  line-height: 1.45;
  word-break: break-word;
}

.note-img-single {
  width: 100%;
  height: 240rpx;
  margin-top: 16rpx;
  border-radius: 14rpx;
  background-color: rgba(255, 255, 255, 0.35);
}

.note-img-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10rpx;
  margin-top: 16rpx;
}

.note-img-cell {
  position: relative;
  width: 100%;
  height: 124rpx;
}

.note-img-thumb {
  width: 100%;
  height: 100%;
  border-radius: 10rpx;
  background-color: rgba(255, 255, 255, 0.35);
}

.note-img-more {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10rpx;
  background-color: rgba(0, 0, 0, 0.38);
  color: #ffffff;
  font-size: 28rpx;
  font-weight: 600;
}

.note-remark {
  margin-top: 16rpx;
  padding-top: 12rpx;
  border-top: 2rpx dashed rgba(0, 0, 0, 0.12);
  font-size: 23rpx;
  line-height: 1.4;
  word-break: break-word;
}

.note-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 18rpx;
}

.note-tag {
  padding: 4rpx 14rpx;
  font-size: 20rpx;
  background-color: rgba(255, 255, 255, 0.55);
  border-radius: 8rpx;
}

.note-footer-right {
  display: flex;
  align-items: center;
}

.note-time {
  font-size: 20rpx;
}

.more-btn {
  padding: 4rpx 0 4rpx 12rpx;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 0 80rpx;
}

.empty-title {
  margin-top: 28rpx;
  font-size: 30rpx;
  font-weight: 600;
  color: #475569;
}

.empty-sub {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #94a3b8;
}

.empty-btn {
  margin-top: 40rpx;
}

.fab {
  position: fixed;
  right: 36rpx;
  bottom: calc(60rpx + env(safe-area-inset-bottom));
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 108rpx;
  height: 108rpx;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  box-shadow: 0 14rpx 32rpx rgba(15, 23, 42, 0.2);
  transition: transform 0.25s ease;
}

.fab-hover {
  transform: rotate(90deg) scale(1.06);
}
</style>
