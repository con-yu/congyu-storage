import { ref } from 'vue'
import { CLOUD_API_BASE, API_LOG_ENABLED } from '../config'
import { clearCloudToken, ensureCloudLogin, getCloudToken } from './request'

export const LIVE_WS_URL = `${CLOUD_API_BASE.replace(/^http/i, 'ws')}/ws`

export type LiveConnStatus = 'idle' | 'connecting' | 'online' | 'offline'
export const liveConnStatus = ref<LiveConnStatus>('idle')
// 当前已鉴权的 userId（ready 后回填）
export const liveUserId = ref<number | null>(null)

type Listener = (msg: any) => void
const listeners = new Set<Listener>()

let socketTask: WechatMiniprogram.SocketTask | null = null
let isOpen = false
let isAuthed = false
let shouldRun = false
let hasConnectedOnce = false
let pingTimer: ReturnType<typeof setInterval> | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let authTimeoutTimer: ReturnType<typeof setTimeout> | null = null
let reconnectAttempts = 0
let connectPromise: Promise<void> | null = null
let rejectConnectFn: ((err: Error) => void) | null = null
let activeRoomId = ''
let tokenRefreshInFlight = false

const PING_INTERVAL = 25000
const AUTH_TIMEOUT = 15000

function logWs(direction: string, payload: any) {
  if (!API_LOG_ENABLED) return
  if (payload && (payload.type === 'ping' || payload.type === 'pong')) return
  const iconMap: Record<string, string> = {
    发送: '📤',
    接收: '📥',
    '连接已打开': '🟢',
    连接关闭: '🔴',
    连接错误: '❌',
    连接: '⚠️',
    状态: 'ℹ️',
    发送失败: '⚠️',
    发送异常: '⚠️'
  }
  const icon = iconMap[direction] || 'ℹ️'
  if (direction === '接收') {
    console.log(`${icon} [WS ${direction}]`, payload)
  } else if (direction === '连接错误' || direction === '发送失败' || direction === '发送异常') {
    console.warn(`${icon} [WS ${direction}]`, payload)
  } else {
    console.log(`${icon} [WS ${direction}]`, payload)
  }
}

function detectDevice(): string {
  try {
    const info = typeof (uni as any).getDeviceInfo === 'function' ? (uni as any).getDeviceInfo() : {}
    const p = String(info?.platform || '').toLowerCase()
    if (p === 'devtools' || p === 'windows' || p === 'mac' || p === 'linux') return 'desktop'
  } catch {
    // 忽略
  }
  return 'mobile'
}

function emitToListeners(msg: any) {
  for (const fn of Array.from(listeners)) {
    try {
      fn(msg)
    } catch (err) {
      console.error('[liveSocket] listener error:', err)
    }
  }
}

function clearTimers() {
  if (pingTimer) {
    clearInterval(pingTimer)
    pingTimer = null
  }
  if (authTimeoutTimer) {
    clearTimeout(authTimeoutTimer)
    authTimeoutTimer = null
  }
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
}

function startPing() {
  if (pingTimer) clearInterval(pingTimer)
  pingTimer = setInterval(() => {
    sendRaw({ type: 'ping', t: Date.now() })
  }, PING_INTERVAL)
}

function sendRaw(obj: any): boolean {
  if (!socketTask || !isOpen) return false
  try {
    socketTask.send({
      data: JSON.stringify(obj),
      fail: (err) => {
        logWs('发送失败', { obj, err })
      }
    })
    logWs('发送', obj)
    return true
  } catch (err) {
    logWs('发送异常', { obj, err })
    return false
  }
}

function openSocket() {
  if (!shouldRun || isOpen || liveConnStatus.value === 'connecting') return

  // 关闭遗留 socket，避免同一小程序多路 WebSocket 叠加
  if (socketTask) {
    try {
      socketTask.close({ code: 1000, reason: 'reopen' })
    } catch {
      // 忽略
    }
    socketTask = null
  }

  liveConnStatus.value = 'connecting'
  isOpen = false
  isAuthed = false

  logWs('状态', { status: 'connecting', url: LIVE_WS_URL })
  // 关键：绕过 uni-app 对裸 wx/uni.connectSocket 的 Proxy 包装（其会把无回调 connectSocket 包成 Promise），
  // 通过 globalThis.wx（不会被编译期 wx -> wx$1 标识符替换）直接调用原生接口，同步拿到真正的 SocketTask。
  const nativeWx = (globalThis as any).wx
  let task: WechatMiniprogram.SocketTask
  if (nativeWx && typeof nativeWx.connectSocket === 'function') {
    task = nativeWx.connectSocket({ url: LIVE_WS_URL })
  } else {
    // 非微信原生环境兜底：显式传入 complete 回调阻止 uni 包装成 Promise
    task = (uni.connectSocket as any)({ url: LIVE_WS_URL, complete: () => {} })
  }
  socketTask = task

  task.onOpen(() => {
    if (task !== socketTask) return
    isOpen = true
    logWs('连接已打开', LIVE_WS_URL)
    task.send({
      data: JSON.stringify({ type: 'auth', token: getCloudToken(), device: detectDevice() })
    })
    authTimeoutTimer = setTimeout(() => {
      if (!isAuthed && task === socketTask) {
        try {
          task.close({ code: 1000, reason: 'auth timeout' })
        } catch {
          // 忽略
        }
      }
    }, AUTH_TIMEOUT)
  })

  task.onMessage((res: any) => {
    if (task !== socketTask) return
    let data: any = null
    try {
      data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    } catch {
      return
    }
    if (!data || typeof data !== 'object') return

    if (data.type === 'ready') {
      isAuthed = true
      liveConnStatus.value = 'online'
      liveUserId.value = typeof data.userId === 'number' ? data.userId : liveUserId.value
      reconnectAttempts = 0
      if (authTimeoutTimer) {
        clearTimeout(authTimeoutTimer)
        authTimeoutTimer = null
      }
      startPing()
      logWs('接收', { ...data, token: undefined })
      emitToListeners(data)
      if (connectPromise) {
        connectPromise = null
        connectResolvers.resolve()
      }
      // 重连后自动恢复原本所在房间（silent=true 不再广播「XXX来了」）
      if (hasConnectedOnce && activeRoomId) {
        sendRaw({ type: 'join_room', roomId: activeRoomId, silent: true })
      }
      hasConnectedOnce = true
      return
    }

    if (data.type === 'error' && data.scope === 'auth') {
      // 鉴权失败（token 过期）：清 token 重新静默登录再连
      logWs('接收-鉴权失败', data)
      if (!tokenRefreshInFlight) {
        tokenRefreshInFlight = true
        clearCloudToken()
        ensureCloudLogin(true)
          .catch(() => {})
          .finally(() => {
            tokenRefreshInFlight = false
          })
      }
      try {
        task.close({ code: 1000, reason: 'reauth' })
      } catch {
        // 忽略
      }
      return
    }

    logWs('接收', data)
    emitToListeners(data)
  })

  task.onClose((res: any) => {
    if (task !== socketTask) return
    isOpen = false
    isAuthed = false
    liveConnStatus.value = 'offline'
    clearTimers()
    logWs('连接关闭', res)
    emitToListeners({ type: '_socket-status', status: 'offline', code: res?.code })

    if (res?.code === 4001 && shouldRun && !tokenRefreshInFlight) {
      tokenRefreshInFlight = true
      clearCloudToken()
      ensureCloudLogin(true)
        .catch(() => {})
        .finally(() => {
          tokenRefreshInFlight = false
        })
    }

    if (shouldRun) scheduleReconnect()
  })

  task.onError((err: any) => {
    if (task !== socketTask) return
    logWs('连接错误', err)
    // 触发 close 后统一走重连；若未触发由超时兜底
  })
}

function scheduleReconnect() {
  if (!shouldRun || reconnectTimer) return
  const delay = Math.min(10000, 1000 * Math.pow(2, Math.min(reconnectAttempts, 4)))
  reconnectAttempts += 1
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    if (shouldRun && !isOpen) openSocket()
  }, delay)
}

const connectResolvers: { resolve: () => void; reject: (err: Error) => void } = {
  resolve: () => {},
  reject: () => {}
}

// 确保 WS 连接可用（自动完成静默登录拿 token）
export function ensureLiveConnected(): Promise<void> {
  shouldRun = true
  if (isOpen && isAuthed) return Promise.resolve()
  if (connectPromise) return connectPromise

  connectPromise = new Promise<void>((resolve, reject) => {
    connectResolvers.resolve = resolve
    connectResolvers.reject = reject
    rejectConnectFn = reject
  })

  clearReconnectTimer()
  ensureCloudLogin()
    .then(() => {
      if (!isOpen && liveConnStatus.value !== 'connecting') openSocket()
    })
    .catch((err) => {
      if (connectPromise) {
        connectPromise = null
        rejectConnectFn?.(err instanceof Error ? err : new Error('登录失败，无法连接直播间'))
      }
      liveConnStatus.value = 'offline'
    })
  return connectPromise
}

// 发送业务消息（若连接未就绪则先尝试建立连接再发）
export function sendLiveMessage(obj: any): boolean {
  if (!isAuthed) return false
  return sendRaw(obj)
}

export function joinLiveRoom(roomId: string, silent = false): boolean {
  activeRoomId = roomId
  return sendRaw({ type: 'join_room', roomId, silent })
}

export function leaveLiveRoom() {
  if (activeRoomId) {
    activeRoomId = ''
    sendRaw({ type: 'leave_room' })
  }
}

export function getActiveLiveRoomId(): string {
  return activeRoomId
}

// 订阅实时事件；返回取消订阅函数。订阅引用计数归零时自动断开 WS 释放资源
export function onLiveEvent(fn: Listener): () => void {
  listeners.add(fn)
  ensureLiveConnected().catch(() => {})

  return () => {
    listeners.delete(fn)
    if (!listeners.size) stopLiveSocket()
  }
}

export function reconnectLiveSocket() {
  shouldRun = true
  clearReconnectTimer()
  if (!isOpen) {
    liveConnStatus.value = 'idle'
    ensureCloudLogin(true)
      .catch(() => {})
      .finally(() => openSocket())
  }
}

export function stopLiveSocket() {
  shouldRun = false
  activeRoomId = ''
  clearReconnectTimer()
  clearTimers()
  isOpen = false
  isAuthed = false
  hasConnectedOnce = false
  reconnectAttempts = 0
  liveConnStatus.value = 'idle'
  liveUserId.value = null
  if (socketTask) {
    try {
      socketTask.close({ code: 1000, reason: 'leave' })
    } catch {
      // 忽略
    }
    socketTask = null
  }
}
