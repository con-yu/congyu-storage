import { cloudAvailable, cloudRequest } from '../utils/request'

export interface IdeaNote {
  id: string
  content: string
  remark: string
  images: string[]
  colorKey: string
  tag: string
  pinned: boolean
  createdAt: number
  updatedAt: number
}

export interface PaperColor {
  key: string
  name: string
  bg: string
  text: string
  subText: string
}

export const PAPER_COLORS: PaperColor[] = [
  { key: 'cream', name: '奶油黄', bg: '#fff5d6', text: '#3d3315', subText: 'rgba(61,51,21,0.62)' },
  { key: 'mint', name: '薄荷绿', bg: '#dcf7ea', text: '#1d3b2b', subText: 'rgba(29,59,43,0.62)' },
  { key: 'pink', name: '樱花粉', bg: '#ffe5ee', text: '#4a202f', subText: 'rgba(74,32,47,0.62)' },
  { key: 'sky', name: '天空蓝', bg: '#e2f1ff', text: '#1b344c', subText: 'rgba(27,52,76,0.62)' },
  { key: 'lavender', name: '薰衣草紫', bg: '#eee7ff', text: '#31204a', subText: 'rgba(49,32,74,0.62)' },
  { key: 'peach', name: '暖杏橙', bg: '#ffe9dc', text: '#472a17', subText: 'rgba(71,42,23,0.62)' }
]

export function getPaperColor(key: string): PaperColor {
  return PAPER_COLORS.find((item) => item.key === key) || PAPER_COLORS[0]
}

// 分类列表改为用户在 useNoteTags.ts 中动态配置；此处保留旧标签映射兼容老数据

// 旧版本标签映射到新标签，保证已有便签标签仍匹配分类筛选
const LEGACY_TAG_MAP: Record<string, string> = {
  脑洞点子: '随手记',
  生活灵感: '生活记录',
  待实现: '待办事项'
}

export function normalizeTag(tag: string): string {
  const value = String(tag || '')
  return LEGACY_TAG_MAP[value] || value
}

const STORAGE_KEY = 'idea_lab_notes_v1'

function sortNotes(list: IdeaNote[]): IdeaNote[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updatedAt - a.updatedAt
  })
}

export function loadNotes(): IdeaNote[] {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (!raw || !Array.isArray(raw)) return []
    return sortNotes(
      raw
        .filter((item) => item && typeof item.id === 'string')
        .map((item) => ({
          id: item.id,
          content: item.content || '',
          remark: item.remark || '',
          images: Array.isArray(item.images) ? item.images : [],
          colorKey: item.colorKey || 'cream',
          tag: normalizeTag(item.tag || ''),
          pinned: Boolean(item.pinned),
          createdAt: Number(item.createdAt) || Date.now(),
          updatedAt: Number(item.updatedAt) || Date.now()
        }))
    )
  } catch {
    return []
  }
}

export function saveNotes(list: IdeaNote[]) {
  uni.setStorageSync(STORAGE_KEY, sortNotes(list))
}

// 云端同步用：用服务端数据整体替换本地镜像缓存
export function replaceNotesCache(list: IdeaNote[]) {
  saveNotes(list)
}

function normalizeCloudNote(raw: any): IdeaNote {
  return {
    id: String(raw.id),
    content: typeof raw.content === 'string' ? raw.content : '',
    remark: typeof raw.remark === 'string' ? raw.remark : '',
    images: Array.isArray(raw.images) ? raw.images.map(String) : [],
    colorKey: raw.colorKey || 'cream',
    tag: normalizeTag(raw.tag || ''),
    pinned: Boolean(raw.pinned),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now()
  }
}

export async function syncNotesFromCloud(): Promise<IdeaNote[] | null> {
  if (!cloudAvailable.value) return null
  try {
    const res = await cloudRequest<{ notes: any[] }>('/notes')
    const list = (res.notes || []).map(normalizeCloudNote)
    saveNotes(list)
    return list
  } catch {
    return null
  }
}

export function createNoteId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

// 根据 id 生成固定的微倾斜角（-1.8° ~ 1.8°），避免渲染时角度乱跳
export function getNoteTilt(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 9973
  }
  const n = ((hash % 31) - 15) * 0.12
  return Math.round(n * 10) / 10
}

export function formatNoteTime(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const isToday = date.toDateString() === now.toDateString()
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const isYesterday = date.toDateString() === yesterday.toDateString()
  const hm = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  if (isToday) return `今天 ${hm}`
  if (isYesterday) return `昨天 ${hm}`
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// 将临时图片路径保存为小程序本地持久文件，重启后不丢失
export function persistImage(tempFilePath: string): Promise<string> {
  return new Promise((resolve) => {
    uni.saveFile({
      tempFilePath,
      success: (res) => resolve(res.savedFilePath || tempFilePath),
      fail: () => resolve(tempFilePath)
    })
  })
}

// 清理不再使用的本地图片文件（跳过云端 HTTPS 地址；静默忽略非本地保存文件）
export function removeSavedImages(paths: string[]) {
  paths
    .filter((filePath) => typeof filePath === 'string' && !/^https?:\/\//.test(filePath))
    .forEach((filePath) => {
      try {
        uni.removeSavedFile({
          filePath,
          fail: () => {}
        })
      } catch {
        // 忽略非 wx.saveFile 保存的文件
      }
    })
}

export interface NoteDraft {
  content: string
  remark: string
  images: string[]
  colorKey: string
  tag: string
  pinned: boolean
}

function normalizeDraft(draft: NoteDraft): NoteDraft {
  return {
    content: draft.content.trim(),
    remark: draft.remark.trim(),
    images: [...draft.images],
    colorKey: draft.colorKey,
    tag: normalizeTag(draft.tag),
    pinned: draft.pinned
  }
}

export async function addNote(draft: NoteDraft): Promise<IdeaNote> {
  const payload = normalizeDraft(draft)

  if (cloudAvailable.value) {
    const res = await cloudRequest<{ note: any }>('/notes', { method: 'POST', data: payload })
    const note = normalizeCloudNote(res.note)
    saveNotes([note, ...loadNotes().filter((item) => item.id !== note.id)])
    return note
  }

  const now = Date.now()
  const note: IdeaNote = {
    id: createNoteId(),
    ...payload,
    createdAt: now,
    updatedAt: now
  }
  saveNotes([note, ...loadNotes()])
  return note
}

export async function updateNote(id: string, draft: NoteDraft): Promise<void> {
  const payload = normalizeDraft(draft)

  if (cloudAvailable.value) {
    const res = await cloudRequest<{ note: any }>(`/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      data: payload
    })
    const note = normalizeCloudNote(res.note)
    saveNotes([note, ...loadNotes().filter((item) => item.id !== id)])
    return
  }

  const list = loadNotes()
  const idx = list.findIndex((item) => item.id === id)
  if (idx === -1) return
  list[idx] = {
    ...list[idx],
    ...payload,
    updatedAt: Date.now()
  }
  saveNotes(list)
}

export async function deleteNoteById(id: string): Promise<void> {
  if (cloudAvailable.value) {
    await cloudRequest(`/notes/${encodeURIComponent(id)}`, { method: 'DELETE' })
    saveNotes(loadNotes().filter((item) => item.id !== id))
    return
  }

  const list = loadNotes()
  const target = list.find((item) => item.id === id)
  saveNotes(list.filter((item) => item.id !== id))
  if (target && target.images.length) {
    removeSavedImages(target.images)
  }
}

export async function toggleNotePin(id: string): Promise<void> {
  if (cloudAvailable.value) {
    const target = loadNotes().find((item) => item.id === id)
    if (!target) return
    const res = await cloudRequest<{ note: any }>(`/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      data: { pinned: !target.pinned }
    })
    const note = normalizeCloudNote(res.note)
    saveNotes([note, ...loadNotes().filter((item) => item.id !== id)])
    return
  }

  const list = loadNotes()
  const target = list.find((item) => item.id === id)
  if (!target) return
  target.pinned = !target.pinned
  target.updatedAt = Date.now()
  saveNotes(list)
}
