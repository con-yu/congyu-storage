import { computed, ref } from 'vue'
import { cloudAvailable, cloudRequest } from '../utils/request'

export interface UserProfile {
  id: number | null
  nickname: string
  avatarUrl: string
  profileCustomized: boolean
}

const STORAGE_KEY = 'global_user_profile_v1'
const GUIDE_KEY = 'profile_guide_shown_v1'

let guideOpening = false

function loadLocalProfile(): UserProfile {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (raw && typeof raw === 'object') {
      return {
        id: Number(raw.id) || null,
        nickname: String(raw.nickname || ''),
        avatarUrl: String(raw.avatarUrl || ''),
        profileCustomized: Boolean(raw.profileCustomized)
      }
    }
  } catch {
    // 忽略本地读取异常
  }
  return { id: null, nickname: '', avatarUrl: '', profileCustomized: false }
}

const profile = ref<UserProfile>(loadLocalProfile())

function defaultNicknameFor(id: number | null): string {
  if (id) return `旅人_${String(id % 10000).padStart(4, '0')}`
  return '本地游客'
}

export const displayNickname = computed(() => profile.value.nickname.trim() || defaultNicknameFor(profile.value.id))
export const avatarInitial = computed(() => Array.from(displayNickname.value)[0] || '储')

const AVATAR_PALETTE = [
  { bg: '#e0f2fe', text: '#0284c7' },
  { bg: '#ede9fe', text: '#7c3aed' },
  { bg: '#dcfce7', text: '#16a34a' },
  { bg: '#fef3c7', text: '#d97706' },
  { bg: '#fce7f3', text: '#db2777' },
  { bg: '#e0e7ff', text: '#4f46e5' }
]

export function avatarStyleFor(name: string): { bg: string; text: string } {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 99991
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length]
}

const NAME_COLORS = ['#38bdf8', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb923c', '#2dd4bf']

export function nameColorFor(idOrName: string | number): string {
  const str = String(idOrName)
  let hash = 0
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) % 99991
  return NAME_COLORS[Math.abs(hash) % NAME_COLORS.length]
}

function saveProfileLocal() {
  try {
    uni.setStorageSync(STORAGE_KEY, { ...profile.value })
  } catch {
    // 忽略存储异常
  }
}

export function getUserProfileState() {
  return profile
}

// 云端拉取用户资料；如果云端还没设过昵称而本机设过，则把本机昵称/头像同步上云
export async function syncUserProfileFromCloud(
  options: { uploadLocalIfCloudDefault?: boolean } = {}
): Promise<UserProfile> {
  if (!cloudAvailable.value) return profile.value
  const localBefore = { ...profile.value }

  const res = await cloudRequest<{ user: any }>('/me')
  const u = res.user || {}
  const serverCustom = Boolean(u.profileCustomized)
  profile.value = {
    id: Number(u.id) || profile.value.id,
    nickname: String(u.nickname || ''),
    avatarUrl: String(u.avatarUrl || ''),
    profileCustomized: serverCustom
  }

  if (options.uploadLocalIfCloudDefault && !serverCustom && localBefore.profileCustomized && localBefore.nickname) {
    const payload: Record<string, string> = { nickname: localBefore.nickname }
    if (localBefore.avatarUrl && /^https:\/\//i.test(localBefore.avatarUrl)) payload.avatarUrl = localBefore.avatarUrl
    const saved = await cloudRequest<{ user: any }>('/me/profile', { method: 'PUT', data: payload })
    const su = saved.user || {}
    profile.value = {
      id: Number(su.id) || profile.value.id,
      nickname: String(su.nickname || ''),
      avatarUrl: String(su.avatarUrl || ''),
      profileCustomized: Boolean(su.profileCustomized)
    }
  }

  saveProfileLocal()
  return profile.value
}

export async function updateUserProfile(payload: {
  nickname?: string
  avatarUrl?: string
}): Promise<UserProfile> {
  if (cloudAvailable.value) {
    const res = await cloudRequest<{ user: any }>('/me/profile', { method: 'PUT', data: payload })
    const u = res.user || {}
    profile.value = {
      id: Number(u.id) || profile.value.id,
      nickname: String(u.nickname || ''),
      avatarUrl: String(u.avatarUrl || ''),
      profileCustomized: Boolean(u.profileCustomized)
    }
  } else {
    if (payload.nickname !== undefined) {
      profile.value.nickname = payload.nickname
      profile.value.profileCustomized = Boolean(payload.nickname.trim())
    }
    if (payload.avatarUrl !== undefined) profile.value.avatarUrl = payload.avatarUrl
  }
  saveProfileLocal()
  return profile.value
}

// 首次云端登录未自定义昵称时弹一次轻引导（通过全局事件通知页面打开资料编辑弹窗）
export function maybeShowProfileGuide() {
  if (!cloudAvailable.value || profile.value.profileCustomized) return
  try {
    if (uni.getStorageSync(GUIDE_KEY) || guideOpening) return
    uni.setStorageSync(GUIDE_KEY, 1)
  } catch {
    return
  }
  guideOpening = true
  uni.showModal({
    title: '完善头像和昵称',
    content: '设置头像和昵称后，在直播间发言、进房提示和成员列表里会展示你的名字与头像。',
    confirmText: '去设置',
    cancelText: '以后再说',
    success: ({ confirm }) => {
      guideOpening = false
      if (confirm) uni.$emit('open-profile-editor')
    },
    fail: () => {
      guideOpening = false
    }
  })
}
