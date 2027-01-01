import { ref } from 'vue'
import { cloudAvailable, cloudRequest } from '../utils/request'
import { loadNotes, saveNotes, syncNotesFromCloud } from './useIdeaNotes'

export const DEFAULT_NOTE_TAGS = ['随手记', '生活记录', '待办事项']
const STORAGE_KEY = 'note_tags_config_v1'
const MAX_TAGS = 20
const MAX_TAG_CHARS = 10

function cleanTag(raw: unknown): string {
  return String(raw === undefined || raw === null ? '' : raw)
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
}

function charLen(text: string): number {
  return Array.from(text).length
}

function loadStoredTags(): string[] {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (Array.isArray(raw)) {
      const cleaned: string[] = []
      for (const item of raw) {
        const name = cleanTag(item)
        if (name && charLen(name) <= MAX_TAG_CHARS && !cleaned.includes(name)) cleaned.push(name)
      }
      if (cleaned.length === raw.length || raw.length === 0) return cleaned
    }
  } catch {
    // 忽略
  }
  return [...DEFAULT_NOTE_TAGS]
}

function saveStoredTags(list: string[]) {
  try {
    uni.setStorageSync(STORAGE_KEY, [...list])
  } catch {
    // 忽略
  }
}

// 模块级共享状态：便签主页、编辑页与分类管理弹窗实时同步
const noteTags = ref<string[]>(loadStoredTags())

// 更新本地缓存中便签的分类名（本地模式使用）
function applyLocalNotesTagChanges(renames: Record<string, string>, removed: string[]) {
  const notes = loadNotes().map((note) => {
    if (renames[note.tag]) return { ...note, tag: renames[note.tag] }
    if (removed.includes(note.tag)) return { ...note, tag: '' }
    return note
  })
  saveNotes(notes)
}

async function persistTags(
  nextTags: string[],
  extra: { renames?: Record<string, string>; removed?: string[] } = {}
): Promise<{ ok: boolean; message: string }> {
  const payload = { tags: nextTags, renames: extra.renames || {}, removed: extra.removed || [] }

  try {
    if (cloudAvailable.value) {
      await cloudRequest('/note-tags', { method: 'PUT', data: payload })
      noteTags.value = [...nextTags]
      saveStoredTags(nextTags)
      // 服务端已批量改好便签分类，拉取最新便签刷新本地镜像
      await syncNotesFromCloud().catch(() => {})
      return { ok: true, message: '' }
    }

    applyLocalNotesTagChanges(extra.renames || {}, extra.removed || [])
    noteTags.value = [...nextTags]
    saveStoredTags(nextTags)
    return { ok: true, message: '' }
  } catch (err: any) {
    return { ok: false, message: err?.message || '保存失败，请检查网络后重试' }
  }
}

export function useNoteTags() {
  const addNoteTag = async (rawName: string): Promise<{ ok: boolean; message: string; name?: string }> => {
    const name = cleanTag(rawName)
    const len = charLen(name)
    if (!len) return { ok: false, message: '请输入分类名称' }
    if (len > MAX_TAG_CHARS) return { ok: false, message: `分类名称最多 ${MAX_TAG_CHARS} 个字` }
    if (noteTags.value.includes(name)) return { ok: false, message: '该分类已存在' }
    if (noteTags.value.length >= MAX_TAGS) return { ok: false, message: `分类最多只能有 ${MAX_TAGS} 个` }

    const res = await persistTags([...noteTags.value, name])
    return res.ok ? { ok: true, message: '', name } : res
  }

  const renameNoteTag = async (
    oldName: string,
    rawNewName: string
  ): Promise<{ ok: boolean; message: string; name?: string }> => {
    const newName = cleanTag(rawNewName)
    const len = charLen(newName)
    if (!len) return { ok: false, message: '分类名称不能为空' }
    if (len > MAX_TAG_CHARS) return { ok: false, message: `分类名称最多 ${MAX_TAG_CHARS} 个字` }
    if (!noteTags.value.includes(oldName)) return { ok: false, message: '原分类不存在' }
    if (newName === oldName) return { ok: true, message: '', name: oldName }
    if (noteTags.value.includes(newName)) return { ok: false, message: '已有同名分类，请换一个名字' }

    const next = noteTags.value.map((item) => (item === oldName ? newName : item))
    const res = await persistTags(next, { renames: { [oldName]: newName } })
    return res.ok ? { ok: true, message: '', name: newName } : res
  }

  const deleteNoteTag = async (name: string): Promise<{ ok: boolean; message: string }> => {
    const next = noteTags.value.filter((item) => item !== name)
    return await persistTags(next, { removed: [name] })
  }

  // 云端同步分类配置：若云端从未自定义且本机改过则上传本机配置，否则以云端为准
  const syncNoteTagsFromCloud = async (): Promise<void> => {
    if (!cloudAvailable.value) return
    const res = await cloudRequest<{ tags: string[]; customized: boolean }>('/note-tags')
    if (!res.customized) {
      const local = noteTags.value
      const isLocalDefault =
        local.length === DEFAULT_NOTE_TAGS.length && local.every((t, i) => t === DEFAULT_NOTE_TAGS[i])
      if (!isLocalDefault) {
        await persistTags(local)
        return
      }
    }
    const serverTags = Array.isArray(res.tags) ? res.tags.map(cleanTag).filter(Boolean).slice(0, MAX_TAGS) : []
    noteTags.value = serverTags
    saveStoredTags(serverTags)
  }

  return {
    noteTags,
    addNoteTag,
    renameNoteTag,
    deleteNoteTag,
    syncNoteTagsFromCloud
  }
}
