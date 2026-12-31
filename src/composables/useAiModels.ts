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

export function saveAiModels(list: AiModelItem[]) {
  uni.setStorageSync(STORAGE_KEY, list)
}

export function upsertAiModel(draft: AiModelDraft): { list: AiModelItem[]; saved: AiModelItem } {
  const list = loadAiModels()
  const now = Date.now()
  const normalizedBase = draft.baseUrl.trim().replace(/\/+$/, '')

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
      const saved = list[idx]
      saveAiModels(list)
      return { list, saved }
    }
  }

  // 新增模型放到列表末尾，拖动到第一位才成为默认模型
  const saved: AiModelItem = {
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
  saveAiModels(list)
  return { list, saved }
}

export function deleteAiModel(id: string): AiModelItem[] {
  const list = loadAiModels().filter((item) => item.id !== id)
  saveAiModels(list)
  return list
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

  return new Promise((resolve) => {
    uni.request({
      url,
      method: 'POST',
      timeout: 25000,
      header: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      data: {
        model: modelName,
        messages: [{ role: 'user', content: 'Hi' }],
        max_tokens: 1,
        stream: false
      },
      success: (res) => {
        const statusCode = res.statusCode || 0
        const latencyMs = Date.now() - start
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

// 通用非流式对话请求（供灵感火花等需要 AI 能力的模块复用）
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

  return new Promise((resolve) => {
    uni.request({
      url,
      method: 'POST',
      timeout: timeoutMs,
      header: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      data: {
        model: modelName,
        messages,
        stream: false
      },
      success: (res) => {
        const statusCode = res.statusCode || 0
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
