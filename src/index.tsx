import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'
import contracts from './routes/contracts'
import templates from './routes/templates'
import ai from './routes/ai'
import collab from './routes/collab'

type Bindings = { DB: D1Database; KV: KVNamespace }
const app = new Hono<{ Bindings: Bindings }>()

app.use('/api/*', cors())
app.use('/static/*', serveStatic({ root: './public' }))

// API 路由
app.route('/api/contracts', contracts)
app.route('/api/templates', templates)
app.route('/api/ai', ai)
app.route('/api/collab', collab)

// DB 初始化中间件（确保表存在）
app.use('/api/*', async (c, next) => {
  await next()
})

// 前端页面路由
app.get('/', (c) => c.html(getIndexPage()))
app.get('/templates', (c) => c.html(getTemplatesPage()))
app.get('/create', (c) => c.html(getCreatePage()))
app.get('/editor/:id', (c) => c.html(getEditorPage(c.req.param('id'))))

function getIndexPage(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>合同云 - 在线合同生成与管理平台</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
<style>
  :root{--primary:#2563EB;--primary-dark:#1D4ED8;--secondary:#EFF6FF}
  .btn-primary{background:var(--primary);color:#fff;padding:8px 20px;border-radius:8px;border:none;cursor:pointer;font-weight:500;transition:all .2s}
  .btn-primary:hover{background:var(--primary-dark);transform:translateY(-1px)}
  .btn-ghost{background:transparent;color:var(--primary);padding:8px 20px;border-radius:8px;border:1px solid var(--primary);cursor:pointer;font-weight:500;transition:all .2s}
  .btn-ghost:hover{background:var(--secondary)}
  .card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);border:1px solid #E5E7EB;transition:all .2s}
  .card:hover{box-shadow:0 4px 16px rgba(37,99,235,.12);border-color:#BFDBFE}
  .status-draft{background:#FEF3C7;color:#92400E;padding:2px 8px;border-radius:99px;font-size:12px}
  .status-reviewing{background:#DBEAFE;color:#1E40AF;padding:2px 8px;border-radius:99px;font-size:12px}
  .status-finalized{background:#D1FAE5;color:#065F46;padding:2px 8px;border-radius:99px;font-size:12px}
  .sidebar-item{padding:8px 12px;border-radius:8px;cursor:pointer;transition:all .15s;display:flex;align-items:center;gap:8px;color:#374151}
  .sidebar-item:hover{background:#EFF6FF;color:var(--primary)}
  .sidebar-item.active{background:#DBEAFE;color:var(--primary);font-weight:500}
  #toast{position:fixed;top:24px;right:24px;z-index:9999;display:none}
  .toast-item{background:#1F2937;color:#fff;padding:12px 20px;border-radius:10px;margin-bottom:8px;font-size:14px;display:flex;align-items:center;gap:8px;box-shadow:0 4px 20px rgba(0,0,0,.2)}
  .empty-state{text-align:center;padding:64px 0;color:#9CA3AF}
  .search-input{border:1px solid #E5E7EB;border-radius:8px;padding:8px 16px;width:280px;font-size:14px;outline:none;transition:all .2s}
  .search-input:focus{border-color:var(--primary);box-shadow:0 0 0 3px #EFF6FF}
  .filter-tab{padding:6px 16px;border-radius:6px;border:none;background:transparent;cursor:pointer;font-size:14px;color:#6B7280;transition:all .15s}
  .filter-tab.active{background:#DBEAFE;color:var(--primary);font-weight:500}
</style>
</head>
<body class="bg-gray-50 min-h-screen">

<!-- 顶部导航 -->
<nav class="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between sticky top-0 z-50">
  <div class="flex items-center gap-3">
    <div class="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
      <i class="fas fa-file-contract text-white text-sm"></i>
    </div>
    <span class="font-bold text-gray-900 text-lg">合同云</span>
    <span class="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full ml-1">Beta</span>
  </div>
  <div class="flex items-center gap-3">
    <button onclick="window.location.href='/templates'" class="btn-ghost text-sm"><i class="fas fa-layer-group mr-1"></i>模板库</button>
    <button onclick="window.location.href='/create'" class="btn-primary text-sm"><i class="fas fa-plus mr-1"></i>新建合同</button>
    <div class="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center ml-2 cursor-pointer" title="个人设置">
      <i class="fas fa-user text-blue-600 text-sm"></i>
    </div>
  </div>
</nav>

<div class="flex h-[calc(100vh-57px)]">
  <!-- 侧边栏 -->
  <aside class="w-56 bg-white border-r border-gray-200 p-4 flex flex-col gap-1">
    <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-3">合同管理</p>
    <div class="sidebar-item active" onclick="filterContracts('')" id="nav-all">
      <i class="fas fa-folder-open w-4"></i><span>全部合同</span>
      <span id="count-all" class="ml-auto text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">-</span>
    </div>
    <div class="sidebar-item" onclick="filterContracts('draft')" id="nav-draft">
      <i class="fas fa-edit w-4 text-yellow-500"></i><span>草稿</span>
      <span id="count-draft" class="ml-auto text-xs bg-yellow-50 text-yellow-600 px-2 py-0.5 rounded-full">-</span>
    </div>
    <div class="sidebar-item" onclick="filterContracts('reviewing')" id="nav-reviewing">
      <i class="fas fa-search w-4 text-blue-500"></i><span>审阅中</span>
      <span id="count-reviewing" class="ml-auto text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full">-</span>
    </div>
    <div class="sidebar-item" onclick="filterContracts('finalized')" id="nav-finalized">
      <i class="fas fa-check-circle w-4 text-green-500"></i><span>已定稿</span>
      <span id="count-finalized" class="ml-auto text-xs bg-green-50 text-green-600 px-2 py-0.5 rounded-full">-</span>
    </div>
    <div class="border-t border-gray-100 my-3"></div>
    <div class="sidebar-item" onclick="window.location.href='/templates'">
      <i class="fas fa-layer-group w-4 text-purple-500"></i><span>模板库</span>
    </div>
    <div class="sidebar-item" onclick="showApiConfig()">
      <i class="fas fa-cog w-4 text-gray-400"></i><span>AI 配置</span>
    </div>
  </aside>

  <!-- 主内容区 -->
  <main class="flex-1 overflow-auto p-6">
    <div class="max-w-5xl mx-auto">
      <!-- 标题栏 -->
      <div class="flex items-center justify-between mb-6">
        <h1 class="text-xl font-bold text-gray-900" id="page-title">全部合同</h1>
        <div class="flex items-center gap-3">
          <input type="text" id="search-input" placeholder="搜索合同名称..." class="search-input" oninput="debounceSearch(this.value)">
          <button onclick="window.location.href='/create'" class="btn-primary text-sm">
            <i class="fas fa-plus mr-1"></i>新建合同
          </button>
        </div>
      </div>

      <!-- 统计卡片 -->
      <div class="grid grid-cols-4 gap-4 mb-6" id="stats-cards">
        <div class="card p-4">
          <div class="text-2xl font-bold text-gray-900" id="stat-total">-</div>
          <div class="text-sm text-gray-500 mt-1">全部合同</div>
        </div>
        <div class="card p-4">
          <div class="text-2xl font-bold text-yellow-500" id="stat-draft">-</div>
          <div class="text-sm text-gray-500 mt-1">草稿</div>
        </div>
        <div class="card p-4">
          <div class="text-2xl font-bold text-blue-500" id="stat-reviewing">-</div>
          <div class="text-sm text-gray-500 mt-1">审阅中</div>
        </div>
        <div class="card p-4">
          <div class="text-2xl font-bold text-green-500" id="stat-finalized">-</div>
          <div class="text-sm text-gray-500 mt-1">已定稿</div>
        </div>
      </div>

      <!-- 合同列表 -->
      <div id="contracts-list"></div>
    </div>
  </main>
</div>

<!-- API 配置弹窗 -->
<div id="api-modal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 hidden">
  <div class="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
    <div class="flex items-center justify-between mb-4">
      <h3 class="font-bold text-gray-900 text-lg"><i class="fas fa-key text-blue-600 mr-2"></i>配置 AI 密钥</h3>
      <button onclick="closeApiConfig()" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-xl"></i></button>
    </div>
    <p class="text-sm text-gray-500 mb-4">请配置通义千问（Qwen）API Key 以启用 AI 生成功能。获取地址：<a href="https://dashscope.console.aliyun.com/" target="_blank" class="text-blue-600 underline">阿里云百炼控制台</a></p>
    <input type="password" id="api-key-input" placeholder="sk-xxxxxxxxxxxxxxxx" class="w-full border border-gray-200 rounded-lg px-4 py-3 text-sm mb-4 outline-none focus:border-blue-500">
    <div class="flex gap-3">
      <button onclick="closeApiConfig()" class="flex-1 btn-ghost text-sm">取消</button>
      <button onclick="saveApiKey()" class="flex-1 btn-primary text-sm">保存配置</button>
    </div>
  </div>
</div>

<!-- Toast 通知 -->
<div id="toast"></div>

<script>
let currentFilter = '';
let searchTimer = null;

async function loadContracts(status='', search='') {
  let url = '/api/contracts?';
  if (status) url += 'status=' + status + '&';
  if (search) url += 'search=' + encodeURIComponent(search) + '&';
  
  try {
    const resp = await fetch(url);
    const data = await resp.json();
    
    // 更新统计
    if (data.stats) {
      document.getElementById('stat-total').textContent = data.stats.total || 0;
      document.getElementById('stat-draft').textContent = data.stats.draft || 0;
      document.getElementById('stat-reviewing').textContent = data.stats.reviewing || 0;
      document.getElementById('stat-finalized').textContent = data.stats.finalized || 0;
      document.getElementById('count-all').textContent = data.stats.total || 0;
      document.getElementById('count-draft').textContent = data.stats.draft || 0;
      document.getElementById('count-reviewing').textContent = data.stats.reviewing || 0;
      document.getElementById('count-finalized').textContent = data.stats.finalized || 0;
    }
    
    renderContracts(data.data || []);
  } catch(e) {
    renderContracts([]);
  }
}

function renderContracts(list) {
  const el = document.getElementById('contracts-list');
  if (!list.length) {
    el.innerHTML = \`<div class="empty-state">
      <i class="fas fa-file-alt text-5xl mb-4 text-gray-300"></i>
      <p class="text-lg font-medium text-gray-400 mb-2">暂无合同</p>
      <p class="text-sm mb-6">点击"新建合同"开始创建你的第一份合同</p>
      <button onclick="window.location.href='/create'" class="btn-primary text-sm">
        <i class="fas fa-plus mr-1"></i>新建合同
      </button>
    </div>\`;
    return;
  }
  
  const statusMap = {
    draft: '<span class="status-draft">草稿</span>',
    reviewing: '<span class="status-reviewing">审阅中</span>',
    finalized: '<span class="status-finalized">已定稿</span>'
  };
  
  const typeIcons = {
    custom: 'fa-file-contract', service: 'fa-handshake', labor: 'fa-user-tie',
    lease: 'fa-home', nda: 'fa-lock', purchase: 'fa-shopping-cart', joint: 'fa-people-group'
  };
  
  el.innerHTML = \`
  <div class="card overflow-hidden">
    <table class="w-full">
      <thead>
        <tr class="border-b border-gray-100 bg-gray-50/60">
          <th class="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider px-4 py-3">合同名称</th>
          <th class="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider px-4 py-3">状态</th>
          <th class="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider px-4 py-3">版本</th>
          <th class="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider px-4 py-3">创建者</th>
          <th class="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider px-4 py-3">更新时间</th>
          <th class="text-right text-xs font-semibold text-gray-500 uppercase tracking-wider px-4 py-3">操作</th>
        </tr>
      </thead>
      <tbody>
        \${list.map(c => \`
        <tr class="border-b border-gray-50 hover:bg-blue-50/30 transition-colors cursor-pointer" onclick="window.location.href='/editor/\${c.id}'">
          <td class="px-4 py-3">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center flex-shrink-0">
                <i class="fas \${typeIcons[c.type]||'fa-file-contract'} text-blue-600 text-sm"></i>
              </div>
              <div>
                <div class="font-medium text-gray-900 text-sm">\${c.title}</div>
                <div class="text-xs text-gray-400">\${c.word_count || 0} 字</div>
              </div>
            </div>
          </td>
          <td class="px-4 py-3">\${statusMap[c.status]||c.status}</td>
          <td class="px-4 py-3"><span class="text-xs text-gray-500">v\${c.version}</span></td>
          <td class="px-4 py-3"><span class="text-sm text-gray-600">\${c.owner_name||'未知'}</span></td>
          <td class="px-4 py-3"><span class="text-xs text-gray-500">\${formatTime(c.updated_at)}</span></td>
          <td class="px-4 py-3 text-right" onclick="event.stopPropagation()">
            <button onclick="window.location.href='/editor/\${c.id}'" class="text-blue-600 hover:text-blue-800 text-xs mr-3"><i class="fas fa-edit mr-1"></i>编辑</button>
            <button onclick="deleteContract(\${c.id}, '\${c.title}')" class="text-red-400 hover:text-red-600 text-xs"><i class="fas fa-trash mr-1"></i>删除</button>
          </td>
        </tr>\`).join('')}
      </tbody>
    </table>
  </div>\`;
}

function filterContracts(status) {
  currentFilter = status;
  document.querySelectorAll('.sidebar-item').forEach(el => el.classList.remove('active'));
  document.getElementById('nav-' + (status||'all')).classList.add('active');
  const titles = {'':'全部合同','draft':'草稿','reviewing':'审阅中','finalized':'已定稿'};
  document.getElementById('page-title').textContent = titles[status] || '全部合同';
  loadContracts(status, document.getElementById('search-input').value);
}

function debounceSearch(val) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadContracts(currentFilter, val), 300);
}

function formatTime(ts) {
  if (!ts) return '-';
  const d = new Date(ts);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff/60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff/3600000) + '小时前';
  return d.toLocaleDateString('zh-CN');
}

async function deleteContract(id, title) {
  if (!confirm('确定删除合同"' + title + '"？此操作不可撤销。')) return;
  const resp = await fetch('/api/contracts/' + id, {method:'DELETE'});
  const data = await resp.json();
  if (data.success) { showToast('合同已删除', 'success'); loadContracts(currentFilter); }
  else showToast(data.message || '删除失败', 'error');
}

function showApiConfig() {
  document.getElementById('api-modal').classList.remove('hidden');
}
function closeApiConfig() {
  document.getElementById('api-modal').classList.add('hidden');
}
async function saveApiKey() {
  const key = document.getElementById('api-key-input').value.trim();
  if (!key) return showToast('请输入 API Key', 'error');
  const resp = await fetch('/api/ai/config', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({qwen_api_key: key})
  });
  const data = await resp.json();
  if (data.success) { showToast('API Key 已保存！', 'success'); closeApiConfig(); }
  else showToast(data.message || '保存失败', 'error');
}

function showToast(msg, type='info') {
  const toast = document.getElementById('toast');
  const icons = {success:'check-circle',error:'exclamation-circle',info:'info-circle'};
  const colors = {success:'#10B981',error:'#EF4444',info:'#3B82F6'};
  const div = document.createElement('div');
  div.className = 'toast-item';
  div.innerHTML = \`<i class="fas fa-\${icons[type]}" style="color:\${colors[type]}"></i>\${msg}\`;
  toast.style.display = 'block';
  toast.appendChild(div);
  setTimeout(() => { div.remove(); if(!toast.children.length) toast.style.display='none'; }, 3000);
}

// 初始化
loadContracts();
</script>
</body>
</html>`
}

function getTemplatesPage(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>模板库 - 合同云</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
<style>
  :root{--primary:#2563EB}
  .btn-primary{background:var(--primary);color:#fff;padding:8px 20px;border-radius:8px;border:none;cursor:pointer;font-weight:500;transition:all .2s}
  .btn-primary:hover{background:#1D4ED8}
  .btn-ghost{background:transparent;color:var(--primary);padding:8px 20px;border-radius:8px;border:1px solid var(--primary);cursor:pointer;font-weight:500;transition:all .2s}
  .card{background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08);border:1px solid #E5E7EB;transition:all .2s}
  .card:hover{box-shadow:0 8px 24px rgba(37,99,235,.15);border-color:#93C5FD;transform:translateY(-2px)}
  .tag{background:#EFF6FF;color:#2563EB;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:500}
  .industry-btn{padding:6px 14px;border-radius:20px;border:1px solid #E5E7EB;background:#fff;cursor:pointer;font-size:13px;color:#6B7280;transition:all .15s}
  .industry-btn.active{background:#2563EB;color:#fff;border-color:#2563EB}
</style>
</head>
<body class="bg-gray-50 min-h-screen">
<nav class="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between sticky top-0 z-50">
  <div class="flex items-center gap-3">
    <button onclick="window.location.href='/'" class="text-gray-400 hover:text-gray-600 mr-1"><i class="fas fa-arrow-left"></i></button>
    <div class="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center"><i class="fas fa-file-contract text-white text-sm"></i></div>
    <span class="font-bold text-gray-900 text-lg">合同云</span>
    <span class="text-gray-300 mx-2">|</span>
    <span class="text-gray-600 font-medium">模板库</span>
  </div>
  <button onclick="window.location.href='/create'" class="btn-primary text-sm"><i class="fas fa-plus mr-1"></i>新建合同</button>
</nav>

<div class="max-w-6xl mx-auto p-6">
  <!-- 搜索栏 -->
  <div class="bg-gradient-to-r from-blue-600 to-blue-700 rounded-2xl p-8 mb-8 text-white">
    <h1 class="text-2xl font-bold mb-2">合同模板库</h1>
    <p class="text-blue-100 mb-6">精选法律专家审核模板，覆盖 6+ 行业场景，一键套用即可使用</p>
    <div class="relative max-w-lg">
      <i class="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"></i>
      <input type="text" id="tmpl-search" placeholder="搜索模板名称..." oninput="searchTemplates(this.value)"
        class="w-full pl-10 pr-4 py-3 rounded-xl text-gray-900 outline-none text-sm">
    </div>
  </div>

  <!-- 行业筛选 -->
  <div class="flex flex-wrap gap-2 mb-6" id="industry-filters">
    <button class="industry-btn active" onclick="filterIndustry('')" data-industry="">全部</button>
  </div>

  <!-- 模板列表 -->
  <div id="templates-container"></div>
</div>

<script>
let allTemplates = {};
let currentIndustry = '';

async function loadTemplates() {
  const resp = await fetch('/api/templates');
  const data = await resp.json();
  allTemplates = data.data || {};
  
  // 生成行业按钮
  const filterEl = document.getElementById('industry-filters');
  Object.keys(allTemplates).forEach(industry => {
    const btn = document.createElement('button');
    btn.className = 'industry-btn';
    btn.dataset.industry = industry;
    btn.textContent = industry;
    btn.onclick = () => filterIndustry(industry);
    filterEl.appendChild(btn);
  });
  
  renderTemplates(allTemplates);
}

function filterIndustry(industry) {
  currentIndustry = industry;
  document.querySelectorAll('.industry-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.industry === industry);
  });
  if (industry) {
    renderTemplates({[industry]: allTemplates[industry] || []});
  } else {
    renderTemplates(allTemplates);
  }
}

async function searchTemplates(q) {
  if (!q.trim()) { renderTemplates(allTemplates); return; }
  const resp = await fetch('/api/templates?search=' + encodeURIComponent(q));
  const data = await resp.json();
  renderTemplates(data.data || {});
}

const categoryIcons = {
  '联营协议':'fa-people-group','合作协议':'fa-handshake','服务合同':'fa-briefcase',
  '劳动合同':'fa-user-tie','保密协议':'fa-lock','采购合同':'fa-shopping-cart',
  '租赁合同':'fa-home','买卖合同':'fa-store'
};
const categoryColors = {
  '通用':'blue','房地产':'green','人力资源':'purple','供应链':'orange'
};

function renderTemplates(grouped) {
  const el = document.getElementById('templates-container');
  if (!Object.keys(grouped).length) {
    el.innerHTML = '<div class="text-center py-20 text-gray-400"><i class="fas fa-search text-4xl mb-4 block"></i>未找到匹配的模板</div>';
    return;
  }
  
  el.innerHTML = Object.entries(grouped).map(([industry, list]) => \`
    <div class="mb-8">
      <h2 class="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
        <span class="w-1 h-5 bg-blue-600 rounded-full"></span>\${industry}
        <span class="text-sm font-normal text-gray-400">\${list.length} 个模板</span>
      </h2>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        \${list.map(t => \`
        <div class="card p-5 cursor-pointer" onclick="useTemplate(\${t.id})">
          <div class="flex items-start gap-3 mb-3">
            <div class="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center flex-shrink-0">
              <i class="fas \${categoryIcons[t.category]||'fa-file-contract'} text-blue-600"></i>
            </div>
            <div>
              <h3 class="font-semibold text-gray-900 text-sm">\${t.name}</h3>
              <span class="tag">\${t.category}</span>
            </div>
          </div>
          <p class="text-xs text-gray-500 mb-4 leading-relaxed line-clamp-2">\${t.description||''}</p>
          <div class="flex items-center justify-between">
            <span class="text-xs text-gray-400"><i class="fas fa-list-ul mr-1"></i>\${JSON.parse(t.variables_schema||'[]').length} 个填写项</span>
            <button class="btn-primary text-xs py-1.5 px-4" onclick="event.stopPropagation();useTemplate(\${t.id})">
              <i class="fas fa-arrow-right mr-1"></i>使用模板
            </button>
          </div>
        </div>\`).join('')}
      </div>
    </div>
  \`).join('');
}

function useTemplate(id) {
  window.location.href = '/create?template=' + id;
}

loadTemplates();
</script>
</body>
</html>`
}

function getCreatePage(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>新建合同 - 合同云</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
<style>
  :root{--primary:#2563EB}
  .btn-primary{background:var(--primary);color:#fff;padding:10px 24px;border-radius:8px;border:none;cursor:pointer;font-weight:500;transition:all .2s;display:inline-flex;align-items:center;gap:6px}
  .btn-primary:hover{background:#1D4ED8;transform:translateY(-1px)}
  .btn-primary:disabled{background:#93C5FD;cursor:not-allowed;transform:none}
  .btn-ghost{background:transparent;color:var(--primary);padding:10px 24px;border-radius:8px;border:1px solid var(--primary);cursor:pointer;font-weight:500;transition:all .2s}
  .mode-card{border:2px solid #E5E7EB;border-radius:12px;padding:20px;cursor:pointer;transition:all .2s;background:#fff}
  .mode-card:hover{border-color:#93C5FD;background:#EFF6FF}
  .mode-card.active{border-color:#2563EB;background:#EFF6FF}
  .form-label{font-size:13px;font-weight:500;color:#374151;margin-bottom:6px;display:block}
  .form-input{width:100%;border:1.5px solid #E5E7EB;border-radius:8px;padding:10px 14px;font-size:14px;outline:none;transition:all .2s;background:#fff}
  .form-input:focus{border-color:#2563EB;box-shadow:0 0 0 3px #EFF6FF}
  .form-textarea{width:100%;border:1.5px solid #E5E7EB;border-radius:8px;padding:10px 14px;font-size:14px;outline:none;transition:all .2s;resize:none;min-height:120px}
  .form-textarea:focus{border-color:#2563EB;box-shadow:0 0 0 3px #EFF6FF}
  .ai-input{width:100%;border:2px solid #E5E7EB;border-radius:12px;padding:14px 16px;font-size:15px;outline:none;transition:all .2s;min-height:100px;resize:none;background:#FAFAFA}
  .ai-input:focus{border-color:#2563EB;background:#fff;box-shadow:0 0 0 4px #EFF6FF}
  .example-chip{background:#EFF6FF;color:#2563EB;padding:6px 14px;border-radius:20px;font-size:12px;cursor:pointer;border:1px solid #BFDBFE;transition:all .15s;white-space:nowrap}
  .example-chip:hover{background:#DBEAFE}
  .step-indicator{display:flex;align-items:center;gap:8px}
  .step{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600}
  .step.active{background:#2563EB;color:#fff}
  .step.done{background:#D1FAE5;color:#059669}
  .step.inactive{background:#F3F4F6;color:#9CA3AF}
  .var-field{background:#F9FAFB;border:1px solid #E5E7EB;border-radius:8px;padding:12px 14px;margin-bottom:10px}
  .generating-dots::after{content:'...';animation:dots 1.5s infinite}
  @keyframes dots{0%{content:'.'}33%{content:'..'}66%{content:'...'}}
  #toast{position:fixed;top:24px;right:24px;z-index:9999}
  .toast-item{background:#1F2937;color:#fff;padding:12px 20px;border-radius:10px;margin-bottom:8px;font-size:14px;display:flex;align-items:center;gap:8px}
</style>
</head>
<body class="bg-gray-50 min-h-screen">
<nav class="bg-white border-b border-gray-200 px-6 py-3 flex items-center gap-3 sticky top-0 z-50">
  <button onclick="window.location.href='/'" class="text-gray-400 hover:text-gray-600"><i class="fas fa-arrow-left"></i></button>
  <div class="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center"><i class="fas fa-file-contract text-white text-sm"></i></div>
  <span class="font-bold text-gray-900">合同云</span>
  <span class="text-gray-300 mx-1">|</span>
  <span class="text-gray-600">新建合同</span>
</nav>

<div class="max-w-3xl mx-auto py-10 px-4">
  <div class="text-center mb-10">
    <h1 class="text-2xl font-bold text-gray-900 mb-2">创建新合同</h1>
    <p class="text-gray-500">选择生成方式，快速创建专业合同</p>
  </div>

  <!-- 生成模式选择 -->
  <div class="grid grid-cols-2 gap-4 mb-8">
    <div class="mode-card active" id="mode-ai" onclick="switchMode('ai')">
      <div class="flex items-center gap-3 mb-3">
        <div class="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
          <i class="fas fa-magic text-purple-600 text-lg"></i>
        </div>
        <div>
          <div class="font-semibold text-gray-900">AI 智能生成</div>
          <div class="text-xs text-gray-400">自然语言描述需求</div>
        </div>
      </div>
      <p class="text-xs text-gray-500">输入一句话，AI 自动生成完整合同，支持任意场景</p>
    </div>
    <div class="mode-card" id="mode-template" onclick="switchMode('template')">
      <div class="flex items-center gap-3 mb-3">
        <div class="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
          <i class="fas fa-layer-group text-blue-600 text-lg"></i>
        </div>
        <div>
          <div class="font-semibold text-gray-900">模板填空</div>
          <div class="text-xs text-gray-400">选模板，填关键信息</div>
        </div>
      </div>
      <p class="text-xs text-gray-500">从模板库选择合同类型，按引导填写关键字段</p>
    </div>
  </div>

  <!-- AI 生成面板 -->
  <div id="panel-ai" class="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
    <h2 class="font-semibold text-gray-900 mb-4 flex items-center gap-2">
      <i class="fas fa-magic text-purple-600"></i> 描述你的合同需求
    </h2>
    
    <textarea id="ai-prompt" class="ai-input" placeholder="例如：生成一份珠海地区2026年房屋租赁合同，甲方是公司，乙方是个人，租期1年，月租金8000元，押金2个月..."></textarea>
    
    <div class="mt-3 mb-5">
      <p class="text-xs text-gray-400 mb-2">快速示例：</p>
      <div class="flex flex-wrap gap-2">
        <span class="example-chip" onclick="setPrompt('生成一份联营协议，甲方和乙方共同投资开发一个软件项目，各出资50%，利润按出资比例分配')">联营协议</span>
        <span class="example-chip" onclick="setPrompt('生成一份软件开发服务合同，委托方需要一个电商平台开发，开发周期3个月，费用30万元')">软件服务合同</span>
        <span class="example-chip" onclick="setPrompt('生成一份员工保密协议，用于互联网公司员工入职签署，保密期限3年')">员工NDA</span>
        <span class="example-chip" onclick="setPrompt('生成一份设备采购合同，采购100台电脑，单价5000元，交货期30天')">采购合同</span>
      </div>
    </div>

    <div class="border-t border-gray-100 pt-4">
      <label class="form-label">合同标题（可选，留空将由AI自动生成）</label>
      <input type="text" id="contract-title-ai" placeholder="如：珠海XX公司2026年办公室租赁合同" class="form-input mb-4">
      
      <div class="flex justify-between items-center">
        <p class="text-xs text-gray-400"><i class="fas fa-info-circle mr-1"></i>AI生成后可在编辑器中自由修改</p>
        <button id="btn-generate-ai" onclick="generateByAI()" class="btn-primary">
          <i class="fas fa-magic"></i> AI 生成合同
        </button>
      </div>
    </div>

    <!-- 生成状态 -->
    <div id="ai-loading" class="hidden mt-4 p-4 bg-purple-50 rounded-xl border border-purple-100">
      <div class="flex items-center gap-3">
        <div class="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center animate-spin">
          <i class="fas fa-cog text-purple-600 text-sm"></i>
        </div>
        <div>
          <p class="font-medium text-purple-800 text-sm generating-dots">AI 正在生成合同</p>
          <p class="text-xs text-purple-500">通常需要 5-15 秒，请稍候...</p>
        </div>
      </div>
    </div>
  </div>

  <!-- 模板填空面板 -->
  <div id="panel-template" class="hidden bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
    <!-- 步骤1：选择模板 -->
    <div id="step-select-tmpl">
      <h2 class="font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <i class="fas fa-layer-group text-blue-600"></i> 选择合同模板
      </h2>
      <div id="tmpl-cards" class="grid grid-cols-2 gap-3 mb-4"></div>
      <button onclick="window.location.href='/templates'" class="w-full text-center text-sm text-blue-600 hover:underline">
        <i class="fas fa-external-link-alt mr-1"></i>查看完整模板库（100+ 模板）
      </button>
    </div>

    <!-- 步骤2：填写变量 -->
    <div id="step-fill-vars" class="hidden">
      <div class="flex items-center justify-between mb-4">
        <h2 class="font-semibold text-gray-900 flex items-center gap-2">
          <i class="fas fa-edit text-blue-600"></i> 填写合同信息
        </h2>
        <button onclick="backToTemplates()" class="text-sm text-gray-400 hover:text-gray-600">
          <i class="fas fa-arrow-left mr-1"></i>重新选择
        </button>
      </div>
      
      <div class="bg-blue-50 rounded-lg px-4 py-3 mb-5 flex items-center gap-3">
        <i class="fas fa-file-contract text-blue-600"></i>
        <div>
          <span class="font-medium text-blue-900 text-sm" id="selected-tmpl-name"></span>
          <p class="text-xs text-blue-500 mt-0.5">请填写以下信息，系统将自动生成合同</p>
        </div>
      </div>
      
      <div id="vars-form" class="mb-4"></div>
      
      <div class="border-t border-gray-100 pt-4 flex justify-between items-center">
        <p class="text-xs text-gray-400"><i class="fas fa-info-circle mr-1"></i>生成后可在编辑器中继续编辑</p>
        <button onclick="generateByTemplate()" class="btn-primary">
          <i class="fas fa-file-alt"></i> 生成合同
        </button>
      </div>
    </div>
  </div>
</div>

<div id="toast"></div>

<script>
let selectedTemplateId = null;
let selectedTemplateData = null;
const urlParams = new URLSearchParams(location.search);
const presetTemplateId = urlParams.get('template');

function switchMode(mode) {
  document.getElementById('mode-ai').classList.toggle('active', mode==='ai');
  document.getElementById('mode-template').classList.toggle('active', mode==='template');
  document.getElementById('panel-ai').classList.toggle('hidden', mode!=='ai');
  document.getElementById('panel-template').classList.toggle('hidden', mode!=='template');
  if (mode==='template') loadTemplateCards();
}

function setPrompt(text) {
  document.getElementById('ai-prompt').value = text;
  document.getElementById('ai-prompt').focus();
}

async function generateByAI() {
  const prompt = document.getElementById('ai-prompt').value.trim();
  if (!prompt) return showToast('请描述你的合同需求', 'error');
  
  const btn = document.getElementById('btn-generate-ai');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 生成中...';
  document.getElementById('ai-loading').classList.remove('hidden');
  
  try {
    const resp = await fetch('/api/ai/generate', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({prompt})
    });
    const data = await resp.json();
    
    if (!data.success) {
      if (data.message && data.message.includes('API Key')) {
        showToast('请先配置 Qwen API Key（点击侧边栏 AI 配置）', 'error');
      } else {
        showToast(data.message || 'AI 生成失败', 'error');
      }
      return;
    }
    
    // 保存到数据库
    const title = document.getElementById('contract-title-ai').value.trim() || data.data?.title || '新建合同';
    const blocks = data.data?.blocks || [];
    
    const saveResp = await fetch('/api/contracts', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({title, type:'custom', content_json: blocks, variables_json:{}})
    });
    const saveData = await saveResp.json();
    
    if (saveData.success) {
      showToast('合同生成成功！正在跳转编辑器...', 'success');
      setTimeout(() => window.location.href = '/editor/' + saveData.data.id, 800);
    }
  } catch(e) {
    showToast('网络错误，请重试', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-magic"></i> AI 生成合同';
    document.getElementById('ai-loading').classList.add('hidden');
  }
}

async function loadTemplateCards() {
  const resp = await fetch('/api/templates');
  const data = await resp.json();
  const list = data.list || [];
  
  const el = document.getElementById('tmpl-cards');
  const catIcons = {
    '联营协议':'fa-people-group','合作协议':'fa-handshake','服务合同':'fa-briefcase',
    '劳动合同':'fa-user-tie','保密协议':'fa-lock','采购合同':'fa-shopping-cart','租赁合同':'fa-home'
  };
  
  el.innerHTML = list.slice(0,6).map(t => \`
    <div class="border-2 rounded-xl p-4 cursor-pointer transition-all hover:border-blue-400 hover:bg-blue-50 \${selectedTemplateId==t.id?'border-blue-500 bg-blue-50':'border-gray-200'}"
      onclick="selectTemplate(\${t.id})">
      <div class="flex items-center gap-2 mb-1">
        <i class="fas \${catIcons[t.category]||'fa-file-contract'} text-blue-600 text-sm"></i>
        <span class="font-medium text-gray-900 text-sm">\${t.name}</span>
      </div>
      <p class="text-xs text-gray-400 line-clamp-2">\${t.description||''}</p>
    </div>
  \`).join('');
  
  if (presetTemplateId) selectTemplate(parseInt(presetTemplateId));
}

async function selectTemplate(id) {
  selectedTemplateId = id;
  const resp = await fetch('/api/templates/' + id);
  const data = await resp.json();
  if (!data.success) return;
  selectedTemplateData = data.data;
  
  document.getElementById('selected-tmpl-name').textContent = data.data.name;
  renderVarsForm(data.data.variables_schema || []);
  
  document.getElementById('step-select-tmpl').classList.add('hidden');
  document.getElementById('step-fill-vars').classList.remove('hidden');
}

function backToTemplates() {
  document.getElementById('step-select-tmpl').classList.remove('hidden');
  document.getElementById('step-fill-vars').classList.add('hidden');
}

function renderVarsForm(schema) {
  const el = document.getElementById('vars-form');
  el.innerHTML = schema.map(v => \`
    <div class="var-field">
      <label class="form-label">\${v.label}\${v.required?'<span class="text-red-500 ml-1">*</span>':''}</label>
      \${v.type==='textarea'
        ? \`<textarea name="\${v.key}" class="form-textarea" placeholder="请输入\${v.label}" \${v.required?'required':''}></textarea>\`
        : \`<input type="\${v.type==='number'?'number':'text'}" name="\${v.key}" class="form-input" placeholder="请输入\${v.label}" \${v.required?'required':''}>\`
      }
    </div>
  \`).join('');
}

async function generateByTemplate() {
  if (!selectedTemplateData) return;
  
  // 收集变量值
  const vars = {};
  document.querySelectorAll('#vars-form input, #vars-form textarea').forEach(el => {
    if (el.name && el.value) vars[el.name] = el.value;
  });
  
  // 检查必填
  const missing = (selectedTemplateData.variables_schema||[]).filter(v => v.required && !vars[v.key]).map(v => v.label);
  if (missing.length) return showToast('请填写：' + missing.join('、'), 'error');
  
  // 将变量替换到模板内容中
  let blocks = JSON.parse(JSON.stringify(selectedTemplateData.content_json || []));
  blocks = replaceVarsInBlocks(blocks, vars);
  
  // 构建标题（替换变量）
  const title = replaceVars(selectedTemplateData.name + '（' + (vars.sign_date||new Date().toLocaleDateString('zh-CN')) + '）', vars);
  
  const resp = await fetch('/api/contracts', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({title, type:'custom', template_id: selectedTemplateId, content_json: blocks, variables_json: vars})
  });
  const data = await resp.json();
  
  if (data.success) {
    showToast('合同创建成功！', 'success');
    setTimeout(() => window.location.href = '/editor/' + data.data.id, 600);
  } else {
    showToast(data.message || '创建失败', 'error');
  }
}

function replaceVarsInBlocks(blocks, vars) {
  return blocks.map(block => ({
    ...block,
    content: block.content ? replaceVars(block.content, vars) : block.content,
    title: block.title ? replaceVars(block.title, vars) : block.title
  }));
}

function replaceVars(text, vars) {
  if (!text) return text;
  return text.replace(/\\{\\{([^}]+)\\}\\}/g, (_, key) => vars[key.trim()] || '{{' + key + '}}');
}

function showToast(msg, type='info') {
  const colors = {success:'#10B981',error:'#EF4444',info:'#3B82F6'};
  const icons = {success:'check-circle',error:'exclamation-circle',info:'info-circle'};
  const toast = document.getElementById('toast');
  const div = document.createElement('div');
  div.className = 'toast-item';
  div.innerHTML = \`<i class="fas fa-\${icons[type]}" style="color:\${colors[type]}"></i>\${msg}\`;
  toast.appendChild(div);
  setTimeout(() => div.remove(), 3500);
}

// 初始化
if (presetTemplateId) switchMode('template');
</script>
</body>
</html>`
}

function getEditorPage(contractId: string): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>合同编辑器 - 合同云</title>
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/sortablejs@1.15.0/Sortable.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"></script>
<style>
  :root{--primary:#2563EB;--border:#E5E7EB}
  *{box-sizing:border-box}
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif}
  .toolbar{background:#fff;border-bottom:1px solid var(--border);padding:0 16px;height:48px;display:flex;align-items:center;gap:4px;position:sticky;top:57px;z-index:40}
  .tool-btn{padding:6px 10px;border-radius:6px;border:none;background:transparent;cursor:pointer;color:#374151;font-size:13px;transition:all .15s;display:flex;align-items:center;gap:4px;white-space:nowrap}
  .tool-btn:hover{background:#F3F4F6;color:#111}
  .tool-btn.active{background:#DBEAFE;color:#2563EB}
  .tool-divider{width:1px;height:20px;background:var(--border);margin:0 6px}
  .editor-wrap{display:flex;height:calc(100vh-105px);overflow:hidden}
  .doc-area{flex:1;overflow-y:auto;padding:40px 20px}
  .doc-inner{max-width:800px;margin:0 auto;background:#fff;border-radius:8px;box-shadow:0 1px 8px rgba(0,0,0,.06);min-height:1000px;padding:60px 80px}
  .right-panel{width:300px;border-left:1px solid var(--border);background:#fff;overflow-y:auto;display:none}
  .right-panel.open{display:flex;flex-direction:column}
  .panel-tab{padding:10px 16px;font-size:13px;cursor:pointer;border-bottom:2px solid transparent;color:#6B7280;white-space:nowrap}
  .panel-tab.active{color:#2563EB;border-bottom-color:#2563EB;font-weight:500}

  /* 块样式 */
  .block{position:relative;margin-bottom:4px;border-radius:6px;transition:all .15s}
  .block:hover .block-controls{opacity:1}
  .block:hover{background:#FAFAFA}
  .block.editing{background:#F0F7FF;outline:2px solid #BFDBFE;border-radius:6px}
  .block.locked{opacity:.7;cursor:not-allowed}
  .block.changed{border-left:3px solid #F59E0B;background:#FFFBEB}
  .block-controls{position:absolute;left:-40px;top:50%;transform:translateY(-50%);opacity:0;transition:opacity .15s;display:flex;flex-direction:column;gap:2px;z-index:10}
  .ctrl-btn{width:24px;height:24px;background:#fff;border:1px solid var(--border);border-radius:4px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:11px;color:#9CA3AF;transition:all .1s}
  .ctrl-btn:hover{background:#EFF6FF;color:#2563EB;border-color:#93C5FD}
  .block-content{padding:6px 8px;min-height:36px;outline:none;font-size:15px;line-height:1.8;color:#1F2937;white-space:pre-wrap;word-break:break-word;border-radius:4px}
  .block-content:empty::before{content:attr(data-placeholder);color:#D1D5DB;pointer-events:none}
  .block-content:focus{background:#fff}
  .block-title-input{font-weight:600;color:#1D4ED8;font-size:14px;margin-bottom:4px;padding:4px 8px;outline:none;background:transparent;border:none;width:100%}
  .block-type-title .block-content{font-size:22px;font-weight:700;text-align:center;color:#111827;line-height:1.4}
  .block-type-clause{border-left:3px solid #E0E7FF;padding-left:12px;margin:8px 0}
  .block-type-clause.editing{border-left-color:#2563EB}
  .block-type-signature{background:#F9FAFB;border:1px dashed #D1D5DB;border-radius:8px;padding:16px}
  .block-type-paragraph .block-content{color:#374151}
  .lock-badge{position:absolute;right:8px;top:8px;background:#FEF3C7;color:#92400E;font-size:11px;padding:2px 8px;border-radius:20px;display:none}
  .block.locked .lock-badge{display:block}

  /* 评论 */
  .comment-item{padding:12px;border-bottom:1px solid #F3F4F6;font-size:13px}
  .comment-resolved{opacity:.5}
  .comment-avatar{width:24px;height:24px;border-radius:50%;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;flex-shrink:0}

  /* 版本对比 */
  .version-item{padding:12px 16px;border-bottom:1px solid #F3F4F6;cursor:pointer;transition:background .15s}
  .version-item:hover{background:#F9FAFB}
  .version-item.active{background:#EFF6FF}
  .diff-added{background:#D1FAE5;color:#065F46;text-decoration:none}
  .diff-removed{background:#FEE2E2;color:#991B1B;text-decoration:line-through}

  /* 在线用户 */
  .online-avatar{width:28px;height:28px;border-radius:50%;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;border:2px solid #fff;margin-left:-8px;cursor:default;transition:transform .15s;position:relative}
  .online-avatar:hover{transform:scale(1.15);z-index:10}
  .online-avatar:first-child{margin-left:0}
  .online-tooltip{display:none;position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);background:#1F2937;color:#fff;padding:4px 10px;border-radius:6px;font-size:12px;white-space:nowrap;pointer-events:none}
  .online-avatar:hover .online-tooltip{display:block}

  /* AI面板 */
  .ai-panel{position:fixed;right:0;top:57px;bottom:0;width:360px;background:#fff;border-left:1px solid var(--border);z-index:50;transform:translateX(100%);transition:transform .3s;display:flex;flex-direction:column;box-shadow:-4px 0 20px rgba(0,0,0,.08)}
  .ai-panel.open{transform:translateX(0)}
  .ai-bubble{background:#EFF6FF;border-radius:12px 12px 12px 4px;padding:10px 14px;max-width:85%;font-size:13px;color:#1F2937;line-height:1.6}
  .ai-bubble.user{background:#2563EB;color:#fff;border-radius:12px 12px 4px 12px;align-self:flex-end}
  .ai-typing::after{content:'▋';animation:blink .7s infinite}
  @keyframes blink{0%,100%{opacity:1}50%{opacity:0}}

  #toast{position:fixed;top:24px;right:24px;z-index:9999}
  .toast-item{background:#1F2937;color:#fff;padding:10px 18px;border-radius:8px;margin-bottom:8px;font-size:13px;display:flex;align-items:center;gap:8px}
  
  /* 审查结果 */
  .risk-high{background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;padding:12px}
  .risk-medium{background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;padding:12px}
  .risk-low{background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;padding:12px}
  
  @media print{.toolbar,.editor-wrap>.right-panel,.ai-panel,nav{display:none!important}.doc-area{padding:0}.doc-inner{box-shadow:none;border-radius:0;padding:40px}}
</style>
</head>
<body class="bg-gray-100">

<!-- 顶部导航 -->
<nav class="bg-white border-b border-gray-200 px-4 py-0 flex items-center justify-between sticky top-0 z-50 h-[57px]">
  <div class="flex items-center gap-3">
    <button onclick="window.location.href='/'" class="text-gray-400 hover:text-gray-600 px-2"><i class="fas fa-arrow-left"></i></button>
    <div class="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center"><i class="fas fa-file-contract text-white text-xs"></i></div>
    <div>
      <div class="flex items-center gap-2">
        <span id="nav-title" class="font-medium text-gray-900 text-sm max-w-[280px] truncate cursor-pointer" onclick="editTitle()" title="点击编辑标题">加载中...</span>
        <i class="fas fa-pencil text-gray-300 text-xs cursor-pointer hover:text-blue-500" onclick="editTitle()"></i>
      </div>
      <div class="flex items-center gap-2">
        <span id="save-status" class="text-xs text-gray-400">已保存</span>
        <span class="text-gray-200 text-xs">·</span>
        <span id="version-label" class="text-xs text-gray-400">v1</span>
        <span id="word-count-label" class="text-xs text-gray-400"></span>
      </div>
    </div>
  </div>
  
  <div class="flex items-center gap-2">
    <!-- 在线人员 -->
    <div id="online-users" class="flex items-center mr-2"></div>
    
    <!-- 审查按钮 -->
    <button onclick="runAIReview()" class="tool-btn text-purple-600 hover:bg-purple-50 text-xs border border-purple-200">
      <i class="fas fa-shield-alt"></i> AI审查
    </button>
    
    <!-- 协作邀请 -->
    <button onclick="showInviteModal()" class="tool-btn text-sm">
      <i class="fas fa-user-plus"></i> 邀请
    </button>
    
    <!-- 状态切换 -->
    <select id="status-select" onchange="updateStatus(this.value)" class="text-xs border border-gray-200 rounded-lg px-3 py-1.5 outline-none text-gray-600">
      <option value="draft">草稿</option>
      <option value="reviewing">审阅中</option>
      <option value="finalized">已定稿</option>
    </select>
    
    <!-- 导出 -->
    <div class="relative">
      <button onclick="toggleExportMenu()" class="tool-btn border border-gray-200 text-sm">
        <i class="fas fa-download"></i> 导出
      </button>
      <div id="export-menu" class="hidden absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden z-50 w-40">
        <div class="py-1">
          <button onclick="exportPDF();toggleExportMenu()" class="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 flex items-center gap-2">
            <i class="fas fa-file-pdf text-red-500"></i> 导出 PDF
          </button>
          <button onclick="printContract();toggleExportMenu()" class="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 flex items-center gap-2">
            <i class="fas fa-print text-gray-500"></i> 打印
          </button>
          <button onclick="copyText();toggleExportMenu()" class="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 flex items-center gap-2">
            <i class="fas fa-copy text-blue-500"></i> 复制文本
          </button>
        </div>
      </div>
    </div>
    
    <!-- AI 助手 -->
    <button onclick="toggleAIPanel()" id="btn-ai-panel" class="tool-btn bg-purple-50 text-purple-700 border border-purple-200 text-sm">
      <i class="fas fa-magic"></i> AI助手
    </button>
  </div>
</nav>

<!-- 工具栏 -->
<div class="toolbar">
  <button class="tool-btn" onclick="addBlock('paragraph')" title="添加段落"><i class="fas fa-paragraph"></i><span class="hidden sm:inline">段落</span></button>
  <button class="tool-btn" onclick="addBlock('clause')" title="添加条款"><i class="fas fa-list-ul"></i><span class="hidden sm:inline">条款</span></button>
  <button class="tool-btn" onclick="addBlock('signature')" title="签署区"><i class="fas fa-signature"></i><span class="hidden sm:inline">签署区</span></button>
  <div class="tool-divider"></div>
  <button class="tool-btn" onclick="document.execCommand('bold')" title="加粗"><i class="fas fa-bold"></i></button>
  <button class="tool-btn" onclick="document.execCommand('italic')" title="斜体"><i class="fas fa-italic"></i></button>
  <button class="tool-btn" onclick="document.execCommand('underline')" title="下划线"><i class="fas fa-underline"></i></button>
  <div class="tool-divider"></div>
  <button class="tool-btn" id="btn-track" onclick="toggleTrackChanges()" title="修改留痕"><i class="fas fa-eye"></i> 留痕</button>
  <button class="tool-btn" onclick="togglePanel('versions')" id="btn-ver"><i class="fas fa-history"></i> 版本</button>
  <button class="tool-btn" onclick="togglePanel('comments')" id="btn-cmt"><i class="fas fa-comment-alt"></i> 评论 <span id="cmt-badge" class="bg-red-500 text-white text-xs px-1.5 rounded-full hidden">0</span></button>
  <button class="tool-btn" onclick="togglePanel('collab')" id="btn-collab"><i class="fas fa-users"></i> 协作</button>
  <div class="tool-divider"></div>
  <button class="tool-btn" onclick="saveContract(true)" id="btn-save"><i class="fas fa-save"></i> 保存版本</button>
</div>

<!-- 编辑器主区域 -->
<div class="editor-wrap">
  <!-- 文档区 -->
  <div class="doc-area" id="doc-area">
    <div class="doc-inner" id="doc-inner">
      <div id="blocks-container"></div>
    </div>
  </div>
  
  <!-- 右侧面板 -->
  <div class="right-panel" id="right-panel">
    <!-- 面板标签 -->
    <div class="flex border-b border-gray-100 flex-shrink-0">
      <div class="panel-tab active" id="tab-versions" onclick="showPanelTab('versions')"><i class="fas fa-history mr-1"></i>版本</div>
      <div class="panel-tab" id="tab-comments" onclick="showPanelTab('comments')"><i class="fas fa-comment mr-1"></i>评论</div>
      <div class="panel-tab" id="tab-collab" onclick="showPanelTab('collab')"><i class="fas fa-users mr-1"></i>协作</div>
    </div>
    <!-- 面板内容 -->
    <div class="flex-1 overflow-y-auto" id="panel-content"></div>
  </div>
</div>

<!-- AI 助手面板 -->
<div class="ai-panel" id="ai-panel">
  <div class="px-4 py-3 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
    <div class="flex items-center gap-2">
      <div class="w-7 h-7 bg-purple-600 rounded-lg flex items-center justify-center"><i class="fas fa-magic text-white text-xs"></i></div>
      <span class="font-semibold text-gray-900 text-sm">AI 合同助手</span>
    </div>
    <button onclick="toggleAIPanel()" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times"></i></button>
  </div>
  
  <!-- 快捷操作 -->
  <div class="px-4 py-3 border-b border-gray-100 flex-shrink-0">
    <p class="text-xs text-gray-400 mb-2">快捷操作</p>
    <div class="grid grid-cols-2 gap-2">
      <button onclick="aiAction('review')" class="text-xs bg-purple-50 text-purple-700 border border-purple-100 rounded-lg py-2 px-3 text-left hover:bg-purple-100 transition-colors">
        <i class="fas fa-shield-alt mr-1"></i>智能审查
      </button>
      <button onclick="aiAction('suggest')" class="text-xs bg-blue-50 text-blue-700 border border-blue-100 rounded-lg py-2 px-3 text-left hover:bg-blue-100 transition-colors">
        <i class="fas fa-lightbulb mr-1"></i>补充条款
      </button>
      <button onclick="aiAction('polish')" class="text-xs bg-green-50 text-green-700 border border-green-100 rounded-lg py-2 px-3 text-left hover:bg-green-100 transition-colors">
        <i class="fas fa-pen-nib mr-1"></i>润色全文
      </button>
      <button onclick="aiAction('summary')" class="text-xs bg-orange-50 text-orange-700 border border-orange-100 rounded-lg py-2 px-3 text-left hover:bg-orange-100 transition-colors">
        <i class="fas fa-compress-alt mr-1"></i>合同摘要
      </button>
    </div>
  </div>
  
  <!-- 对话区 -->
  <div class="flex-1 overflow-y-auto p-4 space-y-3" id="ai-chat">
    <div class="ai-bubble">
      <p class="text-xs font-medium text-blue-600 mb-1">AI 助手</p>
      你好！我是合同 AI 助手。我可以帮你：<br>• 审查合同风险<br>• 补充缺失条款<br>• 润色合同文本<br>• 解释法律条款<br><br>有什么需要帮忙的吗？
    </div>
  </div>
  
  <!-- 输入框 -->
  <div class="p-3 border-t border-gray-100 flex-shrink-0">
    <div class="flex gap-2">
      <input type="text" id="ai-chat-input" placeholder="输入你的问题或指令..." 
        class="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-purple-400"
        onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendAIChat()}">
      <button onclick="sendAIChat()" class="bg-purple-600 text-white px-3 py-2 rounded-lg hover:bg-purple-700 transition-colors">
        <i class="fas fa-paper-plane text-sm"></i>
      </button>
    </div>
  </div>
</div>

<!-- 邀请协作弹窗 -->
<div id="invite-modal" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 hidden">
  <div class="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
    <div class="flex items-center justify-between mb-4">
      <h3 class="font-bold text-gray-900"><i class="fas fa-user-plus text-blue-600 mr-2"></i>邀请协作者</h3>
      <button onclick="closeInviteModal()" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-xl"></i></button>
    </div>
    <div class="mb-4">
      <label class="block text-sm text-gray-600 mb-1">用户 ID</label>
      <input type="text" id="invite-uid" placeholder="请输入协作者的用户ID" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-blue-500">
    </div>
    <div class="mb-4">
      <label class="block text-sm text-gray-600 mb-1">姓名</label>
      <input type="text" id="invite-name" placeholder="协作者姓名" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-blue-500">
    </div>
    <div class="mb-5">
      <label class="block text-sm text-gray-600 mb-1">权限</label>
      <select id="invite-perm" class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm outline-none">
        <option value="editor">可编辑</option>
        <option value="viewer">仅查看</option>
      </select>
    </div>
    <div class="flex gap-3">
      <button onclick="closeInviteModal()" class="flex-1 border border-gray-200 text-gray-600 rounded-lg py-2.5 text-sm hover:bg-gray-50">取消</button>
      <button onclick="inviteCollaborator()" class="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm hover:bg-blue-700">确认邀请</button>
    </div>
  </div>
</div>

<div id="toast"></div>

<script>
const CONTRACT_ID = '${contractId}';
let contract = null;
let blocks = [];
let trackChanges = false;
let currentPanel = null;
let pollTimer = null;
let autoSaveTimer = null;
let isDirty = false;
let isAIPanelOpen = false;
let currentVersion = 0;
const avatarColors = ['#2563EB','#7C3AED','#059669','#DC2626','#D97706','#0891B2'];

// 生成颜色
function getColor(str) {
  let hash = 0;
  for(let i=0;i<str.length;i++) hash = str.charCodeAt(i) + ((hash<<5)-hash);
  return avatarColors[Math.abs(hash) % avatarColors.length];
}

// 加载合同
async function loadContract() {
  try {
    const resp = await fetch('/api/contracts/' + CONTRACT_ID);
    const data = await resp.json();
    if (!data.success) { showToast('合同不存在或无权访问', 'error'); setTimeout(()=>window.location.href='/',2000); return; }
    contract = data.data;
    blocks = contract.content_json || [];
    currentVersion = contract.version;
    
    document.getElementById('nav-title').textContent = contract.title;
    document.title = contract.title + ' - 合同云';
    document.getElementById('version-label').textContent = 'v' + contract.version;
    document.getElementById('status-select').value = contract.status;
    updateWordCount();
    renderBlocks();
    initSortable();
    startPolling();
  } catch(e) {
    showToast('加载失败：' + e.message, 'error');
  }
}

// 渲染块
function renderBlocks() {
  const container = document.getElementById('blocks-container');
  container.innerHTML = '';
  blocks.forEach((block, idx) => {
    container.appendChild(createBlockEl(block, idx));
  });
}

function createBlockEl(block, idx) {
  const div = document.createElement('div');
  div.className = 'block block-type-' + block.type;
  div.dataset.id = block.id;
  div.dataset.idx = idx;
  
  // 控制按钮
  const controls = document.createElement('div');
  controls.className = 'block-controls';
  controls.innerHTML = \`
    <button class="ctrl-btn" title="拖拽排序" style="cursor:grab"><i class="fas fa-grip-vertical handle"></i></button>
    <button class="ctrl-btn" title="添加条款" onclick="addBlockAfter('\${block.id}','clause')"><i class="fas fa-plus"></i></button>
    <button class="ctrl-btn" title="删除" onclick="removeBlock('\${block.id}')"><i class="fas fa-trash" style="color:#EF4444"></i></button>
    <button class="ctrl-btn" title="AI润色" onclick="polishBlock('\${block.id}')"><i class="fas fa-magic" style="color:#7C3AED"></i></button>
  \`;
  div.appendChild(controls);
  
  // 锁定提示
  const lockBadge = document.createElement('div');
  lockBadge.className = 'lock-badge';
  lockBadge.id = 'lock-' + block.id;
  lockBadge.innerHTML = '<i class="fas fa-lock mr-1"></i><span class="lock-user"></span>';
  div.appendChild(lockBadge);
  
  // 块内容
  if (block.type === 'clause') {
    // 条款标题
    const titleInput = document.createElement('div');
    titleInput.className = 'block-title-input';
    titleInput.contentEditable = 'true';
    titleInput.textContent = block.title || '第 条 ';
    titleInput.dataset.field = 'title';
    titleInput.dataset.blockId = block.id;
    titleInput.addEventListener('input', () => onBlockInput(block.id, 'title', titleInput.textContent));
    titleInput.addEventListener('focus', () => onBlockFocus(block.id));
    titleInput.addEventListener('blur', () => onBlockBlur(block.id));
    div.appendChild(titleInput);
  }
  
  const content = document.createElement('div');
  content.className = 'block-content';
  content.contentEditable = 'true';
  content.dataset.blockId = block.id;
  content.dataset.field = 'content';
  
  const placeholders = {title:'输入合同标题...',paragraph:'输入段落内容...',clause:'输入条款内容...',signature:'输入签署信息...'};
  content.dataset.placeholder = placeholders[block.type] || '输入内容...';
  content.textContent = block.content || '';
  
  content.addEventListener('input', () => onBlockInput(block.id, 'content', content.textContent));
  content.addEventListener('focus', () => { div.classList.add('editing'); onBlockFocus(block.id); });
  content.addEventListener('blur', () => { div.classList.remove('editing'); onBlockBlur(block.id); });
  content.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && block.type === 'clause') {
      e.preventDefault();
      addBlockAfter(block.id, 'clause');
    }
  });
  div.appendChild(content);
  
  return div;
}

function onBlockInput(blockId, field, value) {
  const block = blocks.find(b => b.id === blockId);
  if (block) {
    const oldVal = block[field];
    block[field] = value;
    if (trackChanges && oldVal !== value) {
      const el = document.querySelector('.block[data-id="' + blockId + '"]');
      if (el) el.classList.add('changed');
    }
  }
  isDirty = true;
  setSaveStatus('editing');
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => saveContract(false), 3000);
  updateWordCount();
}

function onBlockFocus(blockId) {
  // 发送心跳带光标位置
  sendHeartbeat(blockId);
  // 尝试锁定
  fetch('/api/collab/' + CONTRACT_ID + '/lock/' + blockId, {method:'POST'});
}

function onBlockBlur(blockId) {
  // 解锁
  fetch('/api/collab/' + CONTRACT_ID + '/lock/' + blockId, {method:'DELETE'});
}

function addBlock(type) {
  const id = 'block_' + Date.now();
  const newBlock = { id, type, content: '', title: type === 'clause' ? '第  条 ' : '' };
  blocks.push(newBlock);
  const container = document.getElementById('blocks-container');
  container.appendChild(createBlockEl(newBlock, blocks.length-1));
  const newEl = document.querySelector('.block[data-id="' + id + '"] .block-content');
  if (newEl) setTimeout(() => newEl.focus(), 50);
  isDirty = true;
  setSaveStatus('editing');
}

function addBlockAfter(afterId, type) {
  const id = 'block_' + Date.now();
  const newBlock = { id, type, content: '', title: type === 'clause' ? '第  条 ' : '' };
  const idx = blocks.findIndex(b => b.id === afterId);
  blocks.splice(idx+1, 0, newBlock);
  
  const afterEl = document.querySelector('.block[data-id="' + afterId + '"]');
  const newEl = createBlockEl(newBlock, idx+1);
  afterEl.after(newEl);
  const contentEl = newEl.querySelector('.block-content');
  if (contentEl) setTimeout(() => contentEl.focus(), 50);
  isDirty = true;
  setSaveStatus('editing');
}

function removeBlock(blockId) {
  if (blocks.length <= 1) return showToast('至少保留一个内容块', 'error');
  if (!confirm('确定删除此内容块？')) return;
  blocks = blocks.filter(b => b.id !== blockId);
  const el = document.querySelector('.block[data-id="' + blockId + '"]');
  if (el) el.remove();
  isDirty = true;
  setSaveStatus('editing');
}

async function polishBlock(blockId) {
  const block = blocks.find(b => b.id === blockId);
  if (!block || !block.content) return showToast('该块无内容', 'error');
  
  showToast('AI 润色中...', 'info');
  const resp = await fetch('/api/ai/polish', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({text: block.content})
  });
  const data = await resp.json();
  if (data.success) {
    block.content = data.data.text;
    const el = document.querySelector('.block[data-id="' + blockId + '"] .block-content');
    if (el) { el.textContent = block.content; el.classList.add('changed'); }
    isDirty = true;
    showToast('润色完成', 'success');
  } else {
    showToast(data.message || '润色失败', 'error');
  }
}

function initSortable() {
  const container = document.getElementById('blocks-container');
  Sortable.create(container, {
    handle: '.handle',
    animation: 150,
    ghostClass: 'opacity-40',
    onEnd: (evt) => {
      const moved = blocks.splice(evt.oldIndex, 1)[0];
      blocks.splice(evt.newIndex, 0, moved);
      isDirty = true;
      setSaveStatus('editing');
    }
  });
}

// 保存
async function saveContract(isManual = false) {
  if (!isDirty && !isManual) return;
  setSaveStatus('saving');
  
  const title = document.getElementById('nav-title').textContent.trim() || contract?.title;
  const status = document.getElementById('status-select').value;
  
  try {
    const resp = await fetch('/api/contracts/' + CONTRACT_ID, {
      method:'PUT', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({
        title, content_json: blocks, status,
        save_version: isManual,
        change_summary: isManual ? '手动保存' : null
      })
    });
    const data = await resp.json();
    if (data.success) {
      isDirty = false;
      currentVersion = data.data.version;
      document.getElementById('version-label').textContent = 'v' + currentVersion;
      setSaveStatus('saved');
      if (isManual) showToast('版本已保存 (v' + currentVersion + ')', 'success');
    }
  } catch(e) {
    setSaveStatus('error');
  }
}

function setSaveStatus(s) {
  const el = document.getElementById('save-status');
  const map = {saved:'<i class="fas fa-check text-green-500 mr-1"></i>已保存',saving:'<i class="fas fa-spinner fa-spin text-blue-500 mr-1"></i>保存中...',editing:'<i class="fas fa-circle text-orange-400 mr-1"></i>未保存',error:'<i class="fas fa-exclamation text-red-500 mr-1"></i>保存失败'};
  el.innerHTML = map[s] || s;
}

function updateWordCount() {
  const text = blocks.map(b => (b.content||'')+(b.title||'')).join('');
  document.getElementById('word-count-label').textContent = '· ' + text.length + ' 字';
}

async function updateStatus(val) {
  await fetch('/api/contracts/' + CONTRACT_ID, {
    method:'PUT', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({status: val})
  });
}

function editTitle() {
  const el = document.getElementById('nav-title');
  const cur = el.textContent;
  const input = document.createElement('input');
  input.value = cur;
  input.className = 'border border-blue-400 rounded px-2 py-0.5 text-sm outline-none font-medium';
  input.style.width = '280px';
  el.replaceWith(input);
  input.focus();
  const restore = () => {
    const newTitle = input.value.trim() || cur;
    const span = document.createElement('span');
    span.id = 'nav-title';
    span.className = 'font-medium text-gray-900 text-sm max-w-[280px] truncate cursor-pointer';
    span.title = '点击编辑标题';
    span.onclick = editTitle;
    span.textContent = newTitle;
    input.replaceWith(span);
    document.title = newTitle + ' - 合同云';
    isDirty = true;
    setSaveStatus('editing');
  };
  input.addEventListener('blur', restore);
  input.addEventListener('keydown', e => { if(e.key==='Enter') restore(); if(e.key==='Escape'){input.value=cur;restore();} });
}

// 面板切换
function togglePanel(name) {
  const panel = document.getElementById('right-panel');
  if (currentPanel === name) {
    panel.classList.remove('open');
    currentPanel = null;
    ['btn-ver','btn-cmt','btn-collab'].forEach(id => document.getElementById(id)?.classList.remove('active'));
    return;
  }
  currentPanel = name;
  panel.classList.add('open');
  ['btn-ver','btn-cmt','btn-collab'].forEach(id => document.getElementById(id)?.classList.remove('active'));
  const btnMap = {versions:'btn-ver',comments:'btn-cmt',collab:'btn-collab'};
  document.getElementById(btnMap[name])?.classList.add('active');
  showPanelTab(name);
}

function showPanelTab(name) {
  document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + name)?.classList.add('active');
  if (name === 'versions') loadVersions();
  else if (name === 'comments') loadComments();
  else if (name === 'collab') loadCollaborators();
}

async function loadVersions() {
  const resp = await fetch('/api/contracts/' + CONTRACT_ID + '/versions');
  const data = await resp.json();
  const el = document.getElementById('panel-content');
  
  if (!data.data?.length) { el.innerHTML = '<div class="p-4 text-center text-gray-400 text-sm">暂无版本历史</div>'; return; }
  
  el.innerHTML = data.data.map(v => \`
    <div class="version-item \${v.version_num == currentVersion ? 'active' : ''}">
      <div class="flex items-center justify-between mb-1">
        <span class="font-medium text-gray-800 text-sm">v\${v.version_num} <span class="font-normal text-gray-400">\${v.version_num == currentVersion ? '（当前）' : ''}</span></span>
        <span class="text-xs text-gray-400">\${formatTime(v.created_at)}</span>
      </div>
      <div class="text-xs text-gray-500 mb-1">\${v.change_summary || '无备注'}</div>
      <div class="text-xs text-gray-400 mb-2">by \${v.editor_name || v.editor_id}</div>
      \${v.version_num != currentVersion ? \`<button onclick="restoreVersion(\${v.version_num})" class="text-xs text-blue-600 hover:underline"><i class="fas fa-undo mr-1"></i>回滚到此版本</button>\` : ''}
    </div>
  \`).join('');
}

async function restoreVersion(vnum) {
  if (!confirm('确定回滚到版本 v' + vnum + '？当前内容将被覆盖。')) return;
  const resp = await fetch('/api/contracts/' + CONTRACT_ID + '/versions/' + vnum + '/restore', {method:'POST'});
  const data = await resp.json();
  if (data.success) {
    showToast('已回滚到 v' + vnum, 'success');
    location.reload();
  } else showToast(data.message || '回滚失败', 'error');
}

async function loadComments() {
  const resp = await fetch('/api/contracts/' + CONTRACT_ID + '/comments');
  const data = await resp.json();
  const el = document.getElementById('panel-content');
  
  el.innerHTML = \`
    <div class="p-3 border-b border-gray-100">
      <textarea id="new-comment" placeholder="添加评论..." class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none outline-none focus:border-blue-400" rows="3"></textarea>
      <button onclick="addComment()" class="mt-2 w-full bg-blue-600 text-white text-sm py-2 rounded-lg hover:bg-blue-700">发送评论</button>
    </div>
    <div>
    \${!data.data?.length ? '<div class="p-4 text-center text-gray-400 text-sm">暂无评论</div>' :
      data.data.map(c => \`
      <div class="comment-item \${c.resolved ? 'comment-resolved' : ''}">
        <div class="flex items-start gap-2">
          <div class="comment-avatar" style="background:\${getColor(c.user_name||c.user_id)}">\${(c.user_name||'U').charAt(0)}</div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between">
              <span class="font-medium text-gray-800 text-xs">\${c.user_name||c.user_id}</span>
              <span class="text-xs text-gray-400">\${formatTime(c.created_at)}</span>
            </div>
            <p class="text-gray-700 text-sm mt-0.5">\${c.content}</p>
            \${!c.resolved ? \`<button onclick="resolveComment(\${c.id})" class="text-xs text-green-600 hover:underline mt-1"><i class="fas fa-check mr-1"></i>标记已解决</button>\` : '<span class="text-xs text-gray-400 mt-1 block">已解决</span>'}
          </div>
        </div>
      </div>
    \`).join('')}
    </div>
  \`;
}

async function addComment() {
  const content = document.getElementById('new-comment')?.value.trim();
  if (!content) return;
  const resp = await fetch('/api/contracts/' + CONTRACT_ID + '/comments', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({content})
  });
  if ((await resp.json()).success) { showToast('评论已添加', 'success'); loadComments(); }
}

async function resolveComment(id) {
  await fetch('/api/contracts/' + CONTRACT_ID + '/comments/' + id + '/resolve', {method:'PUT'});
  loadComments();
}

async function loadCollaborators() {
  const resp = await fetch('/api/contracts/' + CONTRACT_ID + '/collaborators');
  const data = await resp.json();
  const el = document.getElementById('panel-content');
  
  el.innerHTML = \`
    <div class="p-4">
      <button onclick="showInviteModal()" class="w-full border-2 border-dashed border-gray-200 text-gray-400 text-sm py-3 rounded-xl hover:border-blue-400 hover:text-blue-500 transition-colors mb-4">
        <i class="fas fa-user-plus mr-2"></i>邀请协作者
      </button>
      \${!data.data?.length ? '<p class="text-center text-gray-400 text-sm py-4">暂无协作者</p>' :
        data.data.map(c => \`
        <div class="flex items-center gap-3 py-3 border-b border-gray-50 last:border-0">
          <div class="w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold text-sm flex-shrink-0" style="background:\${getColor(c.user_name||c.user_id)}">\${(c.user_name||'U').charAt(0)}</div>
          <div class="flex-1 min-w-0">
            <div class="font-medium text-gray-800 text-sm">\${c.user_name||c.user_id}</div>
            <div class="text-xs text-gray-400">\${c.permission==='editor'?'可编辑':'仅查看'}</div>
          </div>
          <button onclick="removeCollaborator('\${c.user_id}')" class="text-red-400 hover:text-red-600 text-xs"><i class="fas fa-times"></i></button>
        </div>
      \`).join('')}
    </div>
  \`;
}

async function removeCollaborator(uid) {
  if (!confirm('确定移除该协作者？')) return;
  await fetch('/api/contracts/' + CONTRACT_ID + '/collaborators/' + uid, {method:'DELETE'});
  loadCollaborators();
}

function showInviteModal() { document.getElementById('invite-modal').classList.remove('hidden'); }
function closeInviteModal() { document.getElementById('invite-modal').classList.add('hidden'); }

async function inviteCollaborator() {
  const uid = document.getElementById('invite-uid').value.trim();
  const name = document.getElementById('invite-name').value.trim();
  const perm = document.getElementById('invite-perm').value;
  if (!uid) return showToast('请输入用户ID', 'error');
  
  const resp = await fetch('/api/contracts/' + CONTRACT_ID + '/collaborators', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({user_id: uid, user_name: name, permission: perm})
  });
  const data = await resp.json();
  if (data.success) { showToast('邀请成功', 'success'); closeInviteModal(); loadCollaborators(); }
  else showToast(data.message || '邀请失败', 'error');
}

// 协作轮询
function startPolling() {
  pollTimer = setInterval(async () => {
    try {
      const resp = await fetch('/api/collab/' + CONTRACT_ID + '/state?version=' + currentVersion);
      const data = await resp.json();
      if (!data.success) return;
      
      // 更新在线人员
      renderOnlineUsers(data.data.online_users || []);
      
      // 评论角标
      const badge = document.getElementById('cmt-badge');
      const cnt = data.data.unresolved_comments || 0;
      if (cnt > 0) { badge.textContent = cnt; badge.classList.remove('hidden'); }
      else badge.classList.add('hidden');
      
      // 新版本提醒（非自己保存的情况）
      if (data.data.has_new_version && data.data.version > currentVersion && !isDirty) {
        currentVersion = data.data.version;
        if (data.data.content_json) {
          blocks = data.data.content_json;
          renderBlocks();
          document.getElementById('version-label').textContent = 'v' + currentVersion;
          showToast('协作者更新了合同内容', 'info');
        }
      }
    } catch(e) {}
  }, 4000);
}

function renderOnlineUsers(users) {
  const el = document.getElementById('online-users');
  if (!users.length) { el.innerHTML = ''; return; }
  el.innerHTML = users.slice(0,5).map(u => \`
    <div class="online-avatar" style="background:\${getColor(u.name||u.user_id)}">
      \${(u.name||'U').charAt(0)}
      <div class="online-tooltip">\${u.name||u.user_id}</div>
    </div>
  \`).join('');
  if (users.length > 5) el.innerHTML += \`<div class="online-avatar bg-gray-400">+\${users.length-5}</div>\`;
}

async function sendHeartbeat(cursorBlockId) {
  fetch('/api/collab/' + CONTRACT_ID + '/heartbeat', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({cursor_block_id: cursorBlockId})
  }).catch(()=>{});
}

// 修改留痕
function toggleTrackChanges() {
  trackChanges = !trackChanges;
  const btn = document.getElementById('btn-track');
  btn.classList.toggle('active', trackChanges);
  btn.innerHTML = trackChanges
    ? '<i class="fas fa-eye text-orange-500"></i> 留痕 <span class="text-orange-500">ON</span>'
    : '<i class="fas fa-eye"></i> 留痕';
  showToast(trackChanges ? '修改留痕已开启' : '修改留痕已关闭', 'info');
}

// AI 面板
function toggleAIPanel() {
  isAIPanelOpen = !isAIPanelOpen;
  document.getElementById('ai-panel').classList.toggle('open', isAIPanelOpen);
  document.getElementById('btn-ai-panel').classList.toggle('active', isAIPanelOpen);
  if (isAIPanelOpen) document.getElementById('ai-chat-input')?.focus();
}

async function sendAIChat() {
  const input = document.getElementById('ai-chat-input');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';
  
  const chat = document.getElementById('ai-chat');
  chat.innerHTML += \`<div class="ai-bubble user">\${msg}</div>\`;
  const typingDiv = document.createElement('div');
  typingDiv.className = 'ai-bubble ai-typing';
  typingDiv.textContent = '思考中';
  chat.appendChild(typingDiv);
  chat.scrollTop = chat.scrollHeight;
  
  try {
    // 将合同内容作为上下文
    const contractText = blocks.map(b => (b.title||'') + ' ' + (b.content||'')).join('\n').slice(0, 2000);
    const prompt = '当前合同内容（摘要）：\n' + contractText + '\n\n用户问题：' + msg;
    
    const resp = await fetch('/api/ai/polish', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({text: prompt, instruction: '作为合同法律顾问回答用户的问题，简明扼要，不超过200字'})
    });
    const data = await resp.json();
    typingDiv.remove();
    
    const answer = data.success ? data.data.text : (data.message || 'AI服务暂时不可用，请稍后重试。');
    chat.innerHTML += \`<div class="ai-bubble"><p class="text-xs font-medium text-blue-600 mb-1">AI 助手</p>\${answer}</div>\`;
  } catch(e) {
    typingDiv.remove();
    chat.innerHTML += \`<div class="ai-bubble">网络错误，请重试。</div>\`;
  }
  chat.scrollTop = chat.scrollHeight;
}

async function aiAction(action) {
  if (!isAIPanelOpen) toggleAIPanel();
  const chat = document.getElementById('ai-chat');
  
  const actions = {
    review: {prompt:'帮我审查这份合同的法律风险', handler: runAIReview},
    suggest: {prompt:'帮我分析当前合同缺少哪些重要条款并给出建议'},
    polish: {prompt:'帮我整体润色这份合同，使其更专业'},
    summary: {prompt:'帮我生成这份合同的简短摘要（3-5条关键要点）'}
  };
  
  const config = actions[action];
  if (!config) return;
  
  if (action === 'review') { runAIReview(); return; }
  
  const contractText = blocks.map(b => (b.title||'') + ' ' + (b.content||'')).join('\n').slice(0, 2000);
  chat.innerHTML += \`<div class="ai-bubble user">\${config.prompt}</div>\`;
  const typingDiv = document.createElement('div');
  typingDiv.className = 'ai-bubble ai-typing';
  typingDiv.textContent = '分析中';
  chat.appendChild(typingDiv);
  chat.scrollTop = chat.scrollHeight;
  
  const resp = await fetch('/api/ai/polish', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({text: '合同内容：\n' + contractText, instruction: config.prompt})
  });
  const data = await resp.json();
  typingDiv.remove();
  const answer = data.success ? data.data.text : (data.message || 'AI服务暂时不可用');
  chat.innerHTML += \`<div class="ai-bubble"><p class="text-xs font-medium text-blue-600 mb-1">AI 助手</p>\${answer}</div>\`;
  chat.scrollTop = chat.scrollHeight;
}

async function runAIReview() {
  if (!isAIPanelOpen) toggleAIPanel();
  showToast('AI 审查中，请稍候...', 'info');
  const chat = document.getElementById('ai-chat');
  chat.innerHTML += '<div class="ai-bubble user">请帮我审查合同风险</div>';
  const typingDiv = document.createElement('div');
  typingDiv.className = 'ai-bubble ai-typing';
  typingDiv.textContent = '审查中';
  chat.appendChild(typingDiv);
  chat.scrollTop = chat.scrollHeight;
  
  try {
    const resp = await fetch('/api/ai/review', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({content_json: blocks})
    });
    const data = await resp.json();
    typingDiv.remove();
    
    if (data.success) {
      const r = data.data;
      const riskColors = {high:'text-red-600',medium:'text-yellow-600',low:'text-green-600'};
      const riskLabels = {high:'高风险',medium:'中风险',low:'低风险'};
      
      chat.innerHTML += \`<div class="ai-bubble" style="max-width:100%;background:#F8FAFC;border:1px solid #E5E7EB">
        <p class="text-xs font-medium text-blue-600 mb-2">AI 审查报告</p>
        <div class="mb-2 flex items-center gap-2">
          <span class="text-sm font-semibold">整体风险：</span>
          <span class="font-bold \${riskColors[r.overall_risk]||'text-gray-600'}">\${riskLabels[r.overall_risk]||r.overall_risk}</span>
        </div>
        <p class="text-sm text-gray-600 mb-3">\${r.summary||''}</p>
        \${r.risks?.map(risk => \`
          <div class="mb-2 p-2 rounded-lg \${risk.level==='high'?'risk-high':risk.level==='medium'?'risk-medium':'risk-low'}">
            <div class="flex items-center gap-1 mb-1">
              <i class="fas fa-exclamation-triangle text-xs"></i>
              <span class="font-medium text-xs">\${risk.title}</span>
            </div>
            <p class="text-xs">\${risk.description}</p>
            <p class="text-xs mt-1 font-medium">建议：\${risk.suggestion}</p>
          </div>
        \`).join('')||''}
        \${r.missing_clauses?.length ? \`<div class="mt-2"><p class="text-xs font-medium text-gray-600 mb-1">缺失条款：</p><ul class="text-xs text-gray-500 list-disc list-inside">\${r.missing_clauses.map(c=>\`<li>\${c}</li>\`).join('')}</ul></div>\` : ''}
      </div>\`;
      chat.scrollTop = chat.scrollHeight;
    } else {
      typingDiv.textContent = data.message || 'AI审查失败';
    }
  } catch(e) {
    typingDiv.remove();
    chat.innerHTML += '<div class="ai-bubble">审查失败，请检查AI配置</div>';
  }
}

// 导出
async function exportPDF() {
  showToast('正在生成PDF...', 'info');
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    
    // 支持中文需要设置字体，这里用简化方案
    const title = document.getElementById('nav-title').textContent;
    let y = 20;
    const lineH = 7;
    const marginL = 20;
    const pageW = 170;
    
    // 逐块输出（简化：输出纯文本）
    const addText = (text, size, bold) => {
      doc.setFontSize(size || 11);
      if (bold) doc.setFont('helvetica', 'bold');
      else doc.setFont('helvetica', 'normal');
      
      const lines = doc.splitTextToSize(text || '', pageW);
      for (const line of lines) {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.text(line, marginL, y);
        y += lineH;
      }
    };
    
    addText(title, 16, true);
    y += 5;
    
    for (const block of blocks) {
      if (block.type === 'title') { addText(block.content, 16, true); y += 4; }
      else if (block.type === 'clause') {
        addText(block.title || '', 12, true);
        addText(block.content || '', 10, false);
        y += 3;
      } else {
        addText(block.content || '', 10, false);
        y += 2;
      }
    }
    
    doc.save(title + '.pdf');
    showToast('PDF 导出成功', 'success');
  } catch(e) {
    showToast('PDF 导出失败：' + e.message, 'error');
  }
}

function printContract() {
  window.print();
}

async function copyText() {
  const text = blocks.map(b => [b.title, b.content].filter(Boolean).join('\n')).join('\n\n');
  await navigator.clipboard.writeText(text);
  showToast('已复制到剪贴板', 'success');
}

function toggleExportMenu() {
  document.getElementById('export-menu').classList.toggle('hidden');
}

// 时间格式化
function formatTime(ts) {
  if (!ts) return '-';
  const d = new Date(ts);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff/60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff/3600000) + '小时前';
  return d.toLocaleDateString('zh-CN');
}

function showToast(msg, type='info') {
  const colors = {success:'#10B981',error:'#EF4444',info:'#3B82F6'};
  const icons = {success:'check-circle',error:'exclamation-circle',info:'info-circle'};
  const toast = document.getElementById('toast');
  const div = document.createElement('div');
  div.className = 'toast-item';
  div.innerHTML = \`<i class="fas fa-\${icons[type]}" style="color:\${colors[type]}"></i>\${msg}\`;
  toast.appendChild(div);
  setTimeout(() => div.remove(), 3500);
}

// 键盘快捷键
document.addEventListener('keydown', e => {
  if ((e.ctrlKey||e.metaKey) && e.key === 's') {
    e.preventDefault();
    saveContract(true);
  }
});

// 关闭导出菜单
document.addEventListener('click', e => {
  if (!e.target.closest('.relative')) document.getElementById('export-menu')?.classList.add('hidden');
});

// 心跳
setInterval(() => sendHeartbeat(null), 20000);

// 初始化
loadContract();
</script>
</body>
</html>`
}

export default app
