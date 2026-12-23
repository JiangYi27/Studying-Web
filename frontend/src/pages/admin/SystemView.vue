<template>
  <div class="sys-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">System</span>
        <h1>系统运维</h1>
        <p>运行状态监控、数据库备份、审计日志与数据管理</p>
      </div>
      <button class="btn btn-primary" @click="load">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg>刷新状态
      </button>
    </div>

    <!-- 系统状态卡片 -->
    <div class="sys-grid">
      <div class="sys-card">
        <div class="sys-icon" style="background: var(--teal-light); color: var(--teal)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-database"/></svg></div>
        <div class="sys-info">
          <span class="sys-val">{{ status.dbSize >= 1024 ? (status.dbSize / 1024).toFixed(1) + ' MB' : status.dbSize + ' KB' }}</span>
          <span class="sys-label">数据库大小</span>
        </div>
      </div>
      <div class="sys-card">
        <div class="sys-icon" style="background: var(--orange-light); color: var(--orange-dark)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-node-js"/></svg></div>
        <div class="sys-info">
          <span class="sys-val">{{ status.nodeVersion }}</span>
          <span class="sys-label">Node.js 版本</span>
        </div>
      </div>
      <div class="sys-card">
        <div class="sys-icon" style="background: var(--green-light); color: var(--green)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart-pulse"/></svg></div>
        <div class="sys-info">
          <span class="sys-val">{{ fmtUptime(status.uptime) }}</span>
          <span class="sys-label">持续运行</span>
        </div>
      </div>
      <div class="sys-card">
        <div class="sys-icon" style="background: var(--teal-light); color: var(--teal)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-microchip"/></svg></div>
        <div class="sys-info">
          <span class="sys-val">{{ platformName }}</span>
          <span class="sys-label">运行平台</span>
        </div>
      </div>
    </div>

    <div class="sys-columns">
      <!-- 左列：备份 + 数据管理 -->
      <div class="sys-col">
        <div class="panel">
          <div class="panel-header">
            <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-box-archive"/></svg>数据库备份</div>
            <button class="btn btn-primary btn-sm" :disabled="backingUp" @click="createBackup">
              <svg class="ui-svg" :class="{ 'ui-spin': backingUp }" aria-hidden="true"><use :href="iconHref(backingUp ? 'circle-notch' : 'plus')"/></svg>
              {{ backingUp ? '备份中…' : '立即备份' }}
            </button>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>备份文件</th><th style="text-align: right">大小</th><th style="text-align: right">时间</th></tr>
              </thead>
              <tbody>
                <tr v-if="!status.backups || !status.backups.length">
                  <td colspan="3" class="empty-row">
                    <div class="empty-state">
                      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-box-archive"/></svg>
                      <p>暂无备份，建议定期创建</p>
                    </div>
                  </td>
                </tr>
                <tr v-for="b in status.backups" :key="b.name">
                  <td class="backup-name"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-zipper"/></svg>{{ b.name }}</td>
                  <td style="text-align: right">{{ fmtSize(b.size) }}</td>
                  <td style="text-align: right" class="sys-dim">{{ fmtTime(b.date) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 数据管理 -->
        <div class="panel danger-panel">
          <div class="panel-header">
            <div class="panel-title" style="color: var(--red)">
              <svg class="ui-svg" style="color: var(--red)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-triangle-exclamation"/></svg>数据管理
            </div>
          </div>
          <div class="panel-body">
            <div class="data-op">
              <div class="data-op-text">
                <p class="data-op-title">导出全量数据</p>
                <p class="data-op-desc">导出全部用户资料与学习数据为 JSON 文件，用于存档或迁移</p>
              </div>
              <button class="btn btn-secondary" @click="exportData">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-export"/></svg>导出
              </button>
            </div>
            <div class="data-op">
              <div class="data-op-text">
                <p class="data-op-title danger-text">清空学习数据</p>
                <p class="data-op-desc">删除所有用户的进度、时长、经验与徽章（保留账号），影响不可逆</p>
              </div>
              <button class="btn btn-danger" @click="clearData">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-broom"/></svg>清空
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 右列：审计日志 -->
      <div class="panel sys-log">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clipboard-list"/></svg>审计日志</div>
          <span class="chart-scope">最近 {{ logs.length }} 条</span>
        </div>
        <div class="table-wrap log-table">
          <table class="data-table">
            <thead>
              <tr><th>时间</th><th>操作人</th><th>动作</th><th>详情</th></tr>
            </thead>
            <tbody>
              <tr v-if="loadingLogs">
                <td colspan="4"><div class="skeleton" style="height: 40px"></div></td>
              </tr>
              <tr v-else-if="!logs.length">
                <td colspan="4" class="empty-row">
                  <div class="empty-state">
                    <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clipboard-list"/></svg>
                    <p>暂无操作记录</p>
                  </div>
                </td>
              </tr>
              <tr v-for="(log, i) in logs" :key="i">
                <td class="sys-dim log-time">{{ fmtTime(log.created_at || log.time) }}</td>
                <td><span class="log-user">{{ log.username }}</span></td>
                <td><span class="tag" :class="actionTag(log.action)">{{ actionName(log.action) }}</span></td>
                <td class="log-detail">{{ log.detail }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed } from 'vue';
import http, { toast, confirmDialog } from './api.js';

const loadingLogs = ref(true);
const backingUp = ref(false);
const status = reactive({ dbSize: 0, nodeVersion: '—', uptime: 0, platform: '', backups: [] });
const logs = ref([]);

const platformName = computed(() => {
  const p = status.platform;
  const names = { win32: 'Windows', linux: 'Linux', darwin: 'macOS', freebsd: 'FreeBSD' };
  return names[p] || p || '—';
});

// 后端审计动作名中英混用（早期接口用英文、后期多点中文），统一在此映射与上色
const ACTION_NAMES = {
  login: '登录', logout: '登出', create: '创建', update: '更新', delete: '删除',
  backup: '备份', export: '导出', clear: '清空', import: '导入', reset_password: '重置密码',
  'seed-data': '生成模拟数据',
};
function actionName(a) { return ACTION_NAMES[a] || a; }
function actionTag(a) {
  const s = String(a || '');
  if (/(delete|clear|删除|清空)/i.test(s)) return 'tag-red';
  if (/(create|update|import|rename|新建|更新|创建|修改|重命名|授予)/.test(s)) return 'tag-teal';
  if (/(backup|export|备份|导出)/i.test(s)) return 'tag-green';
  if (/(login|logout|登录|登出)/i.test(s)) return 'tag-gray';
  return 'tag-yellow';
}

function fmtUptime(sec) {
  if (!sec) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d) return `${d} 天 ${h} 时`;
  if (h) return `${h} 时 ${m} 分`;
  return `${m} 分钟`;
}
function fmtSize(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  return Math.round(bytes / 1024) + ' KB';
}
function fmtTime(t) {
  if (!t) return '—';
  return String(t).replace('T', ' ').slice(0, 19);
}

async function load() {
  try {
    const [s, l] = await Promise.all([
      http('/api/admin/system/system-status'),
      http('/api/admin/system/audit-log?limit=60'),
    ]);
    Object.assign(status, s.status);
    logs.value = l.logs || [];
  } catch (e) { /* 401 全局处理 */ }
  loadingLogs.value = false;
}

async function createBackup() {
  backingUp.value = true;
  try {
    const data = await http('/api/admin/system/backup', { method: 'POST' });
    toast('备份创建成功：' + data.backup.name);
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  backingUp.value = false;
}

async function exportData() {
  try {
    toast('正在导出…');
    const data = await http('/api/admin/system/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grammar-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('导出完成，已开始下载');
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function clearData() {
  const ok = await confirmDialog({
    title: '清空学习数据',
    message: '该操作将清除所有用户的学习进度、时长、经验值与徽章（账号保留）。此操作不可恢复，确定继续吗？',
    danger: true,
    requireText: '清空数据',
  });
  if (!ok) return;
  try {
    await http('/api/admin/system/clear-data', { method: 'DELETE' });
    toast('学习数据已全部清空');
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

load();
defineExpose({ load });
</script>

<style scoped>
.sys-view { display: flex; flex-direction: column; gap: 18px; }

/* ---- 状态卡片 ---- */
.sys-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}
.sys-card {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 18px;
  background: var(--card);
  border: 1px solid var(--line-soft);
  border-radius: var(--radius);
  box-shadow: var(--shadow-card);
}
.sys-icon {
  width: 42px;
  height: 42px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  font-size: 17px;
  flex-shrink: 0;
}
.sys-info { display: flex; flex-direction: column; min-width: 0; }
.sys-val { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; white-space: nowrap; }
.sys-label { font-size: 12px; color: var(--muted); margin-top: 2px; }

.sys-dim { color: var(--muted); font-size: 12.5px; }
.chart-scope { font-size: 11px; color: var(--muted); background: var(--bg); border: 1px solid var(--line-soft); padding: 3px 9px; border-radius: 99px; }

/* ---- 双列布局 ---- */
.sys-columns {
  display: grid;
  grid-template-columns: 1fr 1.25fr;
  gap: 16px;
  align-items: start;
}
.sys-col { display: flex; flex-direction: column; gap: 16px; }.backup-name .ui-svg { color: var(--teal); margin-right: 8px; }
.log-time { white-space: nowrap; }
.log-user { font-weight: 700; }
.log-detail { color: var(--muted); font-size: 12.5px; max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sys-log .table-wrap { max-height: 560px; overflow-y: auto; }

/* ---- 数据管理 ---- */
.danger-panel { border-color: rgba(239, 68, 68, 0.25); }
.data-op {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-bottom: 1px solid var(--line-soft);
}
.data-op:last-child { border-bottom: none; }
.data-op-title { font-size: 14px; font-weight: 700; margin: 0 0 3px; }
.data-op-desc { font-size: 12.5px; color: var(--muted); margin: 0; }
.danger-text { color: var(--red); }

@media (max-width: 1000px) {
  .sys-grid { grid-template-columns: 1fr 1fr; }
  .sys-columns { grid-template-columns: 1fr; }
  .data-op { flex-direction: column; align-items: flex-start; }
}
</style>
