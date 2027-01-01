import { API_LOG_ENABLED } from '../config'

const SENSITIVE_KEY_RE = /(api[-_]?key|token|secret|password|session[-_]?key|authorization)/i

function maskValue(raw: string): string {
  if (!raw) return raw
  if (raw.length <= 8) return '***'
  return `${raw.slice(0, 4)}***${raw.slice(-4)}`
}

function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value
  if (typeof value !== 'object') return value
  if (depth > 8) return '[TooDeep]'
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1))

  const out: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key) && typeof val === 'string') {
      out[key] = maskValue(val)
    } else {
      out[key] = sanitize(val, depth + 1)
    }
  }
  return out
}

export function sanitizeForLog<T>(value: T): T {
  return sanitize(value) as T
}

// 打印业务请求（敏感字段自动脱敏）
export function logApiRequest(scene: string, method: string, url: string, payload?: unknown) {
  if (!API_LOG_ENABLED) return
  if (payload === undefined) {
    console.log(`📤 [API 请求] ${scene} | ${method} ${url}`)
  } else {
    console.log(`📤 [API 请求] ${scene} | ${method} ${url}`, sanitizeForLog(payload))
  }
}

// 打印业务响应（含状态码与耗时）
export function logApiResponse(
  scene: string,
  method: string,
  url: string,
  statusCode: number | string,
  data: unknown,
  durationMs?: number
) {
  if (!API_LOG_ENABLED) return
  const numericStatus = typeof statusCode === 'number' ? statusCode : Number(statusCode)
  const isSuccess = Number.isFinite(numericStatus) && numericStatus >= 200 && numericStatus < 400
  const icon = isSuccess ? '✅' : '❌'
  const timePart = typeof durationMs === 'number' ? ` (${durationMs}ms)` : ''
  const logger = isSuccess ? console.log : console.warn
  logger(`${icon} [API 响应] ${scene} | ${statusCode} ${method} ${url}${timePart}`, sanitizeForLog(data))
}

// 打印网络失败 / 异常
export function logApiError(scene: string, method: string, url: string, error: unknown) {
  if (!API_LOG_ENABLED) return
  console.warn(`❌ [API 失败] ${scene} | ${method} ${url}`, error)
}
