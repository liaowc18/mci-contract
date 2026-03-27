import { Hono } from 'hono'
import { getUserFromRequest } from '../lib/auth'

type Bindings = { DB: D1Database; KV: KVNamespace }
const collab = new Hono<{ Bindings: Bindings }>()

const ONLINE_TTL = 30 // 30秒内算在线
const COLLAB_LOCK_TTL = 10 // 块锁定10秒

// 心跳：更新在线状态
collab.post('/:id/heartbeat', async (c) => {
  const { KV } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')
  const { cursor_block_id } = await c.req.json().catch(() => ({})) as any

  const key = `online:${id}:${user.user_id}`
  const data = { user_id: user.user_id, name: user.name, cursor_block_id, ts: Date.now() }
  await KV.put(key, JSON.stringify(data), { expirationTtl: ONLINE_TTL })

  return c.json({ success: true })
})

// 获取在线人员列表
collab.get('/:id/online', async (c) => {
  const { KV } = c.env
  const id = c.req.param('id')

  const list = await KV.list({ prefix: `online:${id}:` })
  const users: any[] = []
  for (const key of list.keys) {
    const val = await KV.get(key.name)
    if (val) {
      const data = JSON.parse(val)
      if (Date.now() - data.ts < ONLINE_TTL * 1000) {
        users.push(data)
      }
    }
  }

  return c.json({ success: true, data: users })
})

// 获取合同协作状态（轮询用：最新修改、在线人员、评论）
collab.get('/:id/state', async (c) => {
  const { DB, KV } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')
  const lastSyncVersion = parseInt(c.req.query('version') || '0')

  // 获取合同当前版本
  const contract = await DB.prepare(
    'SELECT version, updated_at, content_json FROM contracts WHERE id = ?'
  ).bind(id).first() as any

  if (!contract) return c.json({ success: false, message: '合同不存在' }, 404)

  // 在线人员
  const onlineList = await KV.list({ prefix: `online:${id}:` })
  const onlineUsers: any[] = []
  for (const key of onlineList.keys) {
    const val = await KV.get(key.name)
    if (val) {
      const data = JSON.parse(val)
      if (Date.now() - data.ts < ONLINE_TTL * 1000) {
        onlineUsers.push({ user_id: data.user_id, name: data.name, cursor_block_id: data.cursor_block_id })
      }
    }
  }

  // 未读评论数
  const commentCount = await DB.prepare(
    'SELECT COUNT(*) as count FROM contract_comments WHERE contract_id = ? AND resolved = 0'
  ).bind(id).first() as any

  // 是否有新版本
  const hasNewVersion = contract.version > lastSyncVersion

  return c.json({
    success: true,
    data: {
      version: contract.version,
      updated_at: contract.updated_at,
      has_new_version: hasNewVersion,
      content_json: hasNewVersion ? JSON.parse(contract.content_json) : null,
      online_users: onlineUsers,
      unresolved_comments: commentCount?.count || 0
    }
  })
})

// 锁定/解锁块（防止同时编辑同一条款）
collab.post('/:id/lock/:block_id', async (c) => {
  const { KV } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')
  const blockId = c.req.param('block_id')

  const lockKey = `lock:${id}:${blockId}`
  const existing = await KV.get(lockKey)
  if (existing) {
    const lockData = JSON.parse(existing)
    if (lockData.user_id !== user.user_id) {
      return c.json({ success: false, locked_by: lockData, message: `该条款正在被 ${lockData.name} 编辑` })
    }
  }

  await KV.put(lockKey, JSON.stringify({ user_id: user.user_id, name: user.name, ts: Date.now() }), { expirationTtl: COLLAB_LOCK_TTL })
  return c.json({ success: true })
})

collab.delete('/:id/lock/:block_id', async (c) => {
  const { KV } = c.env
  const id = c.req.param('id')
  const blockId = c.req.param('block_id')
  await KV.delete(`lock:${id}:${blockId}`)
  return c.json({ success: true })
})

// 获取所有块的锁定状态
collab.get('/:id/locks', async (c) => {
  const { KV } = c.env
  const id = c.req.param('id')
  const list = await KV.list({ prefix: `lock:${id}:` })
  const locks: Record<string, any> = {}
  for (const key of list.keys) {
    const val = await KV.get(key.name)
    if (val) {
      const blockId = key.name.replace(`lock:${id}:`, '')
      locks[blockId] = JSON.parse(val)
    }
  }
  return c.json({ success: true, data: locks })
})

export default collab
