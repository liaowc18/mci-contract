import { Hono } from 'hono'

type Bindings = { DB: D1Database; KV: KVNamespace }
const templates = new Hono<{ Bindings: Bindings }>()

// 获取所有模板（按行业分类）
templates.get('/', async (c) => {
  const { DB } = c.env
  const category = c.req.query('category') || ''
  const industry = c.req.query('industry') || ''
  const search = c.req.query('search') || ''

  let query = 'SELECT id, name, category, industry, description, variables_schema FROM contract_templates WHERE 1=1'
  const params: string[] = []

  if (category) { query += ' AND category = ?'; params.push(category) }
  if (industry) { query += ' AND industry = ?'; params.push(industry) }
  if (search) { query += ' AND (name LIKE ? OR description LIKE ?)'; params.push(`%${search}%`, `%${search}%`) }
  query += ' ORDER BY industry, name'

  const results = await DB.prepare(query).bind(...params).all()

  // 按行业分组
  const grouped: Record<string, any[]> = {}
  for (const t of results.results as any[]) {
    if (!grouped[t.industry]) grouped[t.industry] = []
    grouped[t.industry].push({
      ...t,
      variables_schema: JSON.parse(t.variables_schema || '[]')
    })
  }

  return c.json({ success: true, data: grouped, list: results.results })
})

// 获取模板详情（含完整内容）
templates.get('/:id', async (c) => {
  const { DB } = c.env
  const id = c.req.param('id')
  try {
    const tmpl = await DB.prepare('SELECT * FROM contract_templates WHERE id = ?').bind(id).first() as any
    if (!tmpl) return c.json({ success: false, message: '模板不存在' }, 404)
    
    let variables_schema = []
    let content_json = []
    try { variables_schema = JSON.parse(tmpl.variables_schema || '[]') } catch { variables_schema = [] }
    try { content_json = JSON.parse(tmpl.content_json || '[]') } catch { content_json = [] }
    
    return c.json({
      success: true,
      data: { ...tmpl, variables_schema, content_json }
    })
  } catch (err: any) {
    return c.json({ success: false, message: err.message }, 500)
  }
})

export default templates
