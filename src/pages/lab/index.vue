<template>
  <wd-config-provider>
    <view class="page">
      <!-- 灵感火花脑洞卡片 -->
      <view class="prompt-card">
        <view class="prompt-head">
          <view class="prompt-label">
            <wd-icon name="bulb" size="30rpx" color="#ffffff" />
            <text class="prompt-label-text">灵感火花</text>
          </view>
          <view class="prompt-refresh" hover-class="prompt-refresh-hover" @click="nextPrompt">
            <wd-icon name="refresh" size="24rpx" color="#ffffff" />
            <text class="prompt-refresh-text">换一条</text>
          </view>
        </view>
        <text :key="promptIndex" class="prompt-text">{{ LAB_PROMPTS[promptIndex] }}</text>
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
import { onShow } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useDialog } from '@wot-ui/ui/components/wd-dialog'
import { useTheme } from '../../composables/useTheme'
import {
  LAB_PROMPTS,
  NOTE_TAGS,
  deleteNoteById,
  formatNoteTime,
  getNoteTilt,
  getPaperColor,
  loadNotes,
  toggleNotePin,
  type IdeaNote
} from '../../composables/useIdeaNotes'

const { themeVars } = useTheme()
useConfigProvider({ themeVars })

const dialog = useDialog()

const notes = ref<IdeaNote[]>(loadNotes())
const activeTag = ref('all')
const promptIndex = ref(0)
const enteringIds = ref<string[]>([])
const removingIds = ref<string[]>([])
let isFirstLoad = true
let animSeedIndex = 0

const filterOptions = [
  { key: 'all', label: '全部' },
  ...NOTE_TAGS.map((tag) => ({ key: tag, label: tag })),
  { key: '__untagged__', label: '未分类' }
]

onShow(() => {
  const prevIds = new Set(notes.value.map((item) => item.id))
  const fresh = loadNotes()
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
})

const getPaper = (key: string) => getPaperColor(key)

const nextPrompt = () => {
  let next = Math.floor(Math.random() * LAB_PROMPTS.length)
  if (next === promptIndex.value && LAB_PROMPTS.length > 1) {
    next = (next + 1) % LAB_PROMPTS.length
  }
  promptIndex.value = next
}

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
        notes.value = loadNotes()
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
      // 先播放“揉纸消散”动画，结束后再移除数据与磁盘图片
      removingIds.value = [...removingIds.value, note.id]
      setTimeout(() => {
        deleteNoteById(note.id)
        notes.value = notes.value.filter((item) => item.id !== note.id)
        removingIds.value = removingIds.value.filter((item) => item !== note.id)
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

.prompt-text {
  display: block;
  margin-top: 16rpx;
  font-size: 32rpx;
  font-weight: 700;
  line-height: 1.45;
  color: #ffffff;
  animation: flipText 0.38s ease;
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
