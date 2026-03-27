import { Hono } from 'hono'
import { getUserFromRequest } from '../lib/auth'

type Bindings = { DB: D1Database; KV: KVNamespace }
const ai = new Hono<{ Bindings: Bindings }>()

const QWEN_API_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions'

async function callQwen(apiKey: string, messages: any[], stream = false): Promise<any> {
  const resp = await fetch(QWEN_API_URL, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen-plus',
      messages,
      stream,
      temperature: 0.3,
      max_tokens: 4000
    })
  })
  if (!resp.ok) {
    const err = await resp.text()
    throw new Error(`Qwen API error: ${resp.status} ${err}`)
  }
  if (stream) return resp
  return resp.json()
}

// AI生成合同（流式）
ai.post('/generate', async (c) => {
  const { KV } = c.env
  const apiKey = await KV.get('QWEN_API_KEY') || (c.env as any).QWEN_API_KEY
  if (!apiKey) return c.json({ success: false, message: '请先配置 Qwen API Key' }, 400)

  const { prompt, type, variables } = await c.req.json() as any
  if (!prompt) return c.json({ success: false, message: '请描述合同需求' }, 400)

  const systemPrompt = `你是一位专业的中国法律合同起草专家，精通《合同法》《民法典》等相关法律法规。
请根据用户需求生成专业、完整、合法合规的合同文本。

输出要求：
1. 严格以JSON格式输出，不要有任何多余文字
2. JSON结构为：{"title":"合同名称","blocks":[...]}
3. blocks数组中每个元素结构：
   - {"id":"唯一id","type":"title","content":"合同名称"}  (标题，只有一个)
   - {"id":"唯一id","type":"paragraph","content":"正文段落，如甲乙方信息"}
   - {"id":"唯一id","type":"clause","title":"第X条 标题","content":"条款内容，支持\\n换行"}
   - {"id":"唯一id","type":"signature","content":"签署区域文本"}
4. id格式：block_1, block_2, ...
5. 合同条款要完整、专业，符合中国法律要求
6. 变量用 {{变量名}} 表示，如 {{甲方名称}}、{{签订日期}}`

  const userMsg = variables
    ? `请生成合同。需求：${prompt}\n已知变量信息：${JSON.stringify(variables)}`
    : `请生成合同。需求：${prompt}`

  try {
    const resp = await callQwen(apiKey, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMsg }
    ])

    const content = resp.choices?.[0]?.message?.content || ''
    
    // 解析JSON
    let parsed: any = null
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0])
      }
    } catch {
      // 如果解析失败，把原始内容包装成块
      parsed = {
        title: '生成的合同',
        blocks: [{ id: 'block_1', type: 'paragraph', content }]
      }
    }

    return c.json({ success: true, data: parsed })
  } catch (err: any) {
    return c.json({ success: false, message: err.message }, 500)
  }
})

// AI审查合同
ai.post('/review', async (c) => {
  const { KV } = c.env
  const apiKey = await KV.get('QWEN_API_KEY') || (c.env as any).QWEN_API_KEY
  if (!apiKey) return c.json({ success: false, message: '请先配置 Qwen API Key' }, 400)

  const { content_json, contract_type } = await c.req.json() as any

  const contractText = (content_json as any[])
    .map((b: any) => b.title ? `${b.title}\n${b.content}` : b.content)
    .join('\n\n')

  const systemPrompt = `你是一位资深法律顾问，专门审查合同风险。
请对提供的合同进行全面审查，输出JSON格式的审查报告：

{
  "overall_risk": "low/medium/high",
  "summary": "总体评价（1-2句话）",
  "risks": [
    {
      "level": "high/medium/low",
      "type": "风险类型",
      "title": "风险标题",
      "description": "详细说明",
      "suggestion": "修改建议"
    }
  ],
  "missing_clauses": ["缺失条款1", "缺失条款2"],
  "compliance_issues": ["合规问题1"],
  "positive_points": ["合同亮点1", "合同亮点2"]
}`

  try {
    const resp = await callQwen(apiKey, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `请审查以下${contract_type || ''}合同：\n\n${contractText}` }
    ])

    const content = resp.choices?.[0]?.message?.content || ''
    let parsed: any = null
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/)
      if (jsonMatch) parsed = JSON.parse(jsonMatch[0])
    } catch {
      parsed = {
        overall_risk: 'medium',
        summary: '审查完成，请查看详细结果',
        risks: [{ level: 'medium', type: '解析错误', title: '原始审查结果', description: content, suggestion: '请人工审阅' }],
        missing_clauses: [],
        compliance_issues: [],
        positive_points: []
      }
    }

    return c.json({ success: true, data: parsed })
  } catch (err: any) {
    return c.json({ success: false, message: err.message }, 500)
  }
})

// AI润色指定段落
ai.post('/polish', async (c) => {
  const { KV } = c.env
  const apiKey = await KV.get('QWEN_API_KEY') || (c.env as any).QWEN_API_KEY
  if (!apiKey) return c.json({ success: false, message: '请先配置 Qwen API Key' }, 400)

  const { text, instruction } = await c.req.json() as any
  if (!text) return c.json({ success: false, message: '请提供要润色的文本' }, 400)

  const prompt = instruction
    ? `请按照以下要求修改这段合同文本：${instruction}\n\n原文：${text}\n\n只输出修改后的文本，不要其他说明。`
    : `请将以下合同文本改写得更加专业、严谨，符合法律文书规范：\n\n${text}\n\n只输出改写后的文本，不要其他说明。`

  try {
    const resp = await callQwen(apiKey, [{ role: 'user', content: prompt }])
    const result = resp.choices?.[0]?.message?.content || text
    return c.json({ success: true, data: { text: result } })
  } catch (err: any) {
    return c.json({ success: false, message: err.message }, 500)
  }
})

// AI补充条款建议
ai.post('/suggest-clauses', async (c) => {
  const { KV } = c.env
  const apiKey = await KV.get('QWEN_API_KEY') || (c.env as any).QWEN_API_KEY
  if (!apiKey) return c.json({ success: false, message: '请先配置 Qwen API Key' }, 400)

  const { contract_type, existing_clauses } = await c.req.json() as any

  const prompt = `对于一份"${contract_type || '通用'}"合同，当前已有条款：${existing_clauses?.join('、') || '无'}。
请推荐5个重要的补充条款，以JSON数组输出：
[
  {"title": "条款名称", "content": "建议的条款内容", "reason": "为什么重要"},
  ...
]
只输出JSON数组，不要其他内容。`

  try {
    const resp = await callQwen(apiKey, [{ role: 'user', content: prompt }])
    const content = resp.choices?.[0]?.message?.content || '[]'
    let parsed: any[] = []
    try {
      const jsonMatch = content.match(/\[[\s\S]*\]/)
      if (jsonMatch) parsed = JSON.parse(jsonMatch[0])
    } catch { parsed = [] }
    return c.json({ success: true, data: parsed })
  } catch (err: any) {
    return c.json({ success: false, message: err.message }, 500)
  }
})

// 设置/获取 API Key（存入KV）
ai.post('/config', async (c) => {
  const { KV } = c.env
  const { qwen_api_key } = await c.req.json() as any
  if (!qwen_api_key) return c.json({ success: false, message: 'API Key 不能为空' }, 400)
  await KV.put('QWEN_API_KEY', qwen_api_key)
  return c.json({ success: true, message: 'API Key 已保存' })
})

ai.get('/config/status', async (c) => {
  const { KV } = c.env
  const key = await KV.get('QWEN_API_KEY')
  return c.json({ success: true, data: { configured: !!key } })
})

export default ai
