import { Hono } from 'hono'
import { getUserFromRequest } from '../lib/auth'

type Bindings = { DB: D1Database; KV: KVNamespace }
const contracts = new Hono<{ Bindings: Bindings }>()

// 获取合同列表
contracts.get('/', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const status = c.req.query('status') || ''
  const search = c.req.query('search') || ''
  const page = parseInt(c.req.query('page') || '1')
  const limit = 20
  const offset = (page - 1) * limit

  // 查询用户自己的合同 + 协作合同
  let query = `
    SELECT DISTINCT c.id, c.title, c.type, c.status, c.version, c.word_count,
      c.owner_id, c.owner_name, c.created_at, c.updated_at
    FROM contracts c
    LEFT JOIN contract_collaborators cc ON c.id = cc.contract_id
    WHERE (c.owner_id = ? OR cc.user_id = ?)
  `
  const params: any[] = [user.user_id, user.user_id]

  if (status) { query += ' AND c.status = ?'; params.push(status) }
  if (search) { query += ' AND c.title LIKE ?'; params.push(`%${search}%`) }
  query += ' ORDER BY c.updated_at DESC LIMIT ? OFFSET ?'
  params.push(limit, offset)

  const results = await DB.prepare(query).bind(...params).all()

  // 统计
  const stats = await DB.prepare(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN status='draft' THEN 1 ELSE 0 END) as draft,
      SUM(CASE WHEN status='reviewing' THEN 1 ELSE 0 END) as reviewing,
      SUM(CASE WHEN status='finalized' THEN 1 ELSE 0 END) as finalized
    FROM contracts WHERE owner_id = ?
  `).bind(user.user_id).first() as any

  return c.json({ success: true, data: results.results, stats, page, limit })
})

// 获取合同详情
contracts.get('/:id', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')

  const contract = await DB.prepare('SELECT * FROM contracts WHERE id = ?').bind(id).first() as any
  if (!contract) return c.json({ success: false, message: '合同不存在' }, 404)

  // 验证权限
  const hasAccess = contract.owner_id === user.user_id ||
    await DB.prepare('SELECT id FROM contract_collaborators WHERE contract_id = ? AND user_id = ?')
      .bind(id, user.user_id).first()

  if (!hasAccess) return c.json({ success: false, message: '无权限访问' }, 403)

  // 获取协作者
  const collaborators = await DB.prepare(
    'SELECT * FROM contract_collaborators WHERE contract_id = ?'
  ).bind(id).all()

  // 获取评论数
  const commentCount = await DB.prepare(
    'SELECT COUNT(*) as count FROM contract_comments WHERE contract_id = ? AND resolved = 0'
  ).bind(id).first() as any

  return c.json({
    success: true,
    data: {
      ...contract,
      content_json: JSON.parse(contract.content_json || '[]'),
      variables_json: JSON.parse(contract.variables_json || '{}'),
      collaborators: collaborators.results,
      unresolved_comments: commentCount?.count || 0,
      is_owner: contract.owner_id === user.user_id
    }
  })
})

// 创建合同
contracts.post('/', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const body = await c.req.json() as any

  const { title, type, content_json, variables_json, template_id } = body
  if (!title) return c.json({ success: false, message: '标题不能为空' }, 400)

  const contentStr = JSON.stringify(content_json || [])
  const varsStr = JSON.stringify(variables_json || {})
  const wordCount = extractTextFromBlocks(content_json || []).length

  const result = await DB.prepare(`
    INSERT INTO contracts (title, type, status, content_json, variables_json, template_id, owner_id, owner_name, word_count)
    VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?)
  `).bind(title, type || 'custom', contentStr, varsStr, template_id || null, user.user_id, user.name || '未知用户', wordCount).run()

  const contractId = result.meta.last_row_id

  // 保存初始版本
  await DB.prepare(`
    INSERT INTO contract_versions (contract_id, version_num, content_json, variables_json, title, editor_id, editor_name, change_summary)
    VALUES (?, 1, ?, ?, ?, ?, ?, '初始创建')
  `).bind(contractId, contentStr, varsStr, title, user.user_id, user.name || '').run()

  return c.json({ success: true, data: { id: contractId, title, status: 'draft' } })
})

// 更新合同内容
contracts.put('/:id', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')
  const body = await c.req.json() as any

  const contract = await DB.prepare('SELECT * FROM contracts WHERE id = ?').bind(id).first() as any
  if (!contract) return c.json({ success: false, message: '合同不存在' }, 404)

  const hasAccess = contract.owner_id === user.user_id ||
    await DB.prepare('SELECT id FROM contract_collaborators WHERE contract_id = ? AND user_id = ? AND permission = ?')
      .bind(id, user.user_id, 'editor').first()
  if (!hasAccess) return c.json({ success: false, message: '无编辑权限' }, 403)

  const { title, content_json, variables_json, status, save_version, change_summary } = body
  const contentStr = JSON.stringify(content_json || JSON.parse(contract.content_json))
  const varsStr = JSON.stringify(variables_json || JSON.parse(contract.variables_json))
  const newTitle = title || contract.title
  const newStatus = status || contract.status
  const wordCount = extractTextFromBlocks(JSON.parse(contentStr)).length
  const newVersion = save_version ? contract.version + 1 : contract.version

  await DB.prepare(`
    UPDATE contracts SET title=?, content_json=?, variables_json=?, status=?, version=?, word_count=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `).bind(newTitle, contentStr, varsStr, newStatus, newVersion, wordCount, id).run()

  // 记录留痕
  if (save_version) {
    await DB.prepare(`
      INSERT INTO contract_versions (contract_id, version_num, content_json, variables_json, title, editor_id, editor_name, change_summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(id, newVersion, contentStr, varsStr, newTitle, user.user_id, user.name || '', change_summary || '手动保存').run()
  }

  return c.json({ success: true, data: { id, version: newVersion } })
})

// 删除合同
contracts.delete('/:id', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')

  const contract = await DB.prepare('SELECT * FROM contracts WHERE id = ?').bind(id).first() as any
  if (!contract) return c.json({ success: false, message: '合同不存在' }, 404)
  if (contract.owner_id !== user.user_id) return c.json({ success: false, message: '只有创建者可删除' }, 403)

  await DB.prepare('DELETE FROM contracts WHERE id = ?').bind(id).run()
  return c.json({ success: true })
})

// 获取版本历史
contracts.get('/:id/versions', async (c) => {
  const { DB } = c.env
  const id = c.req.param('id')
  const versions = await DB.prepare(
    'SELECT id, version_num, title, editor_id, editor_name, change_summary, created_at FROM contract_versions WHERE contract_id = ? ORDER BY version_num DESC'
  ).bind(id).all()
  return c.json({ success: true, data: versions.results })
})

// 获取指定版本内容
contracts.get('/:id/versions/:vnum', async (c) => {
  const { DB } = c.env
  const id = c.req.param('id')
  const vnum = c.req.param('vnum')
  const version = await DB.prepare(
    'SELECT * FROM contract_versions WHERE contract_id = ? AND version_num = ?'
  ).bind(id, vnum).first() as any
  if (!version) return c.json({ success: false, message: '版本不存在' }, 404)
  return c.json({
    success: true,
    data: {
      ...version,
      content_json: JSON.parse(version.content_json || '[]'),
      variables_json: JSON.parse(version.variables_json || '{}')
    }
  })
})

// 回滚到指定版本
contracts.post('/:id/versions/:vnum/restore', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')
  const vnum = c.req.param('vnum')

  const version = await DB.prepare(
    'SELECT * FROM contract_versions WHERE contract_id = ? AND version_num = ?'
  ).bind(id, vnum).first() as any
  if (!version) return c.json({ success: false, message: '版本不存在' }, 404)

  const contract = await DB.prepare('SELECT version FROM contracts WHERE id = ?').bind(id).first() as any
  const newVersion = contract.version + 1

  await DB.prepare(`
    UPDATE contracts SET content_json=?, variables_json=?, title=?, version=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
  `).bind(version.content_json, version.variables_json, version.title, newVersion, id).run()

  await DB.prepare(`
    INSERT INTO contract_versions (contract_id, version_num, content_json, variables_json, title, editor_id, editor_name, change_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(id, newVersion, version.content_json, version.variables_json, version.title, user.user_id, user.name || '', `回滚到版本 v${vnum}`).run()

  return c.json({ success: true, data: { version: newVersion } })
})

// 评论相关
contracts.get('/:id/comments', async (c) => {
  const { DB } = c.env
  const id = c.req.param('id')
  const comments = await DB.prepare(
    'SELECT * FROM contract_comments WHERE contract_id = ? ORDER BY created_at DESC'
  ).bind(id).all()
  return c.json({ success: true, data: comments.results })
})

contracts.post('/:id/comments', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')
  const { content, block_id, parent_id } = await c.req.json() as any

  const result = await DB.prepare(`
    INSERT INTO contract_comments (contract_id, block_id, user_id, user_name, content, parent_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(id, block_id || null, user.user_id, user.name || '', content, parent_id || null).run()

  return c.json({ success: true, data: { id: result.meta.last_row_id } })
})

contracts.put('/:id/comments/:cid/resolve', async (c) => {
  const { DB } = c.env
  const cid = c.req.param('cid')
  await DB.prepare('UPDATE contract_comments SET resolved = 1 WHERE id = ?').bind(cid).run()
  return c.json({ success: true })
})

// 协作者管理
contracts.get('/:id/collaborators', async (c) => {
  const { DB } = c.env
  const id = c.req.param('id')
  const colls = await DB.prepare('SELECT * FROM contract_collaborators WHERE contract_id = ?').bind(id).all()
  return c.json({ success: true, data: colls.results })
})

contracts.post('/:id/collaborators', async (c) => {
  const { DB } = c.env
  const user = getUserFromRequest(c.req.raw)
  const id = c.req.param('id')
  const { user_id, user_name, user_email, permission } = await c.req.json() as any

  await DB.prepare(`
    INSERT OR REPLACE INTO contract_collaborators (contract_id, user_id, user_name, user_email, permission, invited_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(id, user_id, user_name || '', user_email || '', permission || 'editor', user.user_id).run()

  return c.json({ success: true })
})

contracts.delete('/:id/collaborators/:uid', async (c) => {
  const { DB } = c.env
  const id = c.req.param('id')
  const uid = c.req.param('uid')
  await DB.prepare('DELETE FROM contract_collaborators WHERE contract_id = ? AND user_id = ?').bind(id, uid).run()
  return c.json({ success: true })
})

// 辅助函数：提取文本
function extractTextFromBlocks(blocks: any[]): string {
  return blocks.map(b => (b.content || '') + (b.title || '')).join(' ')
}

export default contracts
