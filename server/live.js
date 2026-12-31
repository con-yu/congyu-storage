/**
 * Chorus 直播模块（大厅 + 多用户独立直播间实例）
 * - 挂载在 storage-api 主 HTTP server 的 /storage-api/ws 路径（WebSocket Upgrade）
 * - 共用 storage.db 的 users 表（昵称/头像实时 JOIN/查询）与 JWT 鉴权（首包 auth 消息）
 * - 消息 72h 滚动保留；已关播且最后活跃超 72h 的房间连同消息删除
 */
'use strict'

const crypto = require('node:crypto')
const WebSocket = require('ws')

const RETENTION_MS = 3 * 24 * 60 * 60 * 1000 // 72h
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000 // 每 10 分钟清理
const PING_TIMEOUT_MS = 75 * 1000 // 超过 75 秒无心跳判离线
const HEARTBEAT_SCAN_MS = 15 * 1000
const AUTH_TIMEOUT_MS = 15 * 1000
const CHAT_INTERVAL_MS = 800 // 弹幕 0.8s 最多 1 条
const CHAT_MAX_CHARS = 60
const SCREEN_MAX_CHARS = 200
const TITLE_MAX_CHARS = 40
const HISTORY_LIMIT = 50

function nowMs() {
  return Date.now()
}

function sliceChars(text, max) {
  return Array.from(String(text || '')).slice(0, max).join('')
}

function cleanNicknameLine(text) {
  return String(text || '').replace(/[\r\n\t\u0000-\u001f]+/g, ' ').trim()
}

function cleanBodyText(text) {
  return String(text || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim()
}

function genId(prefix) {
  return `${prefix}${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`
}

function initLive({ server, db, verifyToken, getUserProfile }) {
  // 建直播专属表（与 users 同库，方便关联最新头像昵称）
  db.exec(`
    CREATE TABLE IF NOT EXISTS live_rooms (
      id TEXT PRIMARY KEY,
      owner_id INTEGER NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'live',
      screen_content TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      last_active_at INTEGER NOT NULL,
      closed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_live_rooms_owner_status ON live_rooms(owner_id, status);
    CREATE INDEX IF NOT EXISTS idx_live_rooms_status_active ON live_rooms(status, last_active_at);

    CREATE TABLE IF NOT EXISTS live_messages (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      user_id INTEGER,
      kind TEXT NOT NULL DEFAULT 'chat',
      text TEXT NOT NULL DEFAULT '',
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_live_messages_room_time ON live_messages(room_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_live_messages_time ON live_messages(created_at);
  `)

  const stmt = {
    roomById: db.prepare('SELECT * FROM live_rooms WHERE id = ?'),
    liveRoomByOwner: db.prepare("SELECT * FROM live_rooms WHERE owner_id = ? AND status = 'live' LIMIT 1"),
    liveRooms: db.prepare("SELECT * FROM live_rooms WHERE status = 'live' ORDER BY created_at DESC"),
    insertRoom: db.prepare(
      "INSERT INTO live_rooms (id, owner_id, title, status, screen_content, created_at, last_active_at) VALUES (?, ?, ?, 'live', '', ?, ?)"
    ),
    closeRoom: db.prepare("UPDATE live_rooms SET status = 'closed', closed_at = ?, last_active_at = ? WHERE id = ?"),
    touchRoom: db.prepare('UPDATE live_rooms SET last_active_at = ? WHERE id = ?'),
    updateScreen: db.prepare('UPDATE live_rooms SET screen_content = ?, last_active_at = ? WHERE id = ?'),
    updateTitle: db.prepare('UPDATE live_rooms SET title = ?, last_active_at = ? WHERE id = ?'),
    insertMessage: db.prepare(
      "INSERT INTO live_messages (id, room_id, user_id, kind, text, revoked, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
    ),
    messageById: db.prepare('SELECT * FROM live_messages WHERE id = ? AND room_id = ?'),
    lastMessages: db.prepare('SELECT * FROM live_messages WHERE room_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?'),
    revokeMessage: db.prepare('UPDATE live_messages SET revoked = 1, text = \'\' WHERE id = ? AND room_id = ?'),
    clearMessages: db.prepare('DELETE FROM live_messages WHERE room_id = ?'),
    deleteOldMessages: db.prepare('DELETE FROM live_messages WHERE created_at < ?'),
    expiredRooms: db.prepare("SELECT id FROM live_rooms WHERE status = 'closed' AND last_active_at < ?"),
    deleteExpiredRooms: db.prepare("DELETE FROM live_rooms WHERE status = 'closed' AND last_active_at < ?"),
    deleteMessagesOfRoom: db.prepare('DELETE FROM live_messages WHERE room_id = ?')
  }

  // ---------------- 在线状态（内存实时层） ----------------

  // 所有已完成鉴权的客户端（每条连接也对应大厅成员身份）
  const authedClients = new Set()
  // userId -> Set<client>（同一账号多端同时在线）
  const userClients = new Map()
  // roomId -> Map<userId, lastSpeakTs>（最近发言时间，不随短暂断连丢失）
  const roomLastSpeak = new Map()
  // userId -> 上一次弹幕时间（限流）
  const lastChatAt = new Map()
  // roomId -> 节流刷新在线列表定时器
  const roomUsersTimers = new Map()

  function safeSend(ws, obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(obj))
      } catch {
        // 忽略发送异常，由 close 事件统一清理
      }
    }
  }

  function sendToClient(client, obj) {
    safeSend(client.ws, obj)
  }

  function sendToHall(obj) {
    for (const client of authedClients) {
      safeSend(client.ws, obj)
    }
  }

  function clientsInRoom(roomId) {
    const list = []
    for (const client of authedClients) {
      if (client.currentRoomId === roomId) list.push(client)
    }
    return list
  }

  function sendToRoom(roomId, obj) {
    const clients = clientsInRoom(roomId)
    for (const client of clients) safeSend(client.ws, obj)
  }

  function profileOf(userId) {
    const p = getUserProfile(Number(userId))
    if (p) return p
    return {
      id: Number(userId),
      nickname: `旅人_${String(Number(userId) % 10000).padStart(4, '0')}`,
      avatarUrl: '',
      profileCustomized: false
    }
  }

  function viewerUserIdsInRoom(roomId) {
    const set = new Set()
    for (const client of clientsInRoom(roomId)) set.add(client.userId)
    return set
  }

  function activeRoomsList() {
    return stmt.liveRooms.all().map((row) => serializeRoom(row, false))
  }

  function serializeRoom(row, withScreen) {
    const owner = profileOf(row.owner_id)
    const item = {
      roomId: row.id,
      ownerId: Number(row.owner_id),
      ownerNickname: owner.nickname,
      ownerAvatar: owner.avatarUrl,
      title: row.title,
      status: row.status,
      viewerCount: viewerUserIdsInRoom(row.id).size,
      createdAt: Number(row.created_at),
      lastActiveAt: Number(row.last_active_at)
    }
    if (withScreen) {
      item.screenContent = row.screen_content || ''
      item.isOwner = true // 由调用处按当前请求者覆写
    }
    return item
  }

  function hallMembersPayload() {
    const members = []
    for (const [userId, set] of userClients.entries()) {
      if (!set.size) continue
      const profile = profileOf(userId)
      // 找到该用户正在观看的房间（任一连接在房间里即认为「在 xxx 的直播间」）
      let activeRoom = null
      for (const client of set) {
        if (client.currentRoomId) {
          const row = stmt.roomById.get(client.currentRoomId)
          if (row && row.status === 'live') {
            activeRoom = row
            break
          }
        }
      }
      members.push({
        userId,
        nickname: profile.nickname,
        avatarUrl: profile.avatarUrl,
        roomId: activeRoom ? activeRoom.id : '',
        roomTitle: activeRoom ? activeRoom.title : '',
        statusText: activeRoom ? `正在「${activeRoom.title}」` : '在大厅'
      })
    }
    members.sort((a, b) => a.userId - b.userId)
    return { type: 'hall-members', total: members.length, members }
  }

  function roomUsersPayload(roomId) {
    const row = stmt.roomById.get(roomId)
    if (!row) return { type: 'room-users', roomId, count: 0, users: [] }
    const map = new Map()
    for (const client of clientsInRoom(roomId)) {
      if (!map.has(client.userId)) {
        const profile = profileOf(client.userId)
        const lastSpeak = (roomLastSpeak.get(roomId)?.get(client.userId)) || 0
        map.set(client.userId, {
          userId: client.userId,
          nickname: profile.nickname,
          avatarUrl: profile.avatarUrl,
          isOwner: Number(row.owner_id) === client.userId,
          lastActive: lastSpeak,
          device: client.device || 'mobile'
        })
      }
    }
    const users = Array.from(map.values()).sort((a, b) => {
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1
      return b.lastActive - a.lastActive
    })
    return { type: 'room-users', roomId, count: users.length, users }
  }

  function scheduleRoomUsersBroadcast(roomId) {
    if (roomUsersTimers.has(roomId)) return
    const timer = setTimeout(() => {
      roomUsersTimers.delete(roomId)
      sendToRoom(roomId, roomUsersPayload(roomId))
    }, 1800)
    if (timer.unref) timer.unref()
    roomUsersTimers.set(roomId, timer)
  }

  function messageToJson(row) {
    let nickname = ''
    let avatarUrl = ''
    if (row.user_id !== null && row.user_id !== undefined) {
      const profile = profileOf(row.user_id)
      nickname = profile.nickname
      avatarUrl = profile.avatarUrl
    }
    return {
      id: row.id,
      roomId: row.room_id,
      userId: row.user_id === null || row.user_id === undefined ? null : Number(row.user_id),
      kind: row.kind,
      text: row.revoked ? '' : row.text,
      revoked: Boolean(row.revoked),
      nickname,
      avatarUrl,
      createdAt: Number(row.created_at)
    }
  }

  function fetchRoomMessages(roomId) {
    const roomRow = stmt.roomById.get(roomId)
    const ownerId = roomRow ? Number(roomRow.owner_id) : null
    const rows = stmt.lastMessages.all(roomId, HISTORY_LIMIT).reverse()
    return rows
      .filter((row) => !(row.kind === 'join' && ownerId !== null && Number(row.user_id) === ownerId))
      .map(messageToJson)
  }

  function roomStatePayload(roomId, userId) {
    const row = stmt.roomById.get(roomId)
    if (!row) return null
    const room = serializeRoom(row, true)
    room.isOwner = Number(row.owner_id) === Number(userId)
    return {
      type: 'room-state',
      roomId,
      room,
      userId: Number(userId),
      messages: fetchRoomMessages(roomId),
      users: roomUsersPayload(roomId).users,
      count: room.viewerCount
    }
  }

  function insertAndBroadcastMessage(roomId, kind, userId, text) {
    const id = genId('m')
    const ts = nowMs()
    stmt.insertMessage.run(id, roomId, userId, kind, text, ts)
    const row = stmt.messageById.get(id, roomId)
    const msg = messageToJson(row)
    sendToRoom(roomId, { type: 'message', roomId, msg })
    return msg
  }

  function broadcastHallState() {
    sendToHall({ type: 'rooms-list', rooms: activeRoomsList() })
    sendToHall(hallMembersPayload())
  }

  // ---------------- 定时清理（72h 消息 + 关播超 72h 房间） ----------------

  function cleanup() {
    const cutoff = nowMs() - RETENTION_MS
    const expiredRows = stmt.expiredRooms.all(cutoff)
    for (const row of expiredRows) {
      stmt.deleteMessagesOfRoom.run(row.id)
    }
    // 清理历史遗留的房主自进「来了」消息
    db.prepare(
      "DELETE FROM live_messages WHERE kind = 'join' AND user_id IS NOT NULL AND user_id IN (SELECT owner_id FROM live_rooms WHERE id = live_messages.room_id)"
    ).run()

    const delRooms = stmt.deleteExpiredRooms.run(cutoff)
    const delMsgs = stmt.deleteOldMessages.run(cutoff)
    const removedRooms = Number(delRooms.changes || 0)
    const removedMsgs = Number(delMsgs.changes || 0)
    if (removedRooms || removedMsgs) {
      console.log(`[chorus-live] 定时清理：删除过期消息 ${removedMsgs} 条，删除关播超3天房间 ${removedRooms} 间`)
    }
    if (removedRooms) broadcastHallState()
    return { removedRooms, removedMessages: removedMsgs }
  }

  // ---------------- 连接与消息处理 ----------------

  const wss = new WebSocket.Server({ noServer: true, maxPayload: 64 * 1024 })

  server.on('upgrade', (req, socket, head) => {
    let pathname = '/'
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname
    } catch {
      socket.destroy()
      return
    }
    if (pathname === '/storage-api/ws' || pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => handleConnection(ws, req))
    } else {
      socket.destroy()
    }
  })

  function handleConnection(ws) {
    const client = {
      ws,
      userId: null,
      currentRoomId: null,
      lastSeen: nowMs(),
      device: 'mobile'
    }

    const authTimer = setTimeout(() => {
      if (!client.userId) {
        try {
          ws.close(4001, 'auth timeout')
        } catch {
          ws.terminate()
        }
      }
    }, AUTH_TIMEOUT_MS)
    if (authTimer.unref) authTimer.unref()

    ws.on('message', (raw) => {
      let data
      try {
        data = JSON.parse(raw.toString())
      } catch {
        return
      }
      if (!data || typeof data.type !== 'string') return

      if (data.type === 'auth') {
        handleAuth(client, data)
        return
      }
      if (!client.userId) return

      try {
        handleMessage(client, data)
      } catch (err) {
        console.error('[chorus-live] handle message error:', data.type, err)
        sendToClient(client, { type: 'error', message: '服务器处理异常，请稍后再试' })
      }
    })

    ws.on('close', () => {
      clearTimeout(authTimer)
      handleDisconnect(client)
    })
    ws.on('error', () => {
      // 错误后 close 会跟进清理
    })
  }

  function handleAuth(client, data) {
    const payload = verifyToken(String(data.token || ''))
    if (!payload || typeof payload.sub !== 'number') {
      safeSend(client.ws, { type: 'error', scope: 'auth', code: 'invalid_token', message: '登录已失效，请重新登录' })
      try {
        client.ws.close(4001, 'invalid token')
      } catch {
        client.ws.terminate()
      }
      return
    }

    const profile = profileOf(payload.sub)
    if (data.device !== undefined) {
      const d = String(data.device || '')
      client.device = d === 'desktop' || d === 'pc' || d === 'devtools' ? 'desktop' : 'mobile'
    }

    const isFirstAuth = !client.userId
    if (client.userId && client.userId !== profile.id) {
      removeFromUserMap(client.userId, client)
    }
    client.userId = profile.id
    client.lastSeen = nowMs()

    if (isFirstAuth) {
      authedClients.add(client)
      if (!userClients.has(client.userId)) userClients.set(client.userId, new Set())
      userClients.get(client.userId).add(client)
    }

    sendToClient(client, {
      type: 'ready',
      userId: client.userId,
      members: hallMembersPayload().members,
      totalMembers: hallMembersPayload().total,
      rooms: activeRoomsList()
    })

    // 广播大厅成员（让其他在大厅的人实时看到新进入成员）
    sendToHall(hallMembersPayload())
  }

  function removeFromUserMap(userId, client) {
    const set = userClients.get(userId)
    if (set) {
      set.delete(client)
      if (!set.size) userClients.delete(userId)
    }
  }

  function handleDisconnect(client) {
    const prevRoomId = client.currentRoomId
    client.currentRoomId = null
    if (client.userId) {
      removeFromUserMap(client.userId, client)
      authedClients.delete(client)
      broadcastHallState()
      if (prevRoomId) sendToRoom(prevRoomId, roomUsersPayload(prevRoomId))
    }
  }

  function requireRoomLive(client, roomId) {
    const row = stmt.roomById.get(roomId)
    if (!row || row.status !== 'live') {
      sendToClient(client, { type: 'error', scope: 'room', code: 'room_not_live', roomId, message: '直播间已结束或不存在' })
      sendToClient(client, { type: 'rooms-list', rooms: activeRoomsList() })
      return null
    }
    return row
  }

  function handleMessage(client, data) {
    switch (data.type) {
      case 'ping': {
        client.lastSeen = nowMs()
        sendToClient(client, { type: 'pong', time: nowMs() })
        return
      }

      case 'open_room': {
        const profile = profileOf(client.userId)
        const existing = stmt.liveRoomByOwner.get(client.userId)
        if (existing) {
          sendToClient(client, {
            type: 'room-opened',
            roomId: existing.id,
            reqId: data.reqId || '',
            alreadyExists: true
          })
          return
        }

        const defaultTitle = `${profile.nickname}的直播间`
        let title = cleanNicknameLine(data.title).slice(0, TITLE_MAX_CHARS)
        if (!title) title = defaultTitle
        title = sliceChars(title, TITLE_MAX_CHARS)

        const roomId = genId('r')
        const ts = nowMs()
        stmt.insertRoom.run(roomId, client.userId, title, ts, ts)
        // 开房首条系统提示（进房历史可见）
        stmt.insertMessage.run(genId('m'), roomId, null, 'system', `${profile.nickname} 开启了直播间`, ts)

        sendToClient(client, { type: 'room-opened', roomId, reqId: data.reqId || '', alreadyExists: false })
        broadcastHallState()
        return
      }

      case 'join_room': {
        const roomId = String(data.roomId || '')
        const row = requireRoomLive(client, roomId)
        if (!row) return

        const prevRoomId = client.currentRoomId
        client.currentRoomId = roomId

        const statePayload = roomStatePayload(roomId, client.userId)
        sendToClient(client, statePayload)

        // silent=true 表示断线重连自动恢复；房主本人进自己的房也不显示「主播来了」
        if (!data.silent && prevRoomId !== roomId && Number(row.owner_id) !== client.userId) {
          insertAndBroadcastMessage(roomId, 'join', client.userId, '')
        }

        sendToRoom(roomId, roomUsersPayload(roomId))
        if (prevRoomId && prevRoomId !== roomId) {
          sendToRoom(prevRoomId, roomUsersPayload(prevRoomId))
        }
        broadcastHallState()
        return
      }

      case 'leave_room': {
        const prevRoomId = client.currentRoomId
        client.currentRoomId = null
        if (prevRoomId) sendToRoom(prevRoomId, roomUsersPayload(prevRoomId))
        broadcastHallState()
        sendToClient(client, { type: 'left-room' })
        return
      }

      case 'chat': {
        const roomId = client.currentRoomId
        if (!roomId || !requireRoomLive(client, roomId)) {
          sendToClient(client, { type: 'error', scope: 'chat', message: '请先进入一个正在直播的房间' })
          return
        }
        const now = nowMs()
        const lastAt = lastChatAt.get(client.userId) || 0
        if (now - lastAt < CHAT_INTERVAL_MS) {
          sendToClient(client, { type: 'error', scope: 'chat', code: 'rate_limit', message: '发言太快啦，歇一秒再发～' })
          return
        }
        const text = sliceChars(cleanBodyText(data.text), CHAT_MAX_CHARS)
        if (!text) return

        lastChatAt.set(client.userId, now)
        if (!roomLastSpeak.has(roomId)) roomLastSpeak.set(roomId, new Map())
        roomLastSpeak.get(roomId).set(client.userId, now)

        stmt.touchRoom.run(now, roomId)
        insertAndBroadcastMessage(roomId, 'chat', client.userId, text)
        scheduleRoomUsersBroadcast(roomId)
        return
      }

      case 'edit-screen': {
        const roomId = String(data.roomId || client.currentRoomId || '')
        const row = roomId ? stmt.roomById.get(roomId) : null
        if (!row || row.status !== 'live') {
          sendToClient(client, { type: 'error', scope: 'screen', message: '直播间已结束' })
          return
        }
        if (Number(row.owner_id) !== client.userId) {
          sendToClient(client, { type: 'error', scope: 'screen', code: 'owner_only', message: '仅主播可编辑公屏' })
          return
        }
        const content = sliceChars(cleanBodyText(data.content), SCREEN_MAX_CHARS)
        const now = nowMs()
        stmt.updateScreen.run(content, now, roomId)
        const editor = profileOf(client.userId)
        sendToRoom(roomId, { type: 'screen', roomId, content, editorNickname: editor.nickname, updatedAt: now })
        return
      }

      case 'room-settings': {
        const roomId = String(data.roomId || client.currentRoomId || '')
        const row = roomId ? stmt.roomById.get(roomId) : null
        if (!row || Number(row.owner_id) !== client.userId) {
          sendToClient(client, { type: 'error', message: '仅房主可修改房间设置' })
          return
        }
        const nextTitle = sliceChars(cleanNicknameLine(data.title), TITLE_MAX_CHARS) || row.title
        const now = nowMs()
        stmt.updateTitle.run(nextTitle, now, roomId)
        const updated = stmt.roomById.get(roomId)
        const roomPayload = serializeRoom(updated, true)
        roomPayload.isOwner = true
        sendToRoom(roomId, { type: 'room-info', roomId, room: roomPayload })
        sendToHall({ type: 'rooms-list', rooms: activeRoomsList() })
        return
      }

      case 'revoke': {
        const roomId = client.currentRoomId
        const id = String(data.id || '')
        if (!roomId || !id) return
        const roomRow = stmt.roomById.get(roomId)
        const msgRow = stmt.messageById.get(id, roomId)
        if (!roomRow || !msgRow) {
          sendToClient(client, { type: 'error', scope: 'revoke', message: '该消息不存在或已被清空' })
          return
        }
        if (msgRow.kind !== 'chat') {
          sendToClient(client, { type: 'error', scope: 'revoke', message: '系统消息不可撤回' })
          return
        }
        const isOwnerOfRoom = Number(roomRow.owner_id) === client.userId
        const isOwnMsg = Number(msgRow.user_id) === client.userId
        if (!isOwnMsg && !isOwnerOfRoom) {
          sendToClient(client, { type: 'error', scope: 'revoke', message: '只能撤回自己的弹幕，房主可撤回任何人的弹幕' })
          return
        }
        if (msgRow.revoked) return
        stmt.revokeMessage.run(id, roomId)
        sendToRoom(roomId, { type: 'revoke', roomId, id, revokedAt: nowMs() })
        return
      }

      case 'clear-room': {
        const roomId = String(data.roomId || client.currentRoomId || '')
        const row = roomId ? stmt.roomById.get(roomId) : null
        if (!row || Number(row.owner_id) !== client.userId) {
          sendToClient(client, { type: 'error', message: '仅房主可清空本房间弹幕' })
          return
        }
        stmt.clearMessages.run(roomId)
        const by = profileOf(client.userId)
        sendToRoom(roomId, { type: 'room-cleared', roomId, by: by.nickname, clearedAt: nowMs() })
        return
      }

      case 'close_room': {
        const targetRoomId = String(data.roomId || stmt.liveRoomByOwner.get(client.userId)?.id || '')
        const row = targetRoomId ? stmt.roomById.get(targetRoomId) : null
        if (!row || Number(row.owner_id) !== client.userId) {
          sendToClient(client, { type: 'error', message: '仅房主可结束自己的直播间' })
          return
        }
        if (row.status === 'live') {
          const now = nowMs()
          stmt.closeRoom.run(now, now, row.id)
        }
        // 先通知房内所有人，再把房内连接退回大厅逻辑状态
        sendToRoom(row.id, { type: 'room-closed', roomId: row.id, message: '主播已结束直播' })
        for (const memberClient of clientsInRoom(row.id)) {
          memberClient.currentRoomId = null
        }
        broadcastHallState()
        return
      }

      default:
        return
    }
  }

  // 心跳扫描：超时未收到应用层 ping 的连接断开（close 事件里完成清理与广播）
  const heartbeatTimer = setInterval(() => {
    const now = nowMs()
    for (const client of Array.from(authedClients)) {
      if (now - client.lastSeen > PING_TIMEOUT_MS) {
        try {
          client.ws.terminate()
        } catch {
          // 忽略
        }
      }
    }
  }, HEARTBEAT_SCAN_MS)
  if (heartbeatTimer.unref) heartbeatTimer.unref()

  // 启动先清理一次，之后每 10 分钟一次
  cleanup()
  const cleanupTimer = setInterval(cleanup, CLEANUP_INTERVAL_MS)
  if (cleanupTimer.unref) cleanupTimer.unref()

  console.log('[chorus-live] websocket module ready on /storage-api/ws')

  return {
    cleanup,
    listActiveRooms: () => activeRoomsList(),
    wss
  }
}

module.exports = { initLive }
