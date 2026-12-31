<template>
  <wd-config-provider>
    <view class="room-page">
      <!-- 顶部主播与观众信息 -->
      <view class="top-bar">
        <view class="host-block">
          <view class="host-avatar-wrap">
            <image v-if="roomInfo && roomInfo.ownerAvatar" :src="roomInfo.ownerAvatar" mode="aspectFill" class="host-avatar" />
            <view
              v-else
              class="host-avatar-fallback"
              :style="{
                backgroundColor: avatarStyleFor(hostName).bg,
                color: avatarStyleFor(hostName).text
              }"
            >{{ firstChar(hostName) }}</view>
          </view>
          <view class="host-meta">
            <view class="host-name-row">
              <text class="host-name">{{ hostName }}</text>
              <view class="live-pill"><text class="live-pill-text">LIVE</text></view>
            </view>
            <text class="room-subtitle">{{ roomInfo ? roomInfo.title : '正在进入直播间…' }}</text>
          </view>
        </view>

        <view class="top-right">
          <view class="online-pill" hover-class="tap-hover" @click="viewerPanelVisible = true">
            <wd-icon name="user" size="24rpx" color="#cbd5e1" />
            <text class="online-text">{{ roomCount }} 在看</text>
          </view>
          <view v-if="isOwner" class="host-more-btn" hover-class="tap-hover" @click="openHostMenu">
            <wd-icon name="more-vertical" size="34rpx" color="#ffffff" />
          </view>
        </view>
      </view>

      <!-- 连接状态条 -->
      <view v-if="liveConnStatus !== 'online' || !roomStateLoaded" class="conn-banner">
        <text class="conn-banner-text">
          {{ liveConnStatus === 'online' ? '正在同步房间数据…' : '连接断开，正在重连…' }}
        </text>
      </view>

      <!-- 舞台公屏 + 横向飘屏弹幕层 -->
      <view class="stage-wrap">
        <view class="stage-card" hover-class="stage-hover" @click="onStageClick">
          <view class="stage-head">
            <view class="stage-label-wrap">
              <wd-icon name="sound" size="26rpx" color="#c4b5fd" />
              <text class="stage-label">共享公屏</text>
            </view>
            <text class="stage-mode">{{ isOwner ? '点击编辑' : '仅主播可编辑' }}</text>
          </view>
          <view class="stage-content">{{ screenText || '主播还没有设置公屏内容' }}</view>
          <text v-if="screenEditor" class="stage-editor">最后编辑：{{ screenEditor }}</text>
        </view>

        <!-- 4 轨道飘屏弹幕：只飘实时新发聊天内容 -->
        <view class="dm-overlay">
          <view
            v-for="(lane, laneIndex) in lanes"
            :key="laneIndex"
            class="dm-lane"
            :style="{ top: laneIndex * 44 + 'rpx' }"
          >
            <view
              v-for="item in lane"
              :key="item.key"
              class="dm-item"
              :style="{ animationDuration: item.duration + 's' }"
            >
              <text class="dm-name" :style="{ color: item.color }">{{ item.nickname }}：</text>
              <text class="dm-text">{{ item.text }}</text>
            </view>
          </view>
        </view>
      </view>

      <!-- 弹幕列表（实时滚动 + XXX来了） -->
      <view class="feed-section">
        <view class="feed-head">
          <text class="feed-title">实时弹幕</text>
          <text class="feed-tip">长按弹幕可撤回 · 消息保留 3 天</text>
        </view>

        <scroll-view
          class="feed-scroll"
          scroll-y
          :scroll-into-view="scrollAnchorId"
          :scroll-with-animation="smoothScroll"
        >
          <view v-if="!messages.length && roomStateLoaded" class="feed-empty">还没有弹幕，来抢个沙发吧～</view>

          <view v-for="m in messages" :key="m.id" :id="'msg-' + m.id" @longpress="onMsgLongPress(m)">
            <!-- 进场提示 XXX 来了 -->
            <view v-if="m.kind === 'join'" class="join-row">
              <view class="join-pill">
                <text class="join-star">✦</text>
                <text class="join-name">{{ m.nickname }}</text>
                <text class="join-text">来了</text>
              </view>
            </view>

            <!-- 系统消息 -->
            <view v-else-if="m.kind === 'system'" class="sys-row">
              <text class="sys-text">{{ m.text }}</text>
            </view>

            <!-- 普通弹幕 -->
            <view v-else class="chat-row" :class="{ 'chat-revoked': m.revoked }">
              <image v-if="m.avatarUrl && !m.revoked" :src="m.avatarUrl" mode="aspectFill" class="chat-avatar" />
              <view
                v-else
                class="chat-avatar chat-avatar-fallback"
                :style="{ backgroundColor: avatarStyleFor(m.nickname || '游').bg, color: avatarStyleFor(m.nickname || '游').text }"
              >{{ m.revoked ? '·' : firstChar(m.nickname || '游') }}</view>

              <view class="chat-body">
                <view class="chat-name-row">
                  <text class="chat-name" :style="{ color: m.revoked ? '#64748b' : nameColorFor(m.userId || m.nickname) }">
                    {{ m.nickname }}
                  </text>
                  <view v-if="m.userId && roomInfo && m.userId === roomInfo.ownerId && !m.revoked" class="owner-badge">主播</view>
                  <text class="chat-time">{{ timeShort(m.createdAt) }}</text>
                </view>
                <view v-if="m.revoked" class="bubble-revoked">该弹幕已撤回</view>
                <view v-else class="bubble">
                  <text class="bubble-text">{{ m.text }}</text>
                </view>
              </view>
            </view>
          </view>

          <view id="feed-bottom" class="feed-anchor"></view>
        </scroll-view>
      </view>

      <!-- 底部输入发送栏 -->
      <view class="input-bar">
        <view class="chat-input-wrap">
          <input
            v-model="chatInput"
            class="chat-input"
            type="text"
            maxlength="60"
            placeholder="发条弹幕聊聊…"
            placeholder-class="dark-ph"
            confirm-type="send"
            :adjust-position="true"
            @confirm="sendChat"
          />
        </view>
        <view class="send-btn" :class="{ 'send-btn-disabled': !chatInput.trim() }" hover-class="send-hover" @click="sendChat">
          <text class="send-text">发送</text>
        </view>
      </view>

      <!-- 在线观众列表弹层 -->
      <view v-if="viewerPanelVisible" class="sheet-mask" @click="viewerPanelVisible = false">
        <view class="viewer-sheet" @click.stop>
          <view class="sheet-head">
            <text class="sheet-title">当前在看（{{ viewers.length }} 人）</text>
            <view class="sheet-close" @click="viewerPanelVisible = false">
              <wd-icon name="close" size="32rpx" color="#94a3b8" />
            </view>
          </view>
          <scroll-view scroll-y class="viewer-scroll">
            <view v-for="u in viewers" :key="u.userId" class="viewer-row">
              <image v-if="u.avatarUrl" :src="u.avatarUrl" mode="aspectFill" class="viewer-avatar" />
              <view
                v-else
                class="viewer-avatar viewer-avatar-fallback"
                :style="{ backgroundColor: avatarStyleFor(u.nickname).bg, color: avatarStyleFor(u.nickname).text }"
              >{{ firstChar(u.nickname) }}</view>
              <view class="viewer-info">
                <view class="viewer-name-row">
                  <text class="viewer-name">{{ u.nickname }}</text>
                  <view v-if="u.isOwner" class="owner-badge">主播</view>
                  <text class="viewer-device">{{ u.device === 'desktop' ? '电脑端' : '手机端' }}</text>
                </view>
                <text class="viewer-last">{{ u.lastActive ? '最近发言：' + relativeTime(u.lastActive) : '还未发言' }}</text>
              </view>
            </view>
          </scroll-view>
        </view>
      </view>

      <!-- 公屏编辑弹窗（仅房主） -->
      <view v-if="screenModalVisible" class="sheet-mask" @click="closeScreenModal">
        <view class="form-modal" @click.stop>
          <text class="form-title">编辑共享公屏</text>
          <view class="textarea-wrap">
            <textarea
              v-model="draftScreen"
              class="screen-textarea"
              maxlength="200"
              placeholder="输入要在公屏展示的主题内容…（最多 200 字）"
              placeholder-class="dark-ph"
            />
          </view>
          <text class="char-count">{{ charCount(draftScreen) }}/200</text>
          <view class="modal-btns">
            <view class="modal-cancel" hover-class="tap-hover" @click="closeScreenModal">取消</view>
            <view class="modal-save" hover-class="send-hover" @click="saveScreen">保存公屏</view>
          </view>
        </view>
      </view>

      <!-- 修改房名弹窗（仅房主） -->
      <view v-if="renameModalVisible" class="sheet-mask" @click="renameModalVisible = false">
        <view class="form-modal" @click.stop>
          <text class="form-title">修改房间名称</text>
          <view class="rename-input-box">
            <input v-model="draftTitle" class="rename-input" type="text" maxlength="40" placeholder="输入直播间名称" placeholder-class="dark-ph" />
          </view>
          <view class="modal-btns">
            <view class="modal-cancel" hover-class="tap-hover" @click="renameModalVisible = false">取消</view>
            <view class="modal-save" hover-class="send-hover" @click="saveTitle">保存</view>
          </view>
        </view>
      </view>
    </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import { useTheme } from '../../composables/useTheme'
import { avatarStyleFor, nameColorFor } from '../../composables/useUserProfile'
import {
  ensureLiveConnected,
  getActiveLiveRoomId,
  joinLiveRoom,
  leaveLiveRoom,
  liveConnStatus,
  liveUserId,
  onLiveEvent,
  sendLiveMessage
} from '../../utils/liveSocket'

const { themeVars } = useTheme()
useConfigProvider({ themeVars })

interface ChatMsg {
  id: string
  roomId: string
  userId: number | null
  kind: 'chat' | 'join' | 'system'
  text: string
  revoked: boolean
  nickname: string
  avatarUrl: string
  createdAt: number
}

interface DmItem {
  key: string
  nickname: string
  text: string
  color: string
  duration: number
}

const roomId = ref('')
const roomInfo = ref<any>(null)
const roomCount = ref(0)
const messages = ref<ChatMsg[]>([])
const viewers = ref<any[]>([])
const screenEditor = ref('')
const chatInput = ref('')
const roomStateLoaded = ref(false)
const scrollAnchorId = ref('')
const smoothScroll = ref(true)
const viewerPanelVisible = ref(false)
const screenModalVisible = ref(false)
const draftScreen = ref('')
const renameModalVisible = ref(false)
const draftTitle = ref('')

const lanes = ref<DmItem[][]>([[], [], [], []])
let laneCursor = 0
const laneTimers = new Set<ReturnType<typeof setTimeout>>()
let lastLocalChatAt = 0
let unsubscribeLive: (() => void) | null = null
let leaveModalOpen = false

const hostName = computed(() => roomInfo.value?.ownerNickname || '主播')
const isOwner = computed(() => Boolean(roomInfo.value?.isOwner))
const screenText = computed(() => roomInfo.value?.screenContent || '')

function firstChar(text: string) {
  return Array.from(String(text || '游'))[0] || '游'
}

function charCount(text: string) {
  return Array.from(String(text || '')).length
}

function timeShort(ts: number) {
  const d = new Date(Number(ts) || Date.now())
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}

function relativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - Number(ts || Date.now()))
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return '刚刚'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} 分钟前`
  return `${Math.floor(min / 60)} 小时前`
}

function scrollToBottom(instant = false) {
  smoothScroll.value = !instant
  nextTick(() => {
    scrollAnchorId.value = ''
    nextTick(() => {
      scrollAnchorId.value = 'feed-bottom'
      if (instant) {
        setTimeout(() => {
          smoothScroll.value = true
        }, 80)
      }
    })
  })
}

// ---------------- 横向飘屏弹幕 ----------------

function spawnDanmaku(m: ChatMsg) {
  // 最多同时保留 36 个在飞弹幕，防刷屏堆积
  const totalFlying = lanes.value.reduce((sum, lane) => sum + lane.length, 0)
  if (totalFlying >= 36) return

  // 优先挑选当前弹幕较少的轨道
  let laneIndex = laneCursor % 4
  for (let i = 0; i < 4; i++) {
    const candidate = (laneCursor + i) % 4
    if (lanes.value[candidate].length <= lanes.value[laneIndex].length) {
      laneIndex = candidate
    }
  }
  laneCursor = (laneIndex + 1) % 4

  const duration = Math.min(13, Math.max(7, 7 + charCount(m.text) * 0.08))
  const key = `${m.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
  const item: DmItem = {
    key,
    nickname: m.nickname,
    text: m.text,
    color: nameColorFor(m.userId || m.nickname),
    duration: Math.round(duration * 10) / 10
  }
  lanes.value[laneIndex].push(item)

  const timer = setTimeout(() => {
    laneTimers.delete(timer)
    const idx = lanes.value[laneIndex].findIndex((x) => x.key === key)
    if (idx !== -1) lanes.value[laneIndex].splice(idx, 1)
  }, (item.duration + 0.5) * 1000)
  laneTimers.add(timer)
}

function clearDanmaku() {
  lanes.value = [[], [], [], []]
  laneTimers.forEach((t) => clearTimeout(t))
  laneTimers.clear()
}

// ---------------- WS 消息处理 ----------------

function onRoomMsg(msg: any) {
  if (!msg || typeof msg.type !== 'string') return

  if (msg.type === 'room-state') {
    if (String(msg.roomId) !== roomId.value) return
    roomInfo.value = msg.room
    roomCount.value = Number(msg.count) || 0
    viewers.value = Array.isArray(msg.users) ? msg.users : []
    messages.value = (Array.isArray(msg.messages) ? msg.messages : []).slice()
    screenEditor.value = ''
    roomStateLoaded.value = true
    uni.setNavigationBarTitle({ title: String(msg.room?.title || '直播间').slice(0, 14) })
    scrollToBottom(true)
    return
  }

  if (msg.type === 'message') {
    const m = msg.msg as ChatMsg
    if (!m || String(m.roomId) !== roomId.value) return
    // 主播本人进房不显示「主播来了」提示
    if (m.kind === 'join' && roomInfo.value && m.userId === roomInfo.value.ownerId) return
    if (messages.value.some((item) => item.id === m.id)) return
    messages.value.push(m)
    if (messages.value.length > 300) {
      messages.value = messages.value.slice(-300)
    }
    scrollToBottom()
    if (m.kind === 'chat' && !m.revoked) {
      spawnDanmaku(m)
    }
    return
  }

  if (msg.type === 'revoke') {
    if (String(msg.roomId) !== roomId.value) return
    messages.value = messages.value.map((item) =>
      item.id === msg.id ? { ...item, revoked: true, text: '' } : item
    )
    return
  }

  if (msg.type === 'screen') {
    if (String(msg.roomId) !== roomId.value || !roomInfo.value) return
    roomInfo.value = { ...roomInfo.value, screenContent: String(msg.content || '') }
    screenEditor.value = String(msg.editorNickname || '')
    return
  }

  if (msg.type === 'room-info') {
    if (String(msg.roomId) !== roomId.value || !roomInfo.value) return
    const merged = { ...msg.room, isOwner: roomInfo.value.isOwner }
    roomInfo.value = merged
    uni.setNavigationBarTitle({ title: String(merged.title || '直播间').slice(0, 14) })
    return
  }

  if (msg.type === 'room-users') {
    if (String(msg.roomId) !== roomId.value) return
    viewers.value = Array.isArray(msg.users) ? msg.users : []
    roomCount.value = Number(msg.count ?? viewers.value.length)
    return
  }

  if (msg.type === 'room-cleared') {
    if (String(msg.roomId) !== roomId.value) return
    messages.value = [
      {
        id: 'sys-' + Date.now(),
        roomId: roomId.value,
        userId: null,
        kind: 'system',
        text: `${msg.by || '房主'} 清空了房间弹幕`,
        revoked: false,
        nickname: '',
        avatarUrl: '',
        createdAt: Date.now()
      }
    ]
    clearDanmaku()
    scrollToBottom()
    uni.showToast({ title: `${msg.by || '房主'} 清空了弹幕`, icon: 'none' })
    return
  }

  if (msg.type === 'room-closed') {
    if (String(msg.roomId) !== roomId.value) return
    roomStateLoaded.value = false
    clearDanmaku()
    leaveModalOpen = false
    uni.showModal({
      title: '直播已结束',
      content: msg.message || '主播已结束直播',
      showCancel: false,
      confirmText: '返回大厅',
      success: () => {
        leaveLiveRoom()
        uni.navigateBack({
          fail: () => {
            uni.redirectTo({ url: '/pages/chorus/hall' })
          }
        })
      }
    })
    leaveModalOpen = true
    return
  }

  if (msg.type === 'error' && msg.scope !== 'auth') {
    if (msg.code === 'room_not_live' || leaveModalOpen) return
    uni.showToast({ title: msg.message || '操作失败', icon: 'none' })
  }
}

// ---------------- 互动操作 ----------------

function sendChat() {
  const text = chatInput.value.trim()
  if (!text) return
  const now = Date.now()
  if (now - lastLocalChatAt < 800) {
    uni.showToast({ title: '发太快啦，歇一秒再发～', icon: 'none' })
    return
  }
  if (!roomStateLoaded.value || liveConnStatus.value !== 'online') {
    uni.showToast({ title: '房间连接中，请稍后再发', icon: 'none' })
    return
  }
  const ok = sendLiveMessage({ type: 'chat', text })
  if (ok) {
    lastLocalChatAt = now
    chatInput.value = ''
  } else {
    uni.showToast({ title: '发送失败，请检查连接', icon: 'none' })
  }
}

function onStageClick() {
  if (!roomInfo.value) return
  if (!isOwner.value) {
    uni.showToast({ title: '共享公屏仅主播可编辑', icon: 'none' })
    return
  }
  draftScreen.value = roomInfo.value.screenContent || ''
  screenModalVisible.value = true
}

function closeScreenModal() {
  screenModalVisible.value = false
}

function saveScreen() {
  const content = draftScreen.value.trim()
  sendLiveMessage({ type: 'edit-screen', roomId: roomId.value, content })
  screenModalVisible.value = false
}

function saveTitle() {
  const title = draftTitle.value.trim()
  if (!title) {
    uni.showToast({ title: '房间名称不能为空', icon: 'none' })
    return
  }
  sendLiveMessage({ type: 'room-settings', roomId: roomId.value, title })
  renameModalVisible.value = false
}

function openHostMenu() {
  uni.showActionSheet({
    itemList: ['修改房间名称', '修改共享公屏', '清空本房弹幕', '结束我的直播'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0) {
        draftTitle.value = roomInfo.value?.title || ''
        renameModalVisible.value = true
      } else if (tapIndex === 1) {
        onStageClick()
      } else if (tapIndex === 2) {
        uni.showModal({
          title: '清空本房弹幕？',
          content: '房间内当前所有弹幕消息将被清空，且不可恢复。',
          confirmText: '清空',
          confirmColor: '#ef4444',
          success: ({ confirm }) => {
            if (confirm) sendLiveMessage({ type: 'clear-room', roomId: roomId.value })
          }
        })
      } else if (tapIndex === 3) {
        confirmCloseRoom()
      }
    }
  })
}

function confirmCloseRoom() {
  uni.showModal({
    title: '结束我的直播？',
    content: '结束后房间内所有人将收到下播提示并返回大厅。',
    confirmText: '结束直播',
    confirmColor: '#ef4444',
    success: ({ confirm }) => {
      if (confirm) sendLiveMessage({ type: 'close_room', roomId: roomId.value })
    }
  })
}

function onMsgLongPress(m: ChatMsg) {
  if (m.kind !== 'chat' || m.revoked) return
  const actions: string[] = []
  const handlers: Array<() => void> = []

  actions.push('复制弹幕内容')
  handlers.push(() => {
    uni.setClipboardData({ data: m.text })
  })

  const myId = Number(liveUserId.value || 0)
  if (m.userId && m.userId === myId) {
    actions.push('撤回我的弹幕')
    handlers.push(() => sendLiveMessage({ type: 'revoke', id: m.id }))
  } else if (isOwner.value) {
    actions.push('删除该弹幕')
    handlers.push(() => sendLiveMessage({ type: 'revoke', id: m.id }))
  }

  uni.showActionSheet({
    itemList: actions,
    success: ({ tapIndex }) => {
      handlers[tapIndex]?.()
    }
  })
}

onLoad((query) => {
  roomId.value = typeof query?.roomId === 'string' ? query.roomId : ''
  unsubscribeLive = onLiveEvent(onRoomMsg)
})

onShow(() => {
  if (!roomId.value) return
  ensureLiveConnected()
    .then(() => {
      if (!roomStateLoaded.value) {
        joinLiveRoom(roomId.value, false)
      }
    })
    .catch((err) => {
      uni.showToast({ title: err?.message || '连接失败', icon: 'none' })
    })
})

onUnload(() => {
  clearDanmaku()
  if (getActiveLiveRoomId() === roomId.value) {
    leaveLiveRoom()
  }
  if (unsubscribeLive) {
    unsubscribeLive()
    unsubscribeLive = null
  }
})
</script>

<style scoped>
.room-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #0b1120;
  background-image: radial-gradient(circle at 50% 0%, rgba(124, 58, 237, 0.2), transparent 45%);
  overflow: hidden;
}

.tap-hover {
  opacity: 0.7;
}

.top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 26rpx 16rpx;
  flex-shrink: 0;
}

.host-block {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.host-avatar-wrap {
  width: 76rpx;
  height: 76rpx;
  margin-right: 18rpx;
  border-radius: 50%;
  overflow: hidden;
  border: 4rpx solid rgba(244, 63, 94, 0.8);
  flex-shrink: 0;
}

.host-avatar,
.host-avatar-fallback {
  width: 100%;
  height: 100%;
}

.host-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
  font-weight: 700;
}

.host-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.host-name-row {
  display: flex;
  align-items: center;
}

.host-name {
  font-size: 27rpx;
  font-weight: 700;
  color: #ffffff;
  max-width: 260rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.live-pill {
  margin-left: 12rpx;
  padding: 2rpx 12rpx;
  border-radius: 6rpx;
  background-color: #e11d48;
}

.live-pill-text {
  font-size: 19rpx;
  font-weight: 700;
  color: #ffffff;
}

.room-subtitle {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #94a3b8;
  max-width: 360rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.top-right {
  display: flex;
  align-items: center;
  margin-left: 14rpx;
}

.online-pill {
  display: flex;
  align-items: center;
  padding: 10rpx 18rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.1);
}

.online-text {
  margin-left: 8rpx;
  font-size: 23rpx;
  color: #e2e8f0;
}

.host-more-btn {
  margin-left: 16rpx;
  padding: 8rpx;
  display: flex;
  align-items: center;
}

.conn-banner {
  margin: 0 26rpx 10rpx;
  padding: 8rpx 18rpx;
  border-radius: 12rpx;
  background-color: rgba(245, 158, 11, 0.15);
}

.conn-banner-text {
  font-size: 21rpx;
  color: #fbbf24;
}

/* 舞台公屏 */
.stage-wrap {
  position: relative;
  margin: 8rpx 26rpx 20rpx;
  flex-shrink: 0;
}

.stage-card {
  min-height: 260rpx;
  padding: 24rpx 26rpx;
  border-radius: 26rpx;
  background: linear-gradient(160deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.95));
  border: 2rpx solid rgba(139, 92, 246, 0.35);
  box-shadow: 0 12rpx 30rpx rgba(0, 0, 0, 0.3);
  box-sizing: border-box;
}

.stage-hover {
  opacity: 0.92;
}

.stage-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.stage-label-wrap {
  display: flex;
  align-items: center;
}

.stage-label {
  margin-left: 8rpx;
  font-size: 22rpx;
  font-weight: 600;
  color: #c4b5fd;
}

.stage-mode {
  font-size: 20rpx;
  color: #94a3b8;
}

.stage-content {
  margin-top: 24rpx;
  font-size: 32rpx;
  font-weight: 700;
  line-height: 1.5;
  color: #ffffff;
  word-break: break-word;
  white-space: pre-wrap;
  min-height: 80rpx;
}

.stage-editor {
  display: block;
  margin-top: 16rpx;
  font-size: 20rpx;
  color: #94a3b8;
  text-align: right;
}

/* 横向飘屏弹幕层 */
.dm-overlay {
  position: absolute;
  left: 0;
  right: 0;
  top: 76rpx;
  bottom: 14rpx;
  pointer-events: none;
  overflow: hidden;
  z-index: 8;
  border-radius: 20rpx;
}

.dm-lane {
  position: absolute;
  left: 0;
  right: 0;
  height: 40rpx;
  pointer-events: none;
}

.dm-item {
  position: absolute;
  left: 100%;
  top: 0;
  white-space: nowrap;
  padding: 2rpx 20rpx;
  border-radius: 999rpx;
  background-color: rgba(2, 6, 23, 0.55);
  font-size: 25rpx;
  line-height: 1.5;
  will-change: transform;
  animation-name: dmFly;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}

.dm-name {
  font-weight: 600;
}

.dm-text {
  color: #ffffff;
  font-weight: 500;
}

@keyframes dmFly {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(calc(-100% - 100vw));
  }
}

/* 弹幕列表 */
.feed-section {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 26rpx;
  box-sizing: border-box;
}

.feed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12rpx;
  flex-shrink: 0;
}

.feed-title {
  font-size: 25rpx;
  font-weight: 600;
  color: #cbd5e1;
}

.feed-tip {
  font-size: 20rpx;
  color: #64748b;
}

.feed-scroll {
  flex: 1;
  min-height: 0;
  width: 100%;
}

.feed-empty {
  margin-top: 60rpx;
  text-align: center;
  font-size: 24rpx;
  color: #64748b;
}

.feed-anchor {
  height: 20rpx;
}

.join-row {
  margin: 14rpx 0 6rpx;
  display: flex;
}

.join-pill {
  display: flex;
  align-items: center;
  padding: 6rpx 18rpx;
  border-radius: 999rpx;
  background-color: rgba(251, 191, 36, 0.13);
}

.join-star {
  color: #fbbf24;
  font-size: 22rpx;
  margin-right: 6rpx;
}

.join-name {
  color: #fcd34d;
  font-size: 23rpx;
  font-weight: 600;
}

.join-text {
  margin-left: 8rpx;
  color: #fde68a;
  font-size: 23rpx;
}

.sys-row {
  margin: 14rpx 0;
  display: flex;
  justify-content: center;
}

.sys-text {
  font-size: 21rpx;
  color: #94a3b8;
  text-align: center;
}

.chat-row {
  display: flex;
  align-items: flex-start;
  margin-top: 20rpx;
}

.chat-revoked {
  opacity: 0.65;
}

.chat-avatar {
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  margin-right: 16rpx;
  flex-shrink: 0;
}

.chat-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
  font-weight: 700;
}

.chat-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.chat-name-row {
  display: flex;
  align-items: center;
}

.chat-name {
  font-size: 22rpx;
  font-weight: 600;
}

.owner-badge {
  margin-left: 10rpx;
  padding: 1rpx 10rpx;
  font-size: 18rpx;
  color: #fde047;
  background-color: rgba(250, 204, 21, 0.16);
  border-radius: 6rpx;
}

.chat-time {
  margin-left: 12rpx;
  font-size: 19rpx;
  color: #475569;
}

.bubble {
  margin-top: 8rpx;
  align-self: flex-start;
  max-width: 100%;
  padding: 12rpx 22rpx;
  border-radius: 6rpx 22rpx 22rpx 22rpx;
  background-color: rgba(255, 255, 255, 0.09);
  box-sizing: border-box;
}

.bubble-text {
  font-size: 27rpx;
  color: #f8fafc;
  line-height: 1.45;
  word-break: break-word;
}

.bubble-revoked {
  margin-top: 8rpx;
  font-size: 23rpx;
  font-style: italic;
  color: #64748b;
}

/* 底部输入栏 */
.input-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  padding: 16rpx 26rpx calc(20rpx + env(safe-area-inset-bottom));
  background-color: #0f172a;
  border-top: 2rpx solid rgba(255, 255, 255, 0.07);
  gap: 18rpx;
}

.chat-input-wrap {
  flex: 1;
  height: 78rpx;
  padding: 0 24rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.09);
  display: flex;
  align-items: center;
  box-sizing: border-box;
}

.chat-input {
  flex: 1;
  font-size: 27rpx;
  color: #ffffff;
}

.dark-ph {
  color: #64748b;
  font-size: 26rpx;
}

.send-btn {
  height: 78rpx;
  padding: 0 34rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.send-btn-disabled {
  opacity: 0.75;
}

.send-hover {
  opacity: 0.85;
}

.send-text {
  font-size: 27rpx;
  font-weight: 600;
  color: #ffffff;
}

/* 弹层 */
.sheet-mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 200;
  background-color: rgba(2, 6, 23, 0.72);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.viewer-sheet {
  max-height: 68vh;
  background-color: #141e33;
  border-radius: 32rpx 32rpx 0 0;
  padding: 30rpx 30rpx calc(32rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20rpx;
}

.sheet-title {
  font-size: 29rpx;
  font-weight: 700;
  color: #ffffff;
}

.sheet-close {
  padding: 8rpx;
}

.viewer-scroll {
  max-height: 48vh;
}

.viewer-row {
  display: flex;
  align-items: center;
  padding: 18rpx 0;
  border-bottom: 2rpx solid rgba(255, 255, 255, 0.06);
}

.viewer-avatar {
  width: 76rpx;
  height: 76rpx;
  border-radius: 50%;
  margin-right: 20rpx;
}

.viewer-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
  font-weight: 700;
}

.viewer-info {
  display: flex;
  flex-direction: column;
}

.viewer-name-row {
  display: flex;
  align-items: center;
}

.viewer-name {
  font-size: 27rpx;
  font-weight: 600;
  color: #f1f5f9;
}

.viewer-device {
  margin-left: 14rpx;
  font-size: 20rpx;
  color: #94a3b8;
}

.viewer-last {
  margin-top: 6rpx;
  font-size: 21rpx;
  color: #64748b;
}

.form-modal {
  background-color: #141e33;
  border-radius: 32rpx 32rpx 0 0;
  padding: 32rpx 30rpx calc(36rpx + env(safe-area-inset-bottom));
}

.form-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #ffffff;
}

.textarea-wrap {
  margin-top: 24rpx;
  padding: 20rpx 22rpx;
  border-radius: 18rpx;
  background-color: rgba(255, 255, 255, 0.07);
  border: 2rpx solid rgba(255, 255, 255, 0.1);
}

.screen-textarea {
  width: 100%;
  min-height: 180rpx;
  font-size: 28rpx;
  color: #ffffff;
  line-height: 1.5;
  box-sizing: border-box;
}

.char-count {
  display: block;
  text-align: right;
  margin-top: 10rpx;
  font-size: 20rpx;
  color: #64748b;
}

.rename-input-box {
  margin-top: 24rpx;
  height: 84rpx;
  padding: 0 22rpx;
  border-radius: 16rpx;
  background-color: rgba(255, 255, 255, 0.07);
  border: 2rpx solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
}

.rename-input {
  flex: 1;
  font-size: 28rpx;
  color: #ffffff;
}

.modal-btns {
  margin-top: 30rpx;
  display: flex;
  gap: 20rpx;
}

.modal-cancel {
  flex: 1;
  height: 82rpx;
  border-radius: 16rpx;
  border: 2rpx solid rgba(255, 255, 255, 0.15);
  color: #cbd5e1;
  font-size: 28rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.modal-save {
  flex: 1.3;
  height: 82rpx;
  border-radius: 16rpx;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  color: #ffffff;
  font-size: 28rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
