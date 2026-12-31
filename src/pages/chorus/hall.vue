<template>
  <wd-config-provider>
    <view class="hall-page">
      <!-- 连接状态与在线人数 -->
      <view class="status-bar">
        <view class="conn-pill" @click="onConnPillClick">
          <view class="conn-dot" :class="connDotClass"></view>
          <text class="conn-text">{{ connStatusText }}</text>
          <text v-if="liveConnStatus !== 'online'" class="retry-text">点击重连</text>
        </view>
        <view class="refresh-btn" hover-class="press-hover" @click="refreshHall">
          <wd-icon name="refresh" size="28rpx" color="#cbd5e1" />
          <text class="refresh-text">刷新</text>
        </view>
      </view>

      <!-- 我的身份卡（可直接改头像昵称） -->
      <view class="me-card" hover-class="card-press" @click="openProfileEditor">
        <view class="me-avatar">
          <image v-if="profile.avatarUrl" :src="profile.avatarUrl" mode="aspectFill" class="avatar-img" />
          <view v-else class="avatar-fallback" :style="myAvatarStyle">{{ avatarInitial }}</view>
        </view>
        <view class="me-info">
          <view class="me-name-row">
            <text class="me-name">{{ displayNickname }}</text>
            <view class="me-tag">我</view>
          </view>
          <text class="me-sub">点击设置我的头像与昵称</text>
        </view>
        <text class="me-edit">编辑 ›</text>
      </view>

      <!-- 大厅成员头像墙 -->
      <view class="section-block">
        <view class="section-head">
          <view class="section-title-wrap">
            <text class="section-title">大厅成员</text>
            <view class="count-chip">{{ members.length }} 人在大厅</view>
          </view>
        </view>

        <view v-if="members.length" class="members-grid">
          <view
            v-for="item in members"
            :key="item.userId"
            class="member-cell"
            :class="{ 'member-in-room': Boolean(item.roomId) }"
            hover-class="member-hover"
            @click="onMemberClick(item)"
          >
            <view class="member-avatar-wrap">
              <image v-if="item.avatarUrl" :src="item.avatarUrl" mode="aspectFill" class="member-avatar" />
              <view
                v-else
                class="member-avatar-fallback"
                :style="{ backgroundColor: avatarStyleFor(item.nickname).bg, color: avatarStyleFor(item.nickname).text }"
              >{{ firstChar(item.nickname) }}</view>
              <view v-if="item.userId === liveUserId" class="self-badge">我</view>
            </view>
            <text class="member-name">{{ item.nickname }}</text>
            <text class="member-state" :class="{ 'state-busy': Boolean(item.roomId) }">{{ item.roomId ? '观看中' : '空闲' }}</text>
          </view>
        </view>
        <text v-else class="empty-sub">当前大厅只有你/还没有成员进入</text>
      </view>

      <!-- 正在直播列表 -->
      <view class="section-block">
        <view class="section-head">
          <view class="section-title-wrap">
            <text class="section-title">正在直播</text>
            <view class="count-chip live-count-chip">{{ rooms.length }} 间</view>
          </view>
        </view>

        <view v-if="rooms.length" class="room-list">
          <view
            v-for="room in rooms"
            :key="room.roomId"
            class="room-card"
            :class="{ 'room-mine': room.ownerId === liveUserId }"
            hover-class="card-press"
            @click="enterRoom(room.roomId)"
          >
            <view class="room-avatar-wrap">
              <image v-if="room.ownerAvatar" :src="room.ownerAvatar" mode="aspectFill" class="room-avatar" />
              <view
                v-else
                class="room-avatar-fallback"
                :style="{
                  backgroundColor: avatarStyleFor(room.ownerNickname).bg,
                  color: avatarStyleFor(room.ownerNickname).text
                }"
              >{{ firstChar(room.ownerNickname) }}</view>
            </view>

            <view class="room-info">
              <view class="room-title-row">
                <text class="room-title">{{ room.title }}</text>
                <view v-if="room.ownerId === liveUserId" class="mine-pill">我的</view>
              </view>
              <view class="room-meta">
                <view class="live-tag">
                  <text class="live-tag-text">LIVE</text>
                </view>
                <text class="room-host">{{ room.ownerNickname }} 的房间</text>
              </view>
              <text class="room-sub">{{ room.viewerCount }} 人在看 · {{ relativeTime(room.createdAt) }}开播</text>
            </view>

            <view class="arrow-wrap">
              <wd-icon name="down" size="30rpx" color="#64748b" />
            </view>
          </view>
        </view>

        <view v-else class="empty-live">
          <wd-icon name="video-camera" size="88rpx" color="#475569" />
          <text class="empty-title">大厅里还没有人开播</text>
          <text class="empty-sub">点击下方「开启我的直播间」，做今晚第一位主播</text>
        </view>
      </view>

      <!-- 底部主操作栏 -->
      <view class="bottom-bar">
        <view v-if="!myLiveRoom" class="open-main-btn" hover-class="primary-hover" @click="openOpenModal">
          <wd-icon name="plus" size="34rpx" color="#ffffff" />
          <text class="open-main-text">开启我的直播间</text>
        </view>
        <view v-else class="my-room-actions">
          <view class="enter-my-btn" hover-class="primary-hover" @click="enterRoom(myLiveRoom.roomId)">
            进入我的直播间
          </view>
          <view class="close-my-btn" hover-class="press-hover" @click="confirmCloseRoom(myLiveRoom.roomId)">
            结束直播
          </view>
        </view>
      </view>

      <!-- 开启直播间房名弹窗 -->
      <view v-if="openModalVisible" class="mask" @click="closeOpenModal">
        <view class="open-modal" @click.stop>
          <text class="open-modal-title">开启我的直播间</text>
          <text class="open-modal-sub">开一个属于你的直播间，大厅成员可以进来互动</text>
          <view class="open-input-box">
            <input
              v-model="openTitle"
              class="open-input"
              type="text"
              maxlength="40"
              placeholder="输入直播间名称"
              placeholder-class="dark-placeholder"
            />
          </view>
          <view class="open-modal-btns">
            <view class="open-cancel" hover-class="press-hover" @click="closeOpenModal">取消</view>
            <view class="open-confirm" :class="{ 'confirm-disabled': openingRoom }" hover-class="primary-hover" @click="confirmOpenRoom">
              {{ openingRoom ? '开播中…' : '确认开播' }}
            </view>
          </view>
        </view>
      </view>

      <user-profile-popup v-model="profilePopupVisible" />
      <wd-toast />
    </view>
  </wd-config-provider>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import { useConfigProvider } from '@wot-ui/ui'
import UserProfilePopup from '../../components/UserProfilePopup.vue'
import { useTheme } from '../../composables/useTheme'
import {
  avatarInitial,
  avatarStyleFor,
  displayNickname,
  getUserProfileState,
  maybeShowProfileGuide,
  syncUserProfileFromCloud
} from '../../composables/useUserProfile'
import { cloudAvailable, initCloud } from '../../utils/request'
import {
  ensureLiveConnected,
  getActiveLiveRoomId,
  liveConnStatus,
  liveUserId,
  onLiveEvent,
  reconnectLiveSocket,
  sendLiveMessage
} from '../../utils/liveSocket'

const { themeVars } = useTheme()
useConfigProvider({ themeVars })

interface HallMember {
  userId: number
  nickname: string
  avatarUrl: string
  roomId: string
  roomTitle: string
  statusText: string
}

interface LiveRoomCard {
  roomId: string
  ownerId: number
  ownerNickname: string
  ownerAvatar: string
  title: string
  viewerCount: number
  createdAt: number
}

const profile = getUserProfileState()
const rooms = ref<LiveRoomCard[]>([])
const members = ref<HallMember[]>([])
const profilePopupVisible = ref(false)
const openModalVisible = ref(false)
const openTitle = ref('')
const openingRoom = ref(false)
let pendingOpenReqId = ''
let unsubscribeLive: (() => void) | null = null

const connStatusText = computed(() => {
  if (liveConnStatus.value === 'online') return '大厅已连接'
  if (liveConnStatus.value === 'connecting') return '正在连接大厅…'
  return '未连接服务器'
})

const connDotClass = computed(() => {
  if (liveConnStatus.value === 'online') return 'dot-online'
  if (liveConnStatus.value === 'connecting') return 'dot-connecting'
  return 'dot-offline'
})

const myAvatarStyle = computed(() => {
  const s = avatarStyleFor(displayNickname.value)
  return { backgroundColor: s.bg, color: s.text }
})

const myLiveRoom = computed<LiveRoomCard | null>(() => {
  return rooms.value.find((item) => item.ownerId === liveUserId.value) || null
})

function firstChar(text: string) {
  return Array.from(String(text || '游'))[0] || '游'
}

function relativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - Number(ts || Date.now()))
  const min = Math.floor(diff / 60000)
  if (min < 1) return '刚刚'
  if (min < 60) return `${min} 分钟前`
  const hr = Math.floor(min / 60)
  return `${hr} 小时前`
}

function openProfileEditor() {
  profilePopupVisible.value = true
}

function onConnPillClick() {
  if (liveConnStatus.value !== 'online') retryConnect()
}

function retryConnect() {
  reconnectLiveSocket()
}

function refreshHall() {
  if (liveConnStatus.value === 'online') {
    sendLiveMessage({ type: 'ping', t: Date.now() })
    uni.showToast({ title: '大厅数据为实时推送', icon: 'none' })
  } else {
    ensureLiveConnected().catch((err) => {
      uni.showToast({ title: err?.message || '连接失败', icon: 'none' })
    })
  }
}

function onLiveMsg(msg: any) {
  if (!msg || typeof msg.type !== 'string') return
  if (msg.type === 'ready') {
    liveUserId.value = Number(msg.userId) || liveUserId.value
    rooms.value = Array.isArray(msg.rooms) ? msg.rooms : []
    members.value = Array.isArray(msg.members) ? msg.members : []
    syncUserProfileFromCloud().catch(() => {})
    return
  }
  if (msg.type === 'rooms-list') {
    rooms.value = Array.isArray(msg.rooms) ? msg.rooms : []
    return
  }
  if (msg.type === 'hall-members') {
    members.value = Array.isArray(msg.members) ? msg.members : []
    return
  }
  if (msg.type === 'room-opened') {
    if (msg.reqId && msg.reqId === pendingOpenReqId) {
      pendingOpenReqId = ''
      openingRoom.value = false
      openModalVisible.value = false
      if (msg.alreadyExists) {
        uni.showToast({ title: '你已有一间正在直播的房间', icon: 'none' })
      }
      enterRoom(String(msg.roomId))
    }
    return
  }
  if (msg.type === 'room-closed') {
    // 不在任何房间页内时给大厅轻提示，避免与房间页的结束弹窗叠加
    if (!getActiveLiveRoomId()) {
      uni.showToast({ title: msg.message || '直播间已结束', icon: 'none' })
    }
    return
  }
  if (msg.type === 'error' && msg.scope !== 'auth' && msg.scope !== 'chat' && !getActiveLiveRoomId()) {
    openingRoom.value = false
    uni.showToast({ title: msg.message || '操作失败', icon: 'none' })
  }
}

function openOpenModal() {
  if (liveConnStatus.value !== 'online') {
    uni.showToast({ title: '正在连接大厅，请稍后重试', icon: 'none' })
    ensureLiveConnected().catch(() => {})
    return
  }
  openTitle.value = `${displayNickname.value}的直播间`
  openModalVisible.value = true
}

function closeOpenModal() {
  if (openingRoom.value) return
  openModalVisible.value = false
}

function confirmOpenRoom() {
  if (openingRoom.value) return
  const title = openTitle.value.trim() || `${displayNickname.value}的直播间`
  const reqId = 'open_' + Date.now().toString(36)
  openingRoom.value = true
  pendingOpenReqId = reqId
  const ok = sendLiveMessage({ type: 'open_room', title, reqId })
  if (!ok) {
    openingRoom.value = false
    pendingOpenReqId = ''
    uni.showToast({ title: '发送失败，请检查连接', icon: 'none' })
  }
}

function enterRoom(roomId: string) {
  if (!roomId) return
  uni.navigateTo({ url: `/pages/chorus/room?roomId=${encodeURIComponent(roomId)}` })
}

function onMemberClick(item: HallMember) {
  if (item.roomId) {
    enterRoom(item.roomId)
  } else {
    uni.showToast({ title: `${item.nickname} 当前在大厅空闲`, icon: 'none' })
  }
}

function confirmCloseRoom(roomId: string) {
  uni.showModal({
    title: '结束我的直播？',
    content: '结束后观众会收到关播提示，房间保留最近活跃数据，超过 3 天自动清理。',
    confirmText: '结束直播',
    confirmColor: '#ef4444',
    success: ({ confirm }) => {
      if (confirm) sendLiveMessage({ type: 'close_room', roomId })
    }
  })
}

onLoad(() => {
  unsubscribeLive = onLiveEvent(onLiveMsg)
  uni.$on('open-profile-editor', openProfileEditor)
})

onShow(() => {
  ensureLiveConnected().catch(() => {})
  initCloud()
    .then((ok) => {
      if (ok) {
        return syncUserProfileFromCloud().then(() => {
          maybeShowProfileGuide()
        })
      }
    })
    .catch(() => {})

  // 若处于本地未连云端状态，提示需要开启调试
  if (!cloudAvailable.value) {
    setTimeout(() => {
      if (!cloudAvailable.value && liveConnStatus.value !== 'online') {
        uni.showToast({
          title: '请先在开发者工具开启「不校验合法域名」或真机开启调试模式',
          icon: 'none',
          duration: 3500
        })
      }
    }, 2000)
  }
})

onUnload(() => {
  uni.$off('open-profile-editor', openProfileEditor)
  if (unsubscribeLive) {
    unsubscribeLive()
    unsubscribeLive = null
  }
})
</script>

<style scoped>
.hall-page {
  min-height: 100vh;
  padding: 24rpx 28rpx 220rpx;
  box-sizing: border-box;
  background-color: #0c1424;
  background-image: radial-gradient(circle at 50% -10%, rgba(124, 58, 237, 0.22), transparent 55%);
}

.press-hover {
  opacity: 0.7;
}

.primary-hover {
  opacity: 0.85;
  transform: scale(0.98);
}

.card-press {
  opacity: 0.88;
  transform: scale(0.99);
}

.status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 22rpx;
}

.conn-pill {
  display: flex;
  align-items: center;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  background-color: rgba(255, 255, 255, 0.07);
}

.conn-dot {
  width: 14rpx;
  height: 14rpx;
  margin-right: 12rpx;
  border-radius: 50%;
}

.dot-online {
  background-color: #10b981;
  box-shadow: 0 0 12rpx rgba(16, 185, 129, 0.8);
}

.dot-connecting {
  background-color: #f59e0b;
}

.dot-offline {
  background-color: #ef4444;
}

.conn-text {
  font-size: 23rpx;
  color: #cbd5e1;
}

.retry-text {
  margin-left: 12rpx;
  font-size: 22rpx;
  color: #38bdf8;
}

.refresh-btn {
  display: flex;
  align-items: center;
  padding: 8rpx 16rpx;
}

.refresh-text {
  margin-left: 6rpx;
  font-size: 22rpx;
  color: #cbd5e1;
}

.me-card {
  display: flex;
  align-items: center;
  padding: 24rpx 28rpx;
  border-radius: 24rpx;
  background-color: rgba(255, 255, 255, 0.06);
  border: 2rpx solid rgba(255, 255, 255, 0.08);
}

.me-avatar {
  width: 96rpx;
  height: 96rpx;
  margin-right: 22rpx;
  border-radius: 50%;
  overflow: hidden;
}

.avatar-img {
  width: 100%;
  height: 100%;
}

.avatar-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40rpx;
  font-weight: 700;
}

.me-info {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.me-name-row {
  display: flex;
  align-items: center;
}

.me-name {
  font-size: 30rpx;
  font-weight: 700;
  color: #ffffff;
}

.me-tag {
  margin-left: 12rpx;
  padding: 2rpx 12rpx;
  font-size: 20rpx;
  color: var(--wot-primary-6);
  background-color: rgba(255, 255, 255, 0.85);
  border-radius: 999rpx;
}

.me-sub {
  margin-top: 8rpx;
  font-size: 22rpx;
  color: #94a3b8;
}

.me-edit {
  font-size: 24rpx;
  color: #94a3b8;
}

.section-block {
  margin-top: 34rpx;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20rpx;
}

.section-title-wrap {
  display: flex;
  align-items: center;
}

.section-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #f8fafc;
}

.count-chip {
  margin-left: 16rpx;
  padding: 4rpx 14rpx;
  font-size: 21rpx;
  color: #94a3b8;
  background-color: rgba(255, 255, 255, 0.08);
  border-radius: 999rpx;
}

.live-count-chip {
  color: #fb7185;
  background-color: rgba(244, 63, 94, 0.14);
}

.members-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
}

.member-cell {
  width: 128rpx;
  padding: 18rpx 8rpx 14rpx;
  border-radius: 20rpx;
  background-color: rgba(255, 255, 255, 0.05);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.member-in-room {
  background-color: rgba(56, 189, 248, 0.1);
  border: 2rpx solid rgba(56, 189, 248, 0.25);
  box-sizing: border-box;
}

.member-hover {
  opacity: 0.8;
}

.member-avatar-wrap {
  position: relative;
  width: 76rpx;
  height: 76rpx;
  border-radius: 50%;
  margin-bottom: 12rpx;
}

.member-avatar,
.member-avatar-fallback {
  width: 76rpx;
  height: 76rpx;
  border-radius: 50%;
}

.member-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32rpx;
  font-weight: 700;
}

.self-badge {
  position: absolute;
  right: -8rpx;
  bottom: -4rpx;
  padding: 0 8rpx;
  font-size: 18rpx;
  color: #ffffff;
  background-color: var(--wot-primary-6);
  border-radius: 999rpx;
  border: 2rpx solid #0c1424;
}

.member-name {
  max-width: 116rpx;
  font-size: 22rpx;
  color: #e2e8f0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.member-state {
  margin-top: 4rpx;
  font-size: 19rpx;
  color: #64748b;
}

.state-busy {
  color: #38bdf8;
}

.room-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.room-card {
  display: flex;
  align-items: center;
  padding: 26rpx 24rpx;
  border-radius: 24rpx;
  background-color: rgba(255, 255, 255, 0.06);
  border: 2rpx solid rgba(255, 255, 255, 0.07);
}

.room-mine {
  border-color: rgba(56, 189, 248, 0.45);
  background-color: rgba(56, 189, 248, 0.08);
}

.room-avatar-wrap {
  width: 92rpx;
  height: 92rpx;
  margin-right: 22rpx;
  flex-shrink: 0;
  border-radius: 24rpx;
  overflow: hidden;
}

.room-avatar,
.room-avatar-fallback {
  width: 92rpx;
  height: 92rpx;
}

.room-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38rpx;
  font-weight: 700;
}

.room-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.room-title-row {
  display: flex;
  align-items: center;
}

.room-title {
  font-size: 30rpx;
  font-weight: 700;
  color: #ffffff;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  max-width: 400rpx;
}

.mine-pill {
  margin-left: 12rpx;
  padding: 2rpx 12rpx;
  font-size: 19rpx;
  color: #38bdf8;
  background-color: rgba(56, 189, 248, 0.16);
  border-radius: 8rpx;
  flex-shrink: 0;
}

.room-meta {
  display: flex;
  align-items: center;
  margin-top: 12rpx;
}

.live-tag {
  padding: 2rpx 10rpx;
  border-radius: 6rpx;
  background-color: #e11d48;
  margin-right: 12rpx;
}

.live-tag-text {
  font-size: 18rpx;
  font-weight: 700;
  color: #ffffff;
}

.room-host {
  font-size: 23rpx;
  color: #cbd5e1;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.room-sub {
  margin-top: 8rpx;
  font-size: 21rpx;
  color: #94a3b8;
}

.arrow-wrap {
  transform: rotate(-90deg);
  margin-left: 12rpx;
}

.empty-live {
  padding: 72rpx 24rpx;
  border-radius: 24rpx;
  background-color: rgba(255, 255, 255, 0.03);
  border: 2rpx dashed rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
}

.empty-title {
  margin-top: 22rpx;
  font-size: 28rpx;
  font-weight: 600;
  color: #cbd5e1;
}

.empty-sub {
  margin-top: 12rpx;
  font-size: 23rpx;
  color: #64748b;
  text-align: center;
}

.bottom-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  padding: 20rpx 28rpx calc(24rpx + env(safe-area-inset-bottom));
  background-color: #0c1424;
  border-top: 2rpx solid rgba(255, 255, 255, 0.08);
}

.open-main-btn {
  height: 92rpx;
  border-radius: 22rpx;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  display: flex;
  align-items: center;
  justify-content: center;
}

.open-main-text {
  margin-left: 12rpx;
  font-size: 30rpx;
  font-weight: 700;
  color: #ffffff;
}

.my-room-actions {
  display: flex;
  gap: 20rpx;
}

.enter-my-btn {
  flex: 1.4;
  height: 92rpx;
  border-radius: 22rpx;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 700;
  color: #ffffff;
}

.close-my-btn {
  flex: 1;
  height: 92rpx;
  border-radius: 22rpx;
  border: 2rpx solid rgba(244, 63, 94, 0.6);
  color: #fb7185;
  font-size: 28rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 100;
  background-color: rgba(3, 7, 18, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx;
  box-sizing: border-box;
}

.open-modal {
  width: 100%;
  max-width: 620rpx;
  padding: 36rpx 32rpx;
  border-radius: 28rpx;
  background-color: #162036;
  box-sizing: border-box;
}

.open-modal-title {
  font-size: 32rpx;
  font-weight: 700;
  color: #ffffff;
}

.open-modal-sub {
  display: block;
  margin-top: 12rpx;
  font-size: 23rpx;
  color: #94a3b8;
}

.open-input-box {
  margin-top: 28rpx;
  height: 88rpx;
  padding: 0 22rpx;
  border-radius: 16rpx;
  background-color: rgba(255, 255, 255, 0.08);
  border: 2rpx solid rgba(255, 255, 255, 0.12);
  display: flex;
  align-items: center;
}

.open-input {
  flex: 1;
  font-size: 28rpx;
  color: #ffffff;
}

.dark-placeholder {
  color: #64748b;
}

.open-modal-btns {
  margin-top: 32rpx;
  display: flex;
  gap: 20rpx;
}

.open-cancel {
  flex: 1;
  height: 80rpx;
  border-radius: 16rpx;
  border: 2rpx solid rgba(255, 255, 255, 0.15);
  color: #cbd5e1;
  font-size: 27rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.open-confirm {
  flex: 1.3;
  height: 80rpx;
  border-radius: 16rpx;
  background: linear-gradient(135deg, var(--wot-primary-6), var(--wot-primary-5));
  color: #ffffff;
  font-size: 27rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.confirm-disabled {
  opacity: 0.6;
}
</style>
