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

export const NOTE_TAGS = ['脑洞点子', '生活灵感', '待实现']

export const LAB_PROMPTS = [
  '如果给猫咪开一家咖啡馆，招牌菜会是什么？',
  '设计一把下雨天会自动夸你穿搭的雨伞。',
  '假如手机电量就是你今天的心情值，你现在百分之几？',
  '发明一种能存住味道的小瓶子，你最想装下什么气味？',
  '把今天听到的一句话，改写成科幻小说的第一句话。',
  '如果云朵可以按斤买，你会用它来做什么？',
  '给十年后的自己寄一个包裹，里面只能装三样东西。',
  '如果月亮是一家便利店的夜班店员，它最怕遇到什么客人？',
  '设计一款给植物玩的解闷玩具，它会长什么样？',
  '把你最近常走的一段路想象成游戏关卡，终极 Boss 是谁？',
  '如果冰箱会说话，它今晚最想吐槽你什么？',
  '发明一种颜色，专门用来形容周五下班那一刻的心情。'
]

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
          tag: item.tag || '',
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

// 清理不再使用的本地图片文件（静默忽略非本地保存文件）
export function removeSavedImages(paths: string[]) {
  paths.forEach((filePath) => {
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

export function addNote(draft: NoteDraft): IdeaNote {
  const now = Date.now()
  const note: IdeaNote = {
    id: createNoteId(),
    ...draft,
    content: draft.content.trim(),
    remark: draft.remark.trim(),
    createdAt: now,
    updatedAt: now
  }
  saveNotes([note, ...loadNotes()])
  return note
}

export function updateNote(id: string, draft: NoteDraft): void {
  const list = loadNotes()
  const idx = list.findIndex((item) => item.id === id)
  if (idx === -1) return
  list[idx] = {
    ...list[idx],
    ...draft,
    content: draft.content.trim(),
    remark: draft.remark.trim(),
    updatedAt: Date.now()
  }
  saveNotes(list)
}

export function deleteNoteById(id: string): void {
  const list = loadNotes()
  const target = list.find((item) => item.id === id)
  saveNotes(list.filter((item) => item.id !== id))
  if (target && target.images.length) {
    removeSavedImages(target.images)
  }
}

export function toggleNotePin(id: string): void {
  const list = loadNotes()
  const target = list.find((item) => item.id === id)
  if (!target) return
  target.pinned = !target.pinned
  target.updatedAt = Date.now()
  saveNotes(list)
}
