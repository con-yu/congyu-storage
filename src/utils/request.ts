import { ref } from 'vue'
import { CLOUD_API_BASE } from '../config'
import { logApiError, logApiRequest, logApiResponse } from './apiLog'

const TOKEN_KEY = 'storage_cloud_token'

export function getCloudToken(): string {
  try {
    const token = uni.getStorageSync(TOKEN_KEY)
    return typeof token === 'string' ? token : ''
  } catch {
    return ''
  }
}

export function setCloudToken(token: string) {
  uni.setStorageSync(TOKEN_KEY, token)
}

export function clearCloudToken() {
  uni.removeStorageSync(TOKEN_KEY)
}

// 当前是否处于云端同步模式（登录成功为 true；失败或未配置 AppSecret 时保持 false，应用退回本地模式）
export const cloudAvailable = ref(false)

let loginTask: Promise<void> | null = null

// 微信静默登录：uni.login 拿 code → 后端换 openid 并签发 JWT
export function ensureCloudLogin(force = false): Promise<void> {
  if (!force && getCloudToken()) return Promise.resolve()
  if (loginTask) return loginTask

  loginTask = new Promise<void>((resolve, reject) => {
    uni.login({
      provider: 'weixin',
      success: (loginRes: any) => {
        const code = loginRes?.code
        if (!code) {
          reject(new Error('获取微信登录凭证失败'))
          return
        }
        const url = `${CLOUD_API_BASE}/auth/login`
        const start = Date.now()
        logApiRequest('微信静默登录', 'POST', url, { code: '[微信临时登录凭证]' })
        uni.request({
          url,
          method: 'POST',
          timeout: 12000,
          header: { 'Content-Type': 'application/json', Accept: 'application/json' },
          data: { code },
          success: (res) => {
            logApiResponse('微信静默登录', 'POST', url, res.statusCode, res.data, Date.now() - start)
            const data = res.data as any
            if (res.statusCode === 200 && data && typeof data.token === 'string') {
              setCloudToken(data.token)
              resolve()
            } else {
              reject(new Error((data && data.error) || `登录失败(${res.statusCode})`))
            }
          },
          fail: (err) => {
            logApiError('微信静默登录', 'POST', url, err)
            reject(new Error('网络连接失败'))
          }
        })
      },
      fail: (err) => {
        logApiError('微信静默登录', 'uni.login', 'weixin', err)
        reject(new Error('微信登录失败'))
      }
    })
  }).finally(() => {
    loginTask = null
  })

  return loginTask
}

export interface CloudRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  data?: any
  timeout?: number
}

export function cloudRequest<T = any>(path: string, options: CloudRequestOptions = {}): Promise<T> {
  const method = options.method || 'GET'
  const urlPath = path.startsWith('/') ? path : `/${path}`
  const fullUrl = `${CLOUD_API_BASE}${urlPath}`

  const doRequest = (isRetry: boolean): Promise<T> => {
    return new Promise<T>((resolve, reject) => {
      const start = Date.now()
      logApiRequest('云端接口', method, fullUrl, options.data)
      uni.request({
        url: fullUrl,
        method,
        data: options.data,
        timeout: options.timeout || 15000,
        header: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${getCloudToken()}`
        },
        success: (res) => {
          logApiResponse('云端接口', method, fullUrl, res.statusCode, res.data, Date.now() - start)
          if (res.statusCode === 401 && !isRetry) {
            // token 失效：重新静默登录一次再重试
            clearCloudToken()
            ensureCloudLogin(true)
              .then(() => doRequest(true))
              .then(resolve)
              .catch((err) => reject(err))
            return
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve((res.data ?? {}) as T)
          } else {
            const data = res.data as any
            reject(new Error((data && data.error) || `请求失败(${res.statusCode})`))
          }
        },
        fail: (err) => {
          logApiError('云端接口', method, fullUrl, err)
          reject(new Error('网络请求失败'))
        }
      })
    })
  }

  return doRequest(false)
}

// 上传本地图片文件到后端，返回 HTTPS URL
export function uploadCloudImage(filePath: string): Promise<string> {
  const url = `${CLOUD_API_BASE}/upload`

  const doUpload = (isRetry: boolean): Promise<string> => {
    return new Promise<string>((resolve, reject) => {
      const start = Date.now()
      logApiRequest('图片上传', 'POST', url, { filePath })
      uni.uploadFile({
        url,
        filePath,
        name: 'file',
        timeout: 30000,
        header: {
          Accept: 'application/json',
          Authorization: `Bearer ${getCloudToken()}`
        },
        success: (res) => {
          let logData: unknown = res.data
          if (typeof res.data === 'string') {
            try {
              logData = JSON.parse(res.data)
            } catch {
              // 保留原始字符串用于日志
            }
          }
          logApiResponse('图片上传', 'POST', url, res.statusCode, logData, Date.now() - start)
          if (res.statusCode === 401 && !isRetry) {
            clearCloudToken()
            ensureCloudLogin(true)
              .then(() => doUpload(true))
              .then(resolve)
              .catch(err => reject(err))
            return
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
              if (data && typeof data.url === 'string') resolve(data.url)
              else reject(new Error('上传响应异常'))
            } catch {
              reject(new Error('上传响应解析失败'))
            }
          } else {
            reject(new Error(`图片上传失败(${res.statusCode})`))
          }
        },
        fail: (err) => {
          logApiError('图片上传', 'POST', url, err)
          reject(new Error('图片上传网络失败'))
        }
      })
    })
  }
  return doUpload(false)
}

let lastFailedAt = 0

// 初始化云端状态：尝试静默登录。失败后 30 秒内不重复尝试，避免每次进入页面都发请求
export function initCloud(): Promise<boolean> {
  if (cloudAvailable.value) return Promise.resolve(true)
  if (Date.now() - lastFailedAt < 30000) return Promise.resolve(false)
  return ensureCloudLogin()
    .then(() => {
      cloudAvailable.value = true
      lastFailedAt = 0
      return true
    })
    .catch(() => {
      cloudAvailable.value = false
      lastFailedAt = Date.now()
      return false
    })
}
