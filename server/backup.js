#!/usr/bin/env node
/**
 * storage-api 每日备份脚本
 * 使用 node:sqlite 内置 backup 在线快照 SQLite，再连同 uploads 目录打包到 /root/backup/rolling/
 * 保留最近 14 天
 */
'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { DatabaseSync, backup } = require('node:sqlite')

const BASE_DIR = __dirname

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf('=')
    if (idx <= 0) continue
    const key = trimmed.slice(0, idx).trim()
    if (process.env[key] === undefined) process.env[key] = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '')
  }
}

loadEnvFile(path.join(BASE_DIR, '.env'))

const DATA_DIR = process.env.DATA_DIR || path.join(BASE_DIR, 'data')
const DB_PATH = path.join(DATA_DIR, 'storage.db')
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')
const BACKUP_DIR = process.env.BACKUP_DIR || '/root/backup/rolling'
const KEEP_DAYS = 14

function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

async function main() {
  if (!fs.existsSync(DB_PATH)) {
    console.error('[backup] database not found:', DB_PATH)
    process.exit(1)
  }
  fs.mkdirSync(BACKUP_DIR, { recursive: true })

  const ts = stamp()
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-backup-'))
  const snapshotPath = path.join(tmpDir, 'storage.db')
  const archivePath = path.join(BACKUP_DIR, `storage-backend-${ts}.tar.gz`)

  const db = new DatabaseSync(DB_PATH)
  try {
    await backup(db, snapshotPath)
  } finally {
    db.close()
  }

  const args = ['czf', archivePath, '-C', tmpDir, 'storage.db']
  if (fs.existsSync(UPLOAD_DIR)) {
    args.push('-C', DATA_DIR, 'uploads')
  }
  const tar = spawnSync('tar', args, { encoding: 'utf8' })
  fs.rmSync(tmpDir, { recursive: true, force: true })
  if (tar.status !== 0) {
    console.error('[backup] tar failed:', tar.stderr)
    process.exit(1)
  }

  // 清理超过保留天数的旧备份
  const cutoff = Date.now() - KEEP_DAYS * 86400 * 1000
  for (const name of fs.readdirSync(BACKUP_DIR)) {
    if (!name.startsWith('storage-backend-') || !name.endsWith('.tar.gz')) continue
    const full = path.join(BACKUP_DIR, name)
    try {
      const stat = fs.statSync(full)
      if (stat.mtimeMs < cutoff) fs.unlinkSync(full)
    } catch {
      // 忽略单个文件清理失败
    }
  }
  console.log(`[backup] done: ${archivePath}`)
}

main().catch((err) => {
  console.error('[backup] failed:', err)
  process.exit(1)
})
