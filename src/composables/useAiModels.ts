import { cloudAvailable, cloudRequest } from '../utils/request'
import { logApiError, logApiRequest, logApiResponse } from '../utils/apiLog'

export interface AiProviderPreset {
  key: string
  name: string
  shortLabel: string
  badgeBg: string
  badgeColor: string
  baseUrl: string
  models: string[]
  docUrl: string
}

export const AI_PROVIDERS: AiProviderPreset[] = [
  {
    key: 'deepseek',
    name: '深度求索',
    shortLabel: 'DS',
    badgeBg: '#e6f0ff',
    badgeColor: '#2b5bff',
    baseUrl: 'https://api.deepseek.com/v1',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    docUrl: 'https://api-docs.deepseek.com/zh-cn/'
  },
  {
    key: 'siliconflow',
    name: '硅基流动',
    shortLabel: '硅',
    badgeBg: '#eef2ff',
    badgeColor: '#6366f1',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: ['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen2.5-7B-Instruct', 'Qwen/Qwen2.5-32B-Instruct'],
    docUrl: 'https://docs.siliconflow.cn/'
  },
  {
    key: 'qwen',
    name: '通义千问',
    shortLabel: '千',
    badgeBg: '#f3ebff',
    badgeColor: '#7c3aed',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
    docUrl: 'https://help.aliyun.com/zh/model-studio/'
  },
  {
    key: 'zhipu',
    name: '智谱 GLM',
    shortLabel: 'GLM',
    badgeBg: '#e8f3ff',
    badgeColor: '#2563eb',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: ['glm-4-flash', 'glm-4-air', 'glm-4-plus'],
    docUrl: 'https://open.bigmodel.cn/dev/api'
  },
  {
    key: 'moonshot',
    name: 'Kimi',
    shortLabel: 'K',
    badgeBg: '#eef2f5',
    badgeColor: '#1f2937',
    baseUrl: 'https://api.moonshot.cn/v1',
    models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
    docUrl: 'https://platform.moonshot.cn/docs'
  },
  {
    key: 'custom',
    name: '自定义',
    shortLabel: 'AI',
    badgeBg: '#f3f4f6',
    badgeColor: '#6b7280',
    baseUrl: '',
    models: [],
    docUrl: 'https://platform.openai.com/docs/api-reference/chat'
  }
]

export function getProviderPreset(key: string): AiProviderPreset {
  return AI_PROVIDERS.find((item) => item.key === key) || AI_PROVIDERS[0]
}

export interface AiModelItem {
  id: string
  providerKey: string
  providerName: string
  modelName: string
  apiKey: string
  baseUrl: string
  createdAt: number
  updatedAt: number
}

export interface AiModelDraft {
  id?: string
  providerKey: string
  providerName: string
  modelName: string
  apiKey: string
  baseUrl: string
}

const STORAGE_KEY = 'ai_models_v1'

export function loadAiModels(): AiModelItem[] {
  try {
    const raw = uni.getStorageSync(STORAGE_KEY)
    if (!Array.isArray(raw)) return []
    return raw
      .filter((item) => item && typeof item.id === 'string')
      .map((item) => ({
        id: item.id,
        providerKey: item.providerKey || 'custom',
        providerName: item.providerName || getProviderPreset(item.providerKey).name,
        modelName: item.modelName || '',
        apiKey: item.apiKey || '',
        baseUrl: item.baseUrl || '',
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Date.now()
      }))
  } catch {
    return []
  }
}

function saveAiModelsLocal(list: AiModelItem[]) {
  uni.setStorageSync(STORAGE_KEY, list)
}

// 云端同步用：用服务端数据整体替换本地镜像缓存
export function replaceAiModelsCache(list: AiModelItem[]) {
  saveAiModelsLocal(list)
}

function normalizeCloudAiModel(raw: any): AiModelItem {
  return {
    id: String(raw.id),
    providerKey: raw.providerKey || 'custom',
    providerName: raw.providerName || getProviderPreset(raw.providerKey).name,
    modelName: raw.modelName || '',
    apiKey: raw.apiKey || '',
    baseUrl: raw.baseUrl || '',
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now()
  }
}

export async function syncAiModelsFromCloud(): Promise<AiModelItem[] | null> {
  if (!cloudAvailable.value) return null
  try {
    const res = await cloudRequest<{ models: any[] }>('/ai-models')
    const list = (res.models || []).map(normalizeCloudAiModel)
    saveAiModelsLocal(list)
    return list
  } catch {
    return null
  }
}

// 保存完整有序列表（拖动排序 / 增删改均走这里）：云端可用时 PUT 同步，否则写本地
export async function saveAiModels(list: AiModelItem[]): Promise<AiModelItem[]> {
  if (cloudAvailable.value) {
    const res = await cloudRequest<{ models: any[] }>('/ai-models', {
      method: 'PUT',
      data: { models: list }
    })
    const saved = (res.models || []).map(normalizeCloudAiModel)
    saveAiModelsLocal(saved)
    return saved
  }
  saveAiModelsLocal(list)
  return list
}

export async function upsertAiModel(draft: AiModelDraft): Promise<{ list: AiModelItem[]; saved: AiModelItem }> {
  const list = loadAiModels()
  const now = Date.now()
  const normalizedBase = draft.baseUrl.trim().replace(/\/+$/, '')
  let saved: AiModelItem | null = null

  if (draft.id) {
    const idx = list.findIndex((item) => item.id === draft.id)
    if (idx !== -1) {
      list[idx] = {
        ...list[idx],
        providerKey: draft.providerKey,
        providerName: draft.providerName,
        modelName: draft.modelName.trim(),
        apiKey: draft.apiKey.trim(),
        baseUrl: normalizedBase,
        updatedAt: now
      }
      saved = list[idx]
    }
  }

  if (!saved) {
    // 新增模型放到列表末尾，拖动到第一位才成为默认模型
    saved = {
      id: now.toString(36) + Math.random().toString(36).slice(2, 7),
      providerKey: draft.providerKey,
      providerName: draft.providerName,
      modelName: draft.modelName.trim(),
      apiKey: draft.apiKey.trim(),
      baseUrl: normalizedBase,
      createdAt: now,
      updatedAt: now
    }
    list.push(saved)
  }

  const finalList = await saveAiModels(list)
  const finalSaved = finalList.find((item) => item.id === saved!.id) || saved
  return { list: finalList, saved: finalSaved }
}

export async function deleteAiModel(id: string): Promise<AiModelItem[]> {
  const next = loadAiModels().filter((item) => item.id !== id)
  return await saveAiModels(next)
}

export interface ConnectionTestResult {
  ok: boolean
  message: string
  latencyMs?: number
}

function normalizeChatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  if (trimmed.endsWith('/chat/completions')) return trimmed
  return `${trimmed}/chat/completions`
}

function extractErrorMessage(data: unknown, statusCode: number): string {
  let serverMsg = ''
  if (data && typeof data === 'object') {
    const obj = data as Record<string, any>
    if (obj.error && typeof obj.error.message === 'string') serverMsg = obj.error.message
    else if (typeof obj.message === 'string') serverMsg = obj.message
    else if (typeof obj.msg === 'string') serverMsg = obj.msg
  } else if (typeof data === 'string') {
    serverMsg = data.slice(0, 80)
  }

  const codeFallback: Record<number, string> = {
    400: '请求参数或模型名不正确',
    401: 'API Key 无效或已过期',
    403: '无权访问该模型（检查权限或余额）',
    404: '接口地址或模型名称不存在',
    429: '请求过于频繁或账户额度不足',
    500: '模型服务端内部错误',
    503: '模型服务繁忙，请稍后重试'
  }

  const fallback = codeFallback[statusCode] || '连接异常'
  const brief = serverMsg.trim().slice(0, 60)
  return brief ? `${fallback}：${brief}` : `${fallback}（HTTP ${statusCode}）`
}

// 本地直连 OpenAI 兼容接口测试连通性（BYOK，Key 仅发向用户配置的模型接口）
export function testAiModelConnection(
  item: Pick<AiModelItem, 'baseUrl' | 'modelName' | 'apiKey'>
): Promise<ConnectionTestResult> {
  const baseUrl = item.baseUrl.trim()
  const modelName = item.modelName.trim()
  const apiKey = item.apiKey.trim()

  if (!baseUrl) return Promise.resolve({ ok: false, message: '请先填写接口地址（Base URL）' })
  if (!modelName) return Promise.resolve({ ok: false, message: '请先填写模型名称' })
  if (!apiKey) return Promise.resolve({ ok: false, message: '请先输入 API Key' })

  const start = Date.now()
  const url = normalizeChatCompletionsUrl(baseUrl)
  const payload = {
    model: modelName,
    messages: [{ role: 'user' as const, content: 'Hi' }],
    max_tokens: 1,
    stream: false
  }

  return new Promise((resolve) => {
    logApiRequest('AI 连通性测试', 'POST', url, { apiKey, ...payload })
    uni.request({
      url,
      method: 'POST',
      timeout: 25000,
      header: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      data: payload,
      success: (res) => {
        const statusCode = res.statusCode || 0
        const latencyMs = Date.now() - start
        logApiResponse('AI 连通性测试', 'POST', url, statusCode, res.data, latencyMs)
        if (statusCode >= 200 && statusCode < 300) {
          resolve({ ok: true, message: `连接正常 · ${latencyMs}ms`, latencyMs })
          return
        }
        resolve({
          ok: false,
          message: extractErrorMessage(res.data, statusCode)
        })
      },
      fail: (err) => {
        logApiError('AI 连通性测试', 'POST', url, err)
        const errMsg = err?.errMsg || ''
        if (errMsg.includes('url not in domain list')) {
          resolve({
            ok: false,
            message: '域名未配置 request 合法域名（请在开发者工具开启“不校验合法域名”或真机开调试模式）'
          })
        } else if (errMsg.includes('timeout')) {
          resolve({ ok: false, message: '连接超时（25s），请检查接口地址或网络' })
        } else {
          resolve({ ok: false, message: '网络请求失败，请检查接口地址或网络连接' })
        }
      }
    })
  })
}

export interface OpenAiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface OpenAiChatResult {
  ok: boolean
  content: string
  error: string
}

function extractTextContent(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim()
  if (Array.isArray(raw)) {
    return raw
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object' && typeof (part as any).text === 'string') {
          return (part as any).text
        }
        return ''
      })
      .join('')
      .trim()
  }
  return ''
}

// 通用非流式对话请求（供需要 AI 能力的模块复用，也作为流式请求的非小程序端兜底）
export function requestOpenAiChat(
  model: Pick<AiModelItem, 'baseUrl' | 'modelName' | 'apiKey'>,
  messages: OpenAiChatMessage[],
  timeoutMs = 45000
): Promise<OpenAiChatResult> {
  const baseUrl = model.baseUrl.trim()
  const modelName = model.modelName.trim()
  const apiKey = model.apiKey.trim()

  if (!baseUrl || !modelName || !apiKey) {
    return Promise.resolve({ ok: false, content: '', error: '默认模型的接口地址、模型名或 API Key 未填写完整' })
  }

  const url = normalizeChatCompletionsUrl(baseUrl)
  const payload = {
    model: modelName,
    messages,
    stream: false
  }
  const start = Date.now()

  return new Promise((resolve) => {
    logApiRequest('AI 对话', 'POST', url, { apiKey, ...payload })
    uni.request({
      url,
      method: 'POST',
      timeout: timeoutMs,
      header: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      data: payload,
      success: (res) => {
        const statusCode = res.statusCode || 0
        logApiResponse('AI 对话', 'POST', url, statusCode, res.data, Date.now() - start)
        if (statusCode >= 200 && statusCode < 300) {
          const choices = (res.data as any)?.choices
          const text = Array.isArray(choices) && choices[0]
            ? extractTextContent(choices[0].message?.content)
            : ''
          if (text) {
            resolve({ ok: true, content: text, error: '' })
          } else {
            resolve({ ok: false, content: '', error: '模型未返回有效文本，请重试或更换默认模型' })
          }
          return
        }
        resolve({ ok: false, content: '', error: extractErrorMessage(res.data, statusCode) })
      },
      fail: (err) => {
        logApiError('AI 对话', 'POST', url, err)
        const errMsg = err?.errMsg || ''
        if (errMsg.includes('url not in domain list')) {
          resolve({
            ok: false,
            content: '',
            error: '域名未加入 request 合法域名：请在微信开发者工具勾选“不校验合法域名”后重试，或真机开启调试模式。'
          })
        } else if (errMsg.includes('timeout')) {
          resolve({ ok: false, content: '', error: `模型响应超时（${Math.round(timeoutMs / 1000)}s），推理模型耗时较长，可稍后重试或换一个响应更快的模型。` })
        } else {
          resolve({ ok: false, content: '', error: `网络请求失败（${errMsg || '未知错误'}），请检查网络或接口地址。` })
        }
      }
    })
  })
}

export interface StreamRequestHandle {
  promise: Promise<OpenAiChatResult>
  abort: () => void
}

// 纯 JS 增量 UTF-8 解码器：保留跨 chunk 的不完整字节，避免中文被 TCP 分包截断产生乱码
function createUtf8StreamDecoder() {
  let pending: number[] = []

  const bytesToString = (codes: number[]): string => {
    let result = ''
    for (let i = 0; i < codes.length; i++) {
      result += String.fromCharCode(codes[i])
    }
    return result
  }

  return {
    push(bytes: Uint8Array): string {
      const all = new Uint8Array(pending.length + bytes.length)
      all.set(pending, 0)
      all.set(bytes, pending.length)

      let i = 0
      const out: number[] = []
      while (i < all.length) {
        const b0 = all[i]
        let len = 1
        let cp = b0

        if (b0 < 0x80) {
          len = 1
          cp = b0
        } else if (b0 >= 0xc2 && b0 <= 0xdf) {
          len = 2
          cp = b0 & 0x1f
        } else if (b0 >= 0xe0 && b0 <= 0xef) {
          len = 3
          cp = b0 & 0x0f
        } else if (b0 >= 0xf0 && b0 <= 0xf4) {
          len = 4
          cp = b0 & 0x07
        } else {
          out.push(0xfffd)
          i++
          continue
        }

        if (i + len > all.length) {
          pending = Array.from(all.slice(i))
          return bytesToString(out)
        }

        let valid = true
        for (let j = 1; j < len; j++) {
          const bj = all[i + j]
          if ((bj & 0xc0) !== 0x80) {
            valid = false
            break
          }
          cp = (cp << 6) | (bj & 0x3f)
        }

        if (!valid) {
          out.push(0xfffd)
          i++
          continue
        }

        if (cp > 0xffff) {
          const u = cp - 0x10000
          out.push(0xd800 + (u >> 10), 0xdc00 + (u & 0x3ff))
        } else {
          out.push(cp)
        }
        i += len
      }

      pending = []
      return bytesToString(out)
    }
  }
}

// 流式（SSE）对话请求：小程序端使用 wx.request enableChunked 逐包接收，其余平台回退非流式
export function requestOpenAiChatStream(
  model: Pick<AiModelItem, 'baseUrl' | 'modelName' | 'apiKey'>,
  messages: OpenAiChatMessage[],
  onDelta: (fullText: string, delta: string) => void,
  timeoutMs = 60000
): StreamRequestHandle {
  const baseUrl = model.baseUrl.trim()
  const modelName = model.modelName.trim()
  const apiKey = model.apiKey.trim()

  // #ifndef MP-WEIXIN
  const fallbackPromise = requestOpenAiChat(model, messages, timeoutMs).then((res) => {
    if (res.ok && res.content) onDelta(res.content, res.content)
    return res
  })
  return { promise: fallbackPromise, abort: () => {} }
  // #endif

  // #ifdef MP-WEIXIN
  if (!baseUrl || !modelName || !apiKey) {
    return {
      promise: Promise.resolve({ ok: false, content: '', error: '默认模型的接口地址、模型名或 API Key 未填写完整' }),
      abort: () => {}
    }
  }

  const url = normalizeChatCompletionsUrl(baseUrl)
  const startAt = Date.now()
  let task: WechatMiniprogram.RequestTask | null = null
  let abortedByUser = false

  const promise = new Promise<OpenAiChatResult>((resolve) => {
    let settled = false
    let httpStatus = 0
    let fullText = ''
    let sseBuffer = ''
    let errorRaw = ''
    let streamError = ''
    const decoder = createUtf8StreamDecoder()

    const settle = (result: OpenAiChatResult) => {
      if (settled) return
      settled = true
      if (result.ok) {
        logApiResponse(
          'AI 流式对话',
          'POST',
          url,
          httpStatus || 200,
          { content: result.content, chars: result.content.length },
          Date.now() - startAt
        )
      } else {
        logApiResponse(
          'AI 流式对话',
          'POST',
          url,
          httpStatus || 'error',
          { error: result.error, partialChars: result.content.length },
          Date.now() - startAt
        )
      }
      resolve(result)
    }

    const parseSseLine = (line: string): string => {
      const t = line.trim()
      if (!t || t.startsWith(':') || !t.startsWith('data:')) return ''
      const payload = t.slice(5).trim()
      if (!payload || payload === '[DONE]') return ''
      try {
        const json = JSON.parse(payload)
        if (json?.error?.message) {
          streamError = String(json.error.message)
          return ''
        }
        const content = json?.choices?.[0]?.delta?.content
        if (typeof content === 'string') return content
        if (Array.isArray(content)) {
          return content
            .map((part: any) => (part && typeof part.text === 'string' ? part.text : ''))
            .join('')
        }
      } catch {
        // 忽略非 JSON 数据行
      }
      return ''
    }

    logApiRequest('AI 流式对话', 'POST', url, {
      apiKey,
      model: modelName,
      messages,
      stream: true,
      timeout: timeoutMs
    })
    task = wx.request({
      url,
      method: 'POST',
      timeout: timeoutMs,
      enableChunked: true,
      responseType: 'arraybuffer',
      header: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${apiKey}`
      },
      data: {
        model: modelName,
        messages,
        stream: true
      },
      success: (res) => {
        const statusCode = res.statusCode || httpStatus || 0
        if (httpStatus < 400 && sseBuffer) {
          fullText += parseSseLine(sseBuffer)
          sseBuffer = ''
        }

        if (statusCode >= 200 && statusCode < 300 && !streamError) {
          const cleanedFull = fullText.trim()
          if (cleanedFull) {
            settle({ ok: true, content: cleanedFull, error: '' })
          } else {
            settle({ ok: false, content: '', error: '模型未返回有效文本，请重试或更换默认模型' })
          }
          return
        }

        if (streamError) {
          settle({ ok: false, content: fullText, error: streamError })
          return
        }

        let parsedBody: unknown = errorRaw
        try {
          parsedBody = JSON.parse(errorRaw)
        } catch {
          // errorRaw 非 JSON，直接交给 extractErrorMessage 处理
        }
        settle({
          ok: false,
          content: fullText,
          error: extractErrorMessage(parsedBody, statusCode || 500)
        })
      },
      fail: (err) => {
        const errMsg = err?.errMsg || ''
        if (abortedByUser) {
          settle({ ok: false, content: fullText, error: '已取消生成' })
          return
        }
        // 若已收到部分文本，把部分文本带回让上层决定保留
        if (errMsg.includes('url not in domain list')) {
          settle({
            ok: false,
            content: fullText,
            error: '域名未加入 request 合法域名：请在微信开发者工具勾选“不校验合法域名”后重试，或真机开启调试模式。'
          })
        } else if (errMsg.includes('timeout')) {
          settle({
            ok: false,
            content: fullText,
            error: `模型响应超时（${Math.round(timeoutMs / 1000)}s），推理模型耗时较长，可稍后重试或换一个响应更快的模型。`
          })
        } else {
          settle({
            ok: false,
            content: fullText,
            error: `网络请求失败（${errMsg || '连接中断'}）`
          })
        }
      }
    })

    task.onHeadersReceived((res) => {
      httpStatus = Number(res.statusCode) || 0
    })

    task.onChunkReceived((chunkRes) => {
      const bytes = new Uint8Array(chunkRes.data as ArrayBuffer)
      const decoded = decoder.push(bytes)
      if (httpStatus >= 400) {
        errorRaw += decoded
        return
      }

      sseBuffer += decoded
      const lines = sseBuffer.split('\n')
      sseBuffer = lines.pop() || ''

      let batchDelta = ''
      for (const line of lines) {
        batchDelta += parseSseLine(line)
      }

      if (streamError) {
        task?.abort()
        settle({ ok: false, content: fullText, error: streamError })
        return
      }

      if (batchDelta) {
        fullText += batchDelta
        onDelta(fullText, batchDelta)
      }
    })
  })

  return {
    promise,
    abort: () => {
      abortedByUser = true
      try {
        task?.abort()
      } catch {
        // 忽略已完成任务的 abort 异常
      }
    }
  }
  // #endif
}
