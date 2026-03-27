// JWT 鉴权工具 - 对接已有账户体系
export interface UserInfo {
  user_id: string
  name?: string
  email?: string
}

export function parseUserFromJWT(token: string): UserInfo | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(atob(parts[1]))
    if (!payload.user_id && !payload.sub && !payload.id) return null
    return {
      user_id: payload.user_id || payload.sub || payload.id || 'unknown',
      name: payload.name || payload.username || payload.nickname || '用户',
      email: payload.email || ''
    }
  } catch {
    return null
  }
}

export function getUserFromRequest(req: Request): UserInfo {
  const authHeader = req.headers.get('Authorization') || ''
  const token = authHeader.replace('Bearer ', '')
  if (token) {
    const user = parseUserFromJWT(token)
    if (user) return user
  }
  // 开发模式：从查询参数读取
  const url = new URL(req.url)
  const devUserId = url.searchParams.get('dev_user_id')
  if (devUserId) {
    return { user_id: devUserId, name: url.searchParams.get('dev_name') || '开发用户', email: '' }
  }
  // 默认演示用户
  return { user_id: 'demo_user', name: '演示用户', email: 'demo@example.com' }
}
