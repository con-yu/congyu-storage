#!/usr/bin/env node
/**
 * 储物间小程序后端（storage-api）
 * - 零第三方依赖：Node 24 内置 node:http / node:sqlite / node:crypto / fetch
 * - 监听 127.0.0.1:5062，由 Nginx 通过 /storage-api/ 前缀反代对外提供 HTTPS
 * - 能力：微信静默登录（openid + JWT）、便签 CRUD、图片上传、AI 模型配置云同步
 */
'use strict'

const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

const BASE_DIR = __dirname

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx <= 0) continue
    const key = trimmed.slice(0, idx).trim()
    let value = trimmed.slice(idx + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadEnvFile(path.join(BASE_DIR, '.env'))

const PORT = Number(process.env.PORT || 5062)
const HOST = process.env.HOST || '127.0.0.1'
const WX_APPID = process.env.WX_APPID || 'wxa9a96ef4cda988b9'
const WX_APPSECRET = process.env.WX_APPSECRET || ''
const TOKEN_SECRET = process.env.TOKEN_SECRET || ''
const PUBLIC_BASE = (process.env.PUBLIC_BASE || 'https://www.conyu.top').replace(/\/+$/, '')
const DATA_DIR = process.env.DATA_DIR || path.join(BASE_DIR, 'data')
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
const DB_PATH = path.join(DATA_DIR, 'storage.db')

const TOKEN_TTL_SECONDS = 30 * 86400
const MAX_DESCRIPTION_JSON = 1024 * 1024
const MAX_JSON_BYTES = 1024 * 1024
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

if (!TOKEN_SECRET || TOKEN_SECRET.length < 16) {
  console.error('[storage-api] TOKEN_SECRET 未配置或过短（至少 16 位）')
  process.exit(1)
}

fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const db = new DatabaseSync(DB_PATH)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    openid TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    last_login_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    remark TEXT NOT NULL DEFAULT '',
    images_json TEXT NOT NULL DEFAULT '[]',
    color_key TEXT NOT NULL DEFAULT 'cream',
    tag TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_notes_user ON notes(user_id, pinned DESC, updated_at DESC);

  CREATE TABLE IF NOT EXISTS ai_models (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    provider_key TEXT NOT NULL DEFAULT 'custom',
    provider_name TEXT NOT NULL DEFAULT '',
    model_name TEXT NOT NULL DEFAULT '',
    api_key_enc TEXT NOT NULL DEFAULT '',
    base_url TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_ai_models_user ON ai_models(user_id, sort_order ASC);
`)

// users 表平滑增加昵称与头像字段（全局共享头像昵称，供 Chorus 直播等业务使用）
const userColumns = db.prepare('PRAGMA table_info(users)').all().map((col) => col.name)
if (!userColumns.includes('nickname')) {
  db.exec("ALTER TABLE users ADD COLUMN nickname TEXT NOT NULL DEFAULT ''")
}
if (!userColumns.includes('avatar_url')) {
  db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''")
}

function getUserProfile(userId) {
  const row = db.prepare('SELECT id, nickname, avatar_url, created_at FROM users WHERE id = ?').get(Number(userId))
  if (!row) return null
  const custom = Boolean(row.nickname && String(row.nickname).trim())
  const id = Number(row.id)
  const nickname = custom ? String(row.nickname).trim() : `旅人_${String(id % 10000).padStart(4, '0')}`
  return {
    id,
    nickname,
    avatarUrl: String(row.avatar_url || ''),
    profileCustomized: custom,
    createdAt: Number(row.created_at)
  }
}

async function handleUpdateProfile(req, res, userId) {
  const body = await readJsonBody(req)
  if (!getUserProfile(userId)) throw httpError(404, '用户不存在')
  const current = db.prepare('SELECT nickname, avatar_url FROM users WHERE id = ?').get(userId)
  let nickname = current.nickname || ''
  let avatarUrl = current.avatar_url || ''

  if (body.nickname !== undefined) {
    const cleaned = String(body.nickname).replace(/[\r\n\t\u0000-\u001f]+/g, '').trim()
    const chars = Array.from(cleaned)
    if (!chars.length) throw httpError(400, '昵称不能为空')
    if (chars.length > 20) throw httpError(400, '昵称不能超过 20 个字')
    nickname = cleaned
  }

  if (body.avatarUrl !== undefined) {
    const url = String(body.avatarUrl).trim()
    if (url.length > 500) throw httpError(400, '头像地址过长')
    if (url && !/^https:\/\//i.test(url)) throw httpError(400, '头像地址必须是 HTTPS 地址')
    avatarUrl = url
  }

  db.prepare('UPDATE users SET nickname = ?, avatar_url = ? WHERE id = ?').run(nickname, avatarUrl, userId)
  sendJson(res, 200, { user: getUserProfile(userId) })
}

// ---------------- 便签分类配置（用户可增删改） ----------------

db.exec(`
  CREATE TABLE IF NOT EXISTS note_tag_configs (
    user_id INTEGER PRIMARY KEY,
    tags_json TEXT NOT NULL DEFAULT '[]',
    customized INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  )
`)

const DEFAULT_NOTE_TAGS = ['随手记', '生活记录', '待办事项']
const MAX_NOTE_TAGS = 20
const MAX_TAG_CHARS = 10

function cleanTagNameInput(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/[\r\n\t\u0000-\u001f]+/g, ' ')
    .trim()
}

function validateTagList(rawTags) {
  if (!Array.isArray(rawTags)) throw httpError(400, 'tags 必须是数组')
  if (rawTags.length > MAX_NOTE_TAGS) throw httpError(400, `分类最多 ${MAX_NOTE_TAGS} 个`)
  const cleaned = []
  const seen = new Set()
  for (const item of rawTags) {
    const name = cleanTagNameInput(item)
    const len = Array.from(name).length
    if (len < 1 || len > MAX_TAG_CHARS) throw httpError(400, `分类名称需为 1~${MAX_TAG_CHARS} 个字`)
    if (seen.has(name)) throw httpError(400, `分类名称重复：${name}`)
    seen.add(name)
    cleaned.push(name)
  }
  return cleaned
}

function handleGetNoteTags(req, res, userId) {
  const row = db.prepare('SELECT tags_json, customized FROM note_tag_configs WHERE user_id = ?').get(userId)
  if (!row) {
    sendJson(res, 200, { tags: [...DEFAULT_NOTE_TAGS], customized: false })
    return
  }
  try {
    const tags = JSON.parse(row.tags_json || '[]')
    sendJson(res, 200, { tags: Array.isArray(tags) ? tags : [], customized: Boolean(row.customized) })
  } catch {
    sendJson(res, 200, { tags: [...DEFAULT_NOTE_TAGS], customized: false })
  }
}

async function handleSaveNoteTags(req, res, userId) {
  const body = await readJsonBody(req)
  const tags = validateTagList(body.tags)

  // 改名映射：{ 旧分类名: 新分类名 }
  const renames = []
  if (body.renames && typeof body.renames === 'object' && !Array.isArray(body.renames)) {
    for (const [fromRaw, toRaw] of Object.entries(body.renames)) {
      const from = cleanTagNameInput(fromRaw)
      const to = cleanTagNameInput(toRaw)
      if (from && from !== to) {
        renames.push({ from, to })
      }
    }
  }
  // 删除的分类：对应便签改为无标签（归入未分类）
  const removed = []
  if (Array.isArray(body.removed)) {
    for (const r of body.removed) {
      const name = cleanTagNameInput(r)
      if (name && !removed.includes(name)) removed.push(name)
    }
  }

  let updatedCount = 0
  const ts = nowMs()
  db.exec('BEGIN')
  try {
    const updTag = db.prepare('UPDATE notes SET tag = ? WHERE user_id = ? AND tag = ?')
    for (const item of renames) {
      updatedCount += Number(updTag.run(item.to, userId, item.from).changes || 0)
    }
    for (const name of removed) {
      updatedCount += Number(updTag.run('', userId, name).changes || 0)
    }
    db.prepare(
      `INSERT INTO note_tag_configs (user_id, tags_json, customized, updated_at) VALUES (?, ?, 1, ?)
       ON CONFLICT(user_id) DO UPDATE SET tags_json = excluded.tags_json, customized = 1, updated_at = excluded.updated_at`
    ).run(userId, JSON.stringify(tags), ts)
    db.exec('COMMIT')
  } catch (err) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // 忽略
    }
    throw err
  }

  sendJson(res, 200, { tags, customized: true, updatedCount })
}

// ---------------- 工具函数 ----------------

function nowMs() {
  return Date.now()
}

function httpError(status, message) {
  const err = new Error(message)
  err.status = status
  return err
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body)
  })
  res.end(body)
}

function normalizePathname(rawPath) {
  let pathname = rawPath || '/'
  if (pathname === '/storage-api') return '/'
  if (pathname.startsWith('/storage-api/')) pathname = pathname.slice('/storage-api'.length)
  return pathname || '/'
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_JSON_BYTES) {
        reject(httpError(413, '请求体过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        resolve(parsed && typeof parsed === 'object' ? parsed : {})
      } catch {
        reject(httpError(400, '请求体不是合法 JSON'))
      }
    })
    req.on('error', () => reject(httpError(400, '读取请求体失败')))
  })
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0)
    if (declared && declared > maxBytes) {
      reject(httpError(413, '文件超过大小限制'))
      return
    }
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBytes) {
        reject(httpError(413, '文件超过大小限制'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', () => reject(httpError(400, '读取上传内容失败')))
  })
}

// ---------------- 密钥加密（AI API Key 静态加密存储） ----------------

const SECRET_KEY = crypto.createHash('sha256').update(`storage-api-enc:${TOKEN_SECRET}`).digest()

function encryptSecret(plain) {
  const text = String(plain || '')
  if (!text) return ''
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', SECRET_KEY, iv)
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

function decryptSecret(stored) {
  const raw = String(stored || '')
  if (!raw) return ''
  if (!raw.startsWith('v1:')) return raw
  try {
    const parts = raw.split(':')
    if (parts.length !== 4) return ''
    const iv = Buffer.from(parts[1], 'base64')
    const tag = Buffer.from(parts[2], 'base64')
    const data = Buffer.from(parts[3], 'base64')
    const decipher = crypto.createDecipheriv('aes-256-gcm', SECRET_KEY, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
}

// ---------------- JWT（HS256，无依赖实现） ----------------

function base64url(input) {
  return Buffer.from(input).toString('base64url')
}

function signToken(userId, openid) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const now = Math.floor(nowMs() / 1000)
  const payload = base64url(JSON.stringify({ sub: userId, oid: openid, iat: now, exp: now + TOKEN_TTL_SECONDS }))
  const signature = crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${payload}`).digest('base64url')
  return `${header}.${payload}.${signature}`
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [header, payload, signature] = parts
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${payload}`).digest('base64url')
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!data || typeof data.sub !== 'number') return null
    const now = Math.floor(nowMs() / 1000)
    if (typeof data.exp !== 'number' || data.exp < now) return null
    return data
  } catch {
    return null
  }
}

function requireUserId(req) {
  const authHeader = String(req.headers.authorization || '')
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  const payload = verifyToken(token)
  if (!payload) throw httpError(401, '登录已失效，请重新登录')
  return payload.sub
}

// ---------------- 微信登录 ----------------

async function exchangeWechatCode(code) {
  if (!WX_APPSECRET) throw httpError(503, '服务端尚未配置微信 AppSecret')
  const params = new URLSearchParams({
    appid: WX_APPID,
    secret: WX_APPSECRET,
    js_code: code,
    grant_type: 'authorization_code'
  })
  let resp
  try {
    resp = await fetch(`https://api.weixin.qq.com/sns/jscode2session?${params.toString()}`, {
      signal: AbortSignal.timeout(8000)
    })
  } catch {
    throw httpError(502, '请求微信登录服务失败，请稍后重试')
  }
  let data
  try {
    data = await resp.json()
  } catch {
    throw httpError(502, '微信登录服务返回异常')
  }
  if (!data || data.errcode || !data.openid) {
    const msg = data && data.errmsg ? `微信登录失败：${data.errmsg}` : '微信登录失败'
    throw httpError(401, msg)
  }
  return data.openid
}

async function handleLogin(req, res) {
  const body = await readJsonBody(req)
  const code = typeof body.code === 'string' ? body.code.trim() : ''
  if (!code) throw httpError(400, '缺少登录 code')

  const openid = await exchangeWechatCode(code)
  const ts = nowMs()
  db.prepare(
    `INSERT INTO users (openid, created_at, last_login_at) VALUES (?, ?, ?)
     ON CONFLICT(openid) DO UPDATE SET last_login_at = excluded.last_login_at`
  ).run(openid, ts, ts)
  const user = db.prepare('SELECT id, openid, created_at FROM users WHERE openid = ?').get(openid)
  const token = signToken(Number(user.id), openid)
  sendJson(res, 200, { token, user: getUserProfile(Number(user.id)) })
}

// ---------------- 便签 CRUD ----------------

function assertString(value, maxLen, field) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw httpError(400, `${field} 类型错误`)
  if (value.length > maxLen) throw httpError(400, `${field} 过长`)
  return value
}

function parseNoteBody(body, existing) {
  const base = existing
    ? {
        content: existing.content,
        remark: existing.remark,
        images: noteRowToJson(existing).images,
        color_key: existing.color_key,
        tag: existing.tag,
        pinned: existing.pinned
      }
    : {
        content: '',
        remark: '',
        images: [],
        color_key: 'cream',
        tag: '',
        pinned: 0
      }
  const content = body.content !== undefined ? assertString(body.content, 5000, 'content') : base.content
  const remark = body.remark !== undefined ? assertString(body.remark, 2000, 'remark') : base.remark

  let images = base.images
  if (body.images !== undefined) {
    if (!Array.isArray(body.images)) throw httpError(400, 'images 必须是数组')
    if (body.images.length > 20) throw httpError(400, '图片数量过多')
    images = body.images
      .filter((item) => typeof item === 'string' && item.length <= 500)
      .slice(0, 20)
  }

  const colorKey = body.colorKey !== undefined ? assertString(body.colorKey, 30, 'colorKey') : base.color_key
  const tag = body.tag !== undefined ? assertString(body.tag, 50, 'tag') : base.tag
  const pinned =
    body.pinned !== undefined ? (body.pinned ? 1 : 0) : base.pinned

  return { content, remark, images: images.map(String), colorKey, tag, pinned }
}

function noteRowToJson(row) {
  let images = []
  try {
    const parsed = JSON.parse(row.images_json || '[]')
    if (Array.isArray(parsed)) images = parsed
  } catch {
    images = []
  }
  return {
    id: row.id,
    content: row.content,
    remark: row.remark,
    images,
    colorKey: row.color_key,
    tag: row.tag,
    pinned: Boolean(row.pinned),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

function generateNoteId() {
  return nowMs().toString(36) + crypto.randomBytes(3).toString('hex')
}

function serializeUserNote(userId, id) {
  const row = db.prepare('SELECT * FROM notes WHERE id = ? AND user_id = ?').get(id, userId)
  return row ? noteRowToJson(row) : null
}

function uploadedFilePrefix(userId) {
  return `${PUBLIC_BASE}/storage-api/uploads/${userId}/`
}

function removeOwnedUploadFiles(userId, urls) {
  if (!Array.isArray(urls) || !urls.length) return
  const prefix = uploadedFilePrefix(userId)
  for (const url of urls) {
    if (typeof url !== 'string' || !url.startsWith(prefix)) continue
    let name = ''
    try {
      name = decodeURIComponent(url.slice(prefix.length))
    } catch {
      continue
    }
    if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) continue
    const full = path.join(UPLOAD_DIR, String(userId), name)
    if (!full.startsWith(path.join(UPLOAD_DIR, String(userId)))) continue
    try {
      fs.unlinkSync(full)
    } catch {
      // 文件不存在则忽略
    }
  }
}

function cleanupRemovedImages(userId, oldImages, newImages) {
  const keep = new Set(newImages)
  const removed = oldImages.filter((url) => !keep.has(url))
  removeOwnedUploadFiles(userId, removed)
}

async function handleListNotes(req, res, userId) {
  const rows = db
    .prepare('SELECT * FROM notes WHERE user_id = ? ORDER BY pinned DESC, updated_at DESC')
    .all(userId)
  sendJson(res, 200, { notes: rows.map(noteRowToJson) })
}

async function handleCreateNote(req, res, userId) {
  const body = await readJsonBody(req)
  const ts = nowMs()
  const existingAtId = typeof body.id === 'string' && body.id ? db.prepare('SELECT * FROM notes WHERE id = ?').get(body.id) : null

  if (existingAtId && Number(existingAtId.user_id) !== userId) {
    throw httpError(409, '便签 ID 已存在')
  }

  const parsed = parseNoteBody(body, existingAtId || null)
  const id = existingAtId ? existingAtId.id : typeof body.id === 'string' && body.id.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(body.id)
    ? body.id
    : generateNoteId()
  const createdAt = Number.isFinite(Number(body.createdAt)) && Number(body.createdAt) > 0
    ? Number(body.createdAt)
    : existingAtId ? Number(existingAtId.created_at) : ts
  const updatedAt = Number.isFinite(Number(body.updatedAt)) && Number(body.updatedAt) > 0
    ? Number(body.updatedAt)
    : ts

  if (existingAtId) {
    const oldImages = noteRowToJson(existingAtId).images
    db.prepare(
      `UPDATE notes SET content=?, remark=?, images_json=?, color_key=?, tag=?, pinned=?, updated_at=?
       WHERE id=? AND user_id=?`
    ).run(parsed.content, parsed.remark, JSON.stringify(parsed.images), parsed.colorKey, parsed.tag, parsed.pinned, updatedAt, id, userId)
    cleanupRemovedImages(userId, oldImages, parsed.images)
  } else {
    db.prepare(
      `INSERT INTO notes (id, user_id, content, remark, images_json, color_key, tag, pinned, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, userId, parsed.content, parsed.remark, JSON.stringify(parsed.images), parsed.colorKey, parsed.tag, parsed.pinned, createdAt, updatedAt)
  }

  sendJson(res, 201, { note: serializeUserNote(userId, id) })
}

async function handleUpdateNote(req, res, userId, noteId) {
  const existing = db.prepare('SELECT * FROM notes WHERE id = ? AND user_id = ?').get(noteId, userId)
  if (!existing) throw httpError(404, '便签不存在')
  const body = await readJsonBody(req)
  const parsed = parseNoteBody(body, existing)
  const oldImages = noteRowToJson(existing).images
  const ts = nowMs()

  db.prepare(
    `UPDATE notes SET content=?, remark=?, images_json=?, color_key=?, tag=?, pinned=?, updated_at=?
     WHERE id=? AND user_id=?`
  ).run(parsed.content, parsed.remark, JSON.stringify(parsed.images), parsed.colorKey, parsed.tag, parsed.pinned, ts, noteId, userId)

  cleanupRemovedImages(userId, oldImages, parsed.images)
  sendJson(res, 200, { note: serializeUserNote(userId, noteId) })
}

async function handleDeleteNote(req, res, userId, noteId) {
  const existing = db.prepare('SELECT * FROM notes WHERE id = ? AND user_id = ?').get(noteId, userId)
  if (!existing) throw httpError(404, '便签不存在')
  const oldImages = noteRowToJson(existing).images
  db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(noteId, userId)
  removeOwnedUploadFiles(userId, oldImages)
  sendJson(res, 200, { ok: true })
}

// ---------------- AI 模型配置同步 ----------------

function aiModelRowToJson(row) {
  return {
    id: row.id,
    providerKey: row.provider_key,
    providerName: row.provider_name,
    modelName: row.model_name,
    apiKey: decryptSecret(row.api_key_enc),
    baseUrl: row.base_url,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }
}

async function handleListAiModels(req, res, userId) {
  const rows = db.prepare('SELECT * FROM ai_models WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC').all(userId)
  sendJson(res, 200, { models: rows.map(aiModelRowToJson) })
}

async function handleReplaceAiModels(req, res, userId) {
  const body = await readJsonBody(req)
  const list = Array.isArray(body.models) ? body.models : null
  if (!list) throw httpError(400, 'models 必须是数组')
  if (list.length > 50) throw httpError(400, '模型数量过多')

  const ts = nowMs()
  const normalized = []
  const seenIds = new Set()
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const item = {
      id: typeof raw.id === 'string' && raw.id && raw.id.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(raw.id) ? raw.id : generateNoteId(),
      providerKey: assertString(raw.providerKey, 40, 'providerKey') || 'custom',
      providerName: assertString(raw.providerName, 60, 'providerName'),
      modelName: assertString(raw.modelName, 200, 'modelName').trim(),
      apiKey: assertString(raw.apiKey, 500, 'apiKey').trim(),
      baseUrl: assertString(raw.baseUrl, 500, 'baseUrl').trim(),
      createdAt: Number.isFinite(Number(raw.createdAt)) && Number(raw.createdAt) > 0 ? Number(raw.createdAt) : ts,
      updatedAt: Number.isFinite(Number(raw.updatedAt)) && Number(raw.updatedAt) > 0 ? Number(raw.updatedAt) : ts
    }
    if (seenIds.has(item.id)) continue
    seenIds.add(item.id)
    normalized.push(item)
  }

  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM ai_models WHERE user_id = ?').run(userId)
    const insert = db.prepare(
      `INSERT INTO ai_models (id, user_id, provider_key, provider_name, model_name, api_key_enc, base_url, created_at, updated_at, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    normalized.forEach((item, index) => {
      insert.run(item.id, userId, item.providerKey, item.providerName, item.modelName, encryptSecret(item.apiKey), item.baseUrl, item.createdAt, item.updatedAt, index)
    })
    db.exec('COMMIT')
  } catch (err) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // 忽略
    }
    throw err
  }

  const rows = db.prepare('SELECT * FROM ai_models WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC').all(userId)
  sendJson(res, 200, { models: rows.map(aiModelRowToJson) })
}

// ---------------- 图片上传 ----------------

function detectImageExt(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png'
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg'
  if (buf.length >= 6 && (buf.slice(0, 6).toString('ascii') === 'GIF87a' || buf.slice(0, 6).toString('ascii') === 'GIF89a')) return 'gif'
  if (buf.length >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp'
  return ''
}

async function handleUpload(req, res, userId) {
  const buf = await readRawBody(req, MAX_UPLOAD_BYTES)
  if (!buf.length) throw httpError(400, '上传内容为空')
  const ext = detectImageExt(buf)
  if (!ext) throw httpError(400, '仅支持上传 jpg/png/gif/webp 图片')

  const userDir = path.join(UPLOAD_DIR, String(userId))
  fs.mkdirSync(userDir, { recursive: true })
  const fileName = `${nowMs().toString(36)}-${crypto.randomBytes(16).toString('hex')}.${ext}`
  fs.writeFileSync(path.join(userDir, fileName), buf)

  sendJson(res, 201, {
    url: `${uploadedFilePrefix(userId)}${fileName}`,
    size: buf.length
  })
}

// ---------------- 路由分发 ----------------

async function route(req, res) {
  const url = new URL(req.url || '/', 'http://localhost')
  const pathname = normalizePathname(url.pathname)
  const method = (req.method || 'GET').toUpperCase()

  if (pathname === '/health' && method === 'GET') {
    sendJson(res, 200, { ok: true, service: 'storage-api', time: nowMs() })
    return
  }

  if (pathname === '/auth/login' && method === 'POST') {
    await handleLogin(req, res)
    return
  }

  if (pathname === '/me' && method === 'GET') {
    const userId = requireUserId(req)
    sendJson(res, 200, { user: getUserProfile(userId) })
    return
  }

  if (pathname === '/me/profile' && method === 'PUT') {
    await handleUpdateProfile(req, res, requireUserId(req))
    return
  }

  if (pathname === '/note-tags' && method === 'GET') {
    handleGetNoteTags(req, res, requireUserId(req))
    return
  }

  if (pathname === '/note-tags' && method === 'PUT') {
    await handleSaveNoteTags(req, res, requireUserId(req))
    return
  }

  if (pathname === '/live/rooms' && method === 'GET') {
    requireUserId(req)
    sendJson(res, 200, { rooms: liveApi ? liveApi.listActiveRooms() : [] })
    return
  }

  if (pathname === '/notes' && method === 'GET') {
    await handleListNotes(req, res, requireUserId(req))
    return
  }
  if (pathname === '/notes' && method === 'POST') {
    await handleCreateNote(req, res, requireUserId(req))
    return
  }

  const noteMatch = pathname.match(/^\/notes\/([^/]+)$/)
  if (noteMatch) {
    const noteId = decodeURIComponent(noteMatch[1])
    const userId = requireUserId(req)
    if (method === 'PUT') {
      await handleUpdateNote(req, res, userId, noteId)
      return
    }
    if (method === 'DELETE') {
      await handleDeleteNote(req, res, userId, noteId)
      return
    }
  }

  if (pathname === '/ai-models' && method === 'GET') {
    await handleListAiModels(req, res, requireUserId(req))
    return
  }
  if (pathname === '/ai-models' && method === 'PUT') {
    await handleReplaceAiModels(req, res, requireUserId(req))
    return
  }

  if (pathname === '/upload' && method === 'POST') {
    await handleUpload(req, res, requireUserId(req))
    return
  }

  throw httpError(404, '接口不存在')
}

const server = http.createServer((req, res) => {
  route(req, res).catch((err) => {
    const status = err && err.status ? err.status : 500
    if (status >= 500) {
      console.error('[storage-api] error:', req.method, req.url, err)
    }
    if (!res.headersSent) {
      sendJson(res, status, { error: err && err.message ? err.message : '服务器内部错误' })
    } else {
      res.end()
    }
  })
})

// 挂载 Chorus 直播 WebSocket（/storage-api/ws），与主服务共用 users 表与 JWT
let liveApi = null
try {
  liveApi = require('./live').initLive({ server, db, verifyToken, getUserProfile })
} catch (err) {
  console.error('[storage-api] failed to init live websocket:', err)
}

server.listen(PORT, HOST, () => {
  console.log(`[storage-api] listening on http://${HOST}:${PORT} data=${DATA_DIR}`)
})

process.on('unhandledRejection', (err) => {
  console.error('[storage-api] unhandledRejection:', err)
})
process.on('uncaughtException', (err) => {
  console.error('[storage-api] uncaughtException:', err)
})

module.exports = { server, db, signToken, verifyToken, encryptSecret, decryptSecret, getUserProfile }
