-- 合同模板表
CREATE TABLE IF NOT EXISTS contract_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  industry TEXT NOT NULL,
  description TEXT,
  variables_schema TEXT NOT NULL DEFAULT '[]',
  content_json TEXT NOT NULL DEFAULT '[]',
  is_builtin INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 合同表
CREATE TABLE IF NOT EXISTS contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'custom',
  status TEXT NOT NULL DEFAULT 'draft',
  content_json TEXT NOT NULL DEFAULT '[]',
  variables_json TEXT NOT NULL DEFAULT '{}',
  template_id INTEGER,
  owner_id TEXT NOT NULL,
  owner_name TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  word_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (template_id) REFERENCES contract_templates(id)
);

-- 合同版本历史表
CREATE TABLE IF NOT EXISTS contract_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL,
  version_num INTEGER NOT NULL,
  content_json TEXT NOT NULL DEFAULT '[]',
  variables_json TEXT NOT NULL DEFAULT '{}',
  title TEXT NOT NULL,
  editor_id TEXT NOT NULL,
  editor_name TEXT,
  change_summary TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
);

-- 协作者表
CREATE TABLE IF NOT EXISTS contract_collaborators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT,
  user_email TEXT,
  permission TEXT NOT NULL DEFAULT 'editor',
  invited_by TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE,
  UNIQUE(contract_id, user_id)
);

-- 评论/批注表
CREATE TABLE IF NOT EXISTS contract_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL,
  block_id TEXT,
  user_id TEXT NOT NULL,
  user_name TEXT,
  content TEXT NOT NULL,
  resolved INTEGER DEFAULT 0,
  parent_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
);

-- 修改留痕表
CREATE TABLE IF NOT EXISTS contract_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT,
  change_type TEXT NOT NULL,
  block_id TEXT,
  old_content TEXT,
  new_content TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_contracts_owner ON contracts(owner_id);
CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status);
CREATE INDEX IF NOT EXISTS idx_versions_contract ON contract_versions(contract_id);
CREATE INDEX IF NOT EXISTS idx_collaborators_contract ON contract_collaborators(contract_id);
CREATE INDEX IF NOT EXISTS idx_collaborators_user ON contract_collaborators(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_contract ON contract_comments(contract_id);
CREATE INDEX IF NOT EXISTS idx_changes_contract ON contract_changes(contract_id);
CREATE INDEX IF NOT EXISTS idx_templates_category ON contract_templates(category);
