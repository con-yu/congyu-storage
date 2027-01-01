import { cloudRequest, initCloud, uploadCloudImage } from '../utils/request'
import { loadNotes, normalizeTag, replaceNotesCache, type IdeaNote } from './useIdeaNotes'
import { loadAiModels, replaceAiModelsCache, type AiModelItem } from './useAiModels'
import { syncUserProfileFromCloud } from './useUserProfile'
import { useNoteTags } from './useNoteTags'

const MIGRATED_KEY = 'storage_cloud_migrated_v1'

let syncTask: Promise<boolean> | null = null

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

// 首次登录把本机已有的本地便签（含本地图片）与 AI 模型配置按 id 去重迁移到云端
async function migrateLocalOnce(): Promise<boolean> {
  if (uni.getStorageSync(MIGRATED_KEY)) return true

  // 1. 便签迁移
  const notesRes = await cloudRequest<{ notes: any[] }>('/notes')
  const serverNotes = notesRes.notes || []
  const serverNoteIds = new Set(serverNotes.map((item) => String(item.id)))
  const localNotes = loadNotes()

  for (const note of localNotes) {
    if (serverNoteIds.has(note.id)) continue
    const uploadedImages: string[] = []
    for (const image of note.images) {
      if (/^https?:\/\//.test(image)) {
        uploadedImages.push(image)
        continue
      }
      try {
        const url = await uploadCloudImage(image)
        uploadedImages.push(url)
      } catch {
        // 本机图片文件缺失时跳过该图，不影响便签其他内容迁移
      }
    }
    await cloudRequest('/notes', {
      method: 'POST',
      data: {
        id: note.id,
        content: note.content,
        remark: note.remark,
        images: uploadedImages,
        colorKey: note.colorKey,
        tag: note.tag,
        pinned: note.pinned,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt
      }
    })
  }

  // 2. AI 模型配置迁移（服务端列表顺序在前，本机独有的追加到末尾）
  const aiRes = await cloudRequest<{ models: AiModelItem[] }>('/ai-models')
  const serverModels = aiRes.models || []
  const serverModelIds = new Set(serverModels.map((item) => item.id))
  const missingLocalModels = loadAiModels().filter((item) => !serverModelIds.has(item.id))
  if (missingLocalModels.length) {
    await cloudRequest('/ai-models', {
      method: 'PUT',
      data: { models: [...serverModels, ...missingLocalModels] }
    })
  }

  uni.setStorageSync(MIGRATED_KEY, 1)
  return true
}

async function refreshMirrors(): Promise<void> {
  const [notesRes, aiRes] = await Promise.all([
    cloudRequest<{ notes: any[] }>('/notes'),
    cloudRequest<{ models: AiModelItem[] }>('/ai-models')
  ])
  replaceNotesCache((notesRes.notes || []).map(normalizeCloudNote))
  replaceAiModelsCache(aiRes.models || [])
}

async function doSync(): Promise<boolean> {
  const ok = await initCloud()
  if (!ok) return false
  try {
    // 同步全局头像昵称（若云端未设昵称而本机设过则顺带同步上云）
    await syncUserProfileFromCloud({ uploadLocalIfCloudDefault: true }).catch(() => {})
    // 同步自定义便签分类配置
    await useNoteTags().syncNoteTagsFromCloud().catch(() => {})
    await migrateLocalOnce()
    await refreshMirrors()
    return true
  } catch {
    return false
  }
}

// 页面 / 应用启动调用：未登录先静默登录，成功后做一次性迁移并刷新本地镜像缓存
export function syncCloudData(): Promise<boolean> {
  if (syncTask) return syncTask
  syncTask = doSync().finally(() => {
    syncTask = null
  })
  return syncTask
}
