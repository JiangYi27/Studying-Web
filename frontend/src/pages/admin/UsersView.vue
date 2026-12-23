<template>
  <div class="users-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Users</span>
        <h1>用户管理</h1>
        <p>共 {{ filteredUsers.length }} 位注册用户，其中管理员 {{ adminCount }} 位</p>
      </div>
      <div class="page-head-actions">
        <button class="btn btn-secondary" @click="openInvite">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-ticket"/></svg>注册设置
        </button>
        <button class="btn btn-primary" @click="openCreate">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-user-plus"/></svg>新建用户
        </button>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <div class="panel-tools">
          <div class="search-box">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
            <input v-model.trim="search" placeholder="搜索用户名 / 昵称 / 邮箱" />
          </div>
          <select v-model="roleFilter" class="select" style="width: auto">
            <option value="">全部角色</option>
            <option value="管理员">管理员</option>
            <option value="学习者">学习者</option>
          </select>
          <select v-model="siteFilter" class="select" style="width: auto" title="按可访问站点筛选用户">
            <option value="">全部站点</option>
            <option v-for="s in sites" :key="s.key" :value="s.key">{{ s.siteName || s.name }}</option>
          </select>
        </div>
        <span class="table-count">{{ filteredUsers.length }} 条记录</span>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th class="sortable" :class="sortCls('username')" @click="sortBy('username')">
                用户名 <span class="sort-arrow">{{ sortIcon('username') }}</span>
              </th>
              <th class="sortable" :class="sortCls('displayName')" @click="sortBy('displayName')">
                昵称 <span class="sort-arrow">{{ sortIcon('displayName') }}</span>
              </th>
              <th>注册邮箱</th>
              <th>角色</th>
              <th class="sortable" :class="sortCls('createdAt')" @click="sortBy('createdAt')">
                注册时间 <span class="sort-arrow">{{ sortIcon('createdAt') }}</span>
              </th>
              <th>可访问站点<em class="th-tip">点一下就开通/取消</em></th>
              <th style="text-align: right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="7"><div class="skeleton" style="height: 40px"></div></td>
            </tr>
            <tr v-else-if="!pagedUsers.length">
              <td colspan="7" class="empty-row">
                <div class="empty-state">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-users-slash"/></svg>
                  <p>{{ search || roleFilter ? '没有符合条件的用户' : '暂无用户' }}</p>
                </div>
              </td>
            </tr>
            <tr v-for="u in pagedUsers" :key="u.username" class="clickable" @click="openDetail(u.username)">
              <td>
                <div class="u-cell">
                  <span class="u-avatar">
                    <img v-if="u.avatar" :src="u.avatar" alt="" loading="lazy" />
                    <template v-else>{{ (u.displayName || u.username).slice(0, 1) }}</template>
                  </span>
                  <span class="u-name">{{ u.username }}</span>
                </div>
              </td>
              <td>{{ u.displayName }}</td>
              <td class="u-email" :title="u.email || ''">{{ u.email || '—' }}</td>
              <td>
                <span class="tag" :class="u.role === '管理员' ? 'tag-orange' : 'tag-teal'">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(u.role === '管理员' ? 'shield-halved' : 'graduation-cap')"/></svg>
                  {{ u.role }}
                </span>
              </td>
              <td class="u-date">{{ formatDate(u.createdAt) }}</td>
              <td>
                <div class="u-sites">
                  <span v-if="u.role === '管理员'" class="tag tag-orange"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-globe"/></svg>全部站点</span>
                  <template v-else>
                    <button
                      v-for="s in sites"
                      :key="s.key"
                      type="button"
                      class="site-toggle"
                      :class="{ on: isSiteOn(u, s.key), busy: togglingSite === u.username }"
                      :disabled="togglingSite === u.username"
                      :title="isSiteOn(u, s.key) ? `点击取消「${s.siteName}」权限` : `点击开通「${s.siteName}」权限`"
                      @click.stop="toggleSite(u, s.key)"
                    >{{ s.siteName }}</button>
                  </template>
                </div>
              </td>
              <td style="text-align: right">
                <div class="row-actions" @click.stop>
                  <button class="btn btn-link" @click="openDetail(u.username)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-eye"/></svg>详情</button>
                  <button class="btn btn-link" @click="openEdit(u)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg>编辑</button>
                  <button class="btn btn-link" @click="openResetPw(u)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-key"/></svg>重置密码</button>
                  <button
                    class="btn btn-link danger"
                    :disabled="u.role === '管理员'"
                    :title="u.role === '管理员' ? '管理员账号不可删除' : '删除用户'"
                    @click="u.role === '管理员' ? null : removeUser(u)"
                  ><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg>删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="panel-body" style="border-top: 1px solid var(--line-soft); padding-top: 0">
        <div class="pagination">
          <span class="page-info">第 {{ page }} / {{ totalPages || 1 }} 页</span>
          <button class="page-btn" :disabled="page <= 1" @click="page--"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-left"/></svg></button>
          <button class="page-btn" :disabled="page >= totalPages" @click="page++"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></button>
        </div>
      </div>
    </div>

    <!-- 新建/编辑用户弹窗 -->
    <div v-if="formModal.show" class="modal-mask" @click.self="closeForm">
      <div class="modal">
        <div class="modal-head">
          <h3>{{ formModal.mode === 'create' ? '新建用户' : '编辑用户' }}</h3>
          <button class="modal-close" @click="closeForm"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>用户名</label>
            <input v-model.trim="formModal.username" class="input" :disabled="formModal.mode === 'edit'" placeholder="登录账号，创建后不可修改" />
          </div>
          <div class="field">
            <label>昵称</label>
            <input v-model.trim="formModal.displayName" class="input" placeholder="对外显示的名称" />
          </div>
          <div class="field" v-if="formModal.mode === 'create'">
            <label>初始密码</label>
            <input v-model="formModal.password" class="input" type="text" placeholder="至少 6 位" />
            <span class="hint">建议告知用户首次登录后自行修改</span>
          </div>
          <div class="field">
            <label>角色</label>
            <select
              v-model="formModal.role"
              class="select"
              :disabled="formModal.mode === 'edit' && formModal.role === '管理员'"
            >
              <option value="学习者">学习者</option>
              <option value="管理员">管理员</option>
            </select>
            <span v-if="formModal.mode === 'edit' && formModal.role === '管理员'" class="hint">管理员账号角色不可修改</span>
          </div>
          <div class="field" style="margin-bottom: 0">
            <label>可访问站点</label>
            <div class="chip-group">
              <label
                v-for="s in sites"
                :key="s.key"
                class="chip"
                :class="{ active: formModal.allowedSites.includes(s.key) }"
                @click="toggleAllowedSite(s.key)"
              >
                <input type="checkbox" :value="s.key" v-model="formModal.allowedSites" style="display:none" />
                <span class="chip-ico" :style="{ background: s.themeColor + '22', color: s.themeColor }">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(s.icon)"/></svg>
                </span>
                <span class="chip-name">{{ s.siteName }}</span>
                <svg class="ui-svg chip-check" v-if="formModal.allowedSites.includes(s.key)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
              </label>
            </div>
            <span class="hint">至少选择一个；未选站点用户登录后看不到对应板块（管理员账号始终可见全部站点）</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="closeForm">取消</button>
          <button class="btn btn-primary" :disabled="formModal.saving" @click="saveForm">
            <svg class="ui-svg ui-spin" v-if="formModal.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
            {{ formModal.saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 重置密码弹窗 -->
    <div v-if="pwModal.show" class="modal-mask" @click.self="pwModal.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>重置密码 · {{ pwModal.username }}</h3>
          <button class="modal-close" @click="pwModal.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>新密码</label>
            <input v-model="pwModal.newPassword" class="input" type="text" placeholder="至少 6 位" />
            <span class="hint">重置后原密码立即失效</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="pwModal.show = false">取消</button>
          <button class="btn btn-orange" :disabled="pwModal.saving" @click="saveResetPw">
            <svg class="ui-svg ui-spin" v-if="pwModal.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
            确认重置
          </button>
        </div>
      </div>
    </div>

    <!-- 注册设置弹窗：邮箱验证码 / 邀请码 -->
    <div v-if="inviteModal.show" class="modal-mask" @click.self="inviteModal.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>注册设置</h3>
          <button class="modal-close" @click="inviteModal.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>注册方式</label>
            <p class="hint" style="margin: 0 0 10px; line-height: 1.7">
              默认所有人用<strong>邮箱验证码</strong>注册，不需要邀请码；有邀请码的人可以跳过验证码直接注册。
              两条通路同时有效，关掉邀请码后所有人都只能收邮件验证码。
            </p>
            <label class="switch-row">
              <input type="checkbox" v-model="inviteModal.enabled" />
              <span>允许用邀请码注册</span>
            </label>
          </div>
          <div class="field" style="margin-bottom: 0">
            <label>邀请码</label>
            <div class="invite-code-row">
              <input v-model.trim="inviteModal.code" class="input" :disabled="!inviteModal.enabled"
                placeholder="6-32 位字母或数字" maxlength="32" />
              <button class="btn btn-secondary" type="button" :disabled="!inviteModal.code" @click="copyInvite">复制</button>
              <button class="btn btn-secondary" type="button" @click="regenInvite">换一个</button>
            </div>
            <span class="hint">发给需要的人，他们在注册页点「有邀请码？点这里」填入即可，不用收邮件。</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="inviteModal.show = false">取消</button>
          <button class="btn btn-primary" :disabled="inviteModal.saving" @click="saveInvite">
            <svg class="ui-svg ui-spin" v-if="inviteModal.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
            {{ inviteModal.saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 用户详情抽屉 -->
    <div v-if="detail.show" class="drawer-mask" @click.self="closeDetail">
      <div class="drawer">
        <div class="drawer-head">
          <div class="drawer-user">
            <span class="drawer-avatar">{{ (detail.data.displayName || detail.data.username || '?').slice(0, 1) }}</span>
            <div>
              <h3>{{ detail.data.displayName || detail.data.username }}</h3>
              <span class="drawer-sub">@{{ detail.data.username }} · {{ detail.data.role }}</span>
            </div>
          </div>
          <button class="modal-close" @click="closeDetail"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>

        <div v-if="detail.loading" class="drawer-body">
          <div v-for="i in 4" :key="i" class="skeleton" style="height: 74px; margin-bottom: 12px"></div>
        </div>

        <div v-else class="drawer-body">
          <!-- 学习数据 -->
          <div class="d-stats">
            <div class="d-stat">
              <span class="d-stat-val">{{ detail.data.stats?.completionRate ?? 0 }}%</span>
              <span class="d-stat-label">课程完成率</span>
            </div>
            <div class="d-stat">
              <span class="d-stat-val">{{ detail.data.stats?.totalStudyTime ?? 0 }}h</span>
              <span class="d-stat-label">累计学习</span>
            </div>
            <div class="d-stat">
              <span class="d-stat-val">{{ detail.data.stats?.streak ?? 0 }}</span>
              <span class="d-stat-label">连续天数</span>
            </div>
            <div class="d-stat">
              <span class="d-stat-val">Lv.{{ detail.data.stats?.level ?? 1 }}</span>
              <span class="d-stat-label">{{ detail.data.stats?.exp ?? 0 }} 经验</span>
            </div>
          </div>

          <div class="d-progress">
            <div class="d-progress-line">
              <span>小节完成 {{ detail.data.stats?.completedSections ?? 0 }} / {{ detail.data.stats?.totalSections ?? 0 }}</span>
            </div>
            <div class="progress">
              <div class="progress-bar" :style="{ width: (detail.data.stats?.completionRate ?? 0) + '%' }"></div>
            </div>
          </div>

          <!-- 调整等级 -->
          <div class="d-section">
            <p class="d-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-trend-up"/></svg>调整等级</p>
            <div class="level-edit">
              <div class="level-edit-row">
                <span class="level-current">当前 Lv.{{ detail.data.stats?.level ?? 1 }}</span>
                <div class="level-input-wrap">
                  <select v-model.number="levelDraft" class="select" style="width: 120px">
                    <option v-for="lv in LEVEL_CAP" :key="lv" :value="lv">Lv.{{ lv }}</option>
                  </select>
                  <button class="btn btn-primary" :disabled="levelSaving" @click="saveLevel">
                    <svg class="ui-svg ui-spin" v-if="levelSaving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
                    {{ levelSaving ? '保存中…' : '保存' }}
                  </button>
                </div>
              </div>
              <span class="level-hint">统一写入该用户全部可用站点；段位、经验条、排行榜自动同步，经验按等级自动推算。</span>
            </div>
          </div>

          <!-- 基本信息 -->
          <div class="d-section">
            <p class="d-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-id-card"/></svg>基本信息</p>
            <div class="d-kv">
              <span class="d-k">注册邮箱</span><span class="d-v">{{ detail.data.email || '—' }}</span>
              <span class="d-k">注册时间</span><span class="d-v">{{ formatDate(detail.data.createdAt) || '—' }}</span>
              <span class="d-k">最近学习</span><span class="d-v">{{ detail.data.stats?.lastStudyDate || '从未学习' }}</span>
              <span class="d-k">学习天数</span><span class="d-v">{{ detail.data.stats?.totalDays ?? 0 }} 天</span>
              <span class="d-k">可用站点</span>
              <span class="d-v">
                <span v-if="detail.data.role === '管理员'">全部站点</span>
                <template v-else>
                  <span v-for="s in detail.data.allowedSites || []" :key="s" class="tag tag-gray" style="margin-right: 4px">{{ siteName(s) }}</span>
                </template>
              </span>
            </div>
          </div>

          <!-- 各站点学习进度（多站点口径，逐站点聚合） -->
          <div class="d-section">
            <p class="d-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg>各站点学习进度</p>
            <div v-if="(detail.data.sites || []).length" class="d-sites">
              <div v-for="s in detail.data.sites" :key="s.key" class="d-site">
                <div class="d-site-head">
                  <span class="d-site-name">{{ s.name }}</span>
                  <span class="d-site-rate">{{ s.completionRate }}%</span>
                </div>
                <div class="progress-bar" :style="{ width: (s.completionRate || 0) + '%' }"></div>
                <div class="d-site-meta">
                  <span>已完成 {{ s.completedSections }} / {{ s.totalSections }} 节</span>
                  <span>{{ s.totalStudyTime }}h</span>
                  <span>Lv.{{ s.level }}/{{ s.exp }} 经验</span>
                  <span>连续 {{ s.streak }} 天</span>
                  <span v-if="s.lastStudyDate">{{ s.lastStudyDate }}</span>
                </div>
              </div>
            </div>
            <p v-else class="d-none">暂无站点学习数据</p>
          </div>

          <!-- 徽章 -->
          <div class="d-section">
            <p class="d-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-medal"/></svg>获得徽章（{{ (detail.data.badges || []).length }}）</p>
            <div v-if="(detail.data.badges || []).length" class="d-badges">
              <span v-for="(b, i) in detail.data.badges" :key="i" class="d-badge">{{ badgeName(b) }}</span>
            </div>
            <p v-else class="d-none">还没有获得徽章</p>
          </div>

          <!-- 最近活动 -->
          <div class="d-section">
            <p class="d-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg>最近学习</p>
            <ul v-if="(detail.data.recentActivity || []).length" class="d-activity">
              <li v-for="(a, i) in detail.data.recentActivity" :key="i">
                <span class="d-act-sec">{{ a.section }}</span>
                <span class="d-act-time">{{ a.time }} 分钟</span>
              </li>
            </ul>
            <p v-else class="d-none">暂无学习记录</p>
          </div>

          <div class="d-actions">
            <button class="btn btn-secondary" @click="openEdit(detail.raw)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg>编辑资料</button>
            <button class="btn btn-orange" @click="openResetPw(detail.raw)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-key"/></svg>重置密码</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, watch } from 'vue';
import http, { toast, confirmDialog } from './api.js';
import { LEVEL_CAP } from '@/hud/levels.js';

const SITE_NAMES = { grammar: '英语语法', clang: 'C语言' };
const SITE_META = {
  grammar: { icon: 'spell-check', themeColor: '#b4812a' },
  clang: { icon: 'code', themeColor: '#2563eb' },
};
const BADGE_NAMES = {
  first_study: '初出茅庐', streak_3: '三日之约', streak_7: '七日不辍', streak_30: '三十而立',
  first_badge: '第一枚徽章', chapter_master: '章节大师', quiz_master: '答题高手',
  early_bird: '早起的鸟儿', night_owl: '夜猫子', perfect_day: '完美一天',
};
const badgeName = (b) => BADGE_NAMES[b] || b;

/** 归一化站点列表：兼容后台统一接口 `/admin/sites` 返回的 {key,name,theme} 与旧 {siteName,themeColor,icon}
 * 站点选择 chip 依赖 siteName/themeColor/icon，必须在此补齐，否则 chip 文字空白不可读。 */
function normalizeSites(raw) {
  return (raw || []).map((s) => ({
    key: s.key,
    siteName: s.siteName || s.name || SITE_NAMES[s.key] || s.key,
    themeColor: s.themeColor || s.theme?.accent || SITE_META[s.key]?.themeColor || '#2563eb',
    icon: s.icon || SITE_META[s.key]?.icon || 'book',
  }));
}

/* ---------- 列表状态 ---------- */
const loading = ref(true);
const users = ref([]);
const sites = ref([]); // 站点列表（用于 allowedSites 多选）
const search = ref('');
const roleFilter = ref('');
const siteFilter = ref(''); // 从站点管理页跳转过来时按站点 key 筛选授权用户
const sortKey = ref('createdAt');
const sortDir = ref(-1);
const page = ref(1);
const pageSize = 12;

/** 站点 key → 展示名：优先用后台实时站点表，回退内置名 */
const siteName = (k) => (sites.value.find(s => s.key === k) || {}).siteName || SITE_NAMES[k] || k;

/* ---------- 列表内一键开通/取消站点 ---------- */
const togglingSite = ref(''); // 正在提交的用户名，防连点

function isSiteOn(u, key) {
  return Array.isArray(u.allowedSites) && u.allowedSites.includes(key);
}

/** 直接在列表里切换某用户的某站点权限：点一下即保存，不用进编辑弹窗 */
async function toggleSite(u, key) {
  if (u.role === '管理员') return; // 管理员恒为全部站点
  if (togglingSite.value) return;
  const cur = Array.isArray(u.allowedSites) ? [...u.allowedSites] : [];
  const has = cur.includes(key);
  const next = has ? cur.filter(k => k !== key) : [...cur, key];
  if (!next.length) return toast('至少要保留一个可访问站点', 'error');

  togglingSite.value = u.username;
  try {
    await http(`/api/admin/users/${encodeURIComponent(u.username)}`, {
      method: 'PUT',
      body: { allowedSites: next },
    });
    u.allowedSites = next; // 局部更新，不整页刷新
    toast(has ? `已取消「${siteName(key)}」权限` : `已开通「${siteName(key)}」权限`);
  } catch (e) {
    toast(e.message || '操作失败', 'error');
  }
  togglingSite.value = '';
}

async function load() {
  loading.value = true;
  try {
    const [usersData, sitesData] = await Promise.all([
      http('/api/admin/users').catch(() => ({ users: [] })),
      http('/api/admin/sites').catch(() => ({ sites: [] })),
    ]);
    sites.value = normalizeSites(sitesData.sites || []);
    // 兜底：接口无站点时，仍能让管理员编辑（用内置站点元数据补齐）
    if (!sites.value.length) {
      sites.value = Object.entries(SITE_NAMES).map(([k, n]) => ({
        key: k, siteName: n,
        icon: SITE_META[k]?.icon || 'book',
        themeColor: SITE_META[k]?.themeColor || '#2563eb',
      }));
    }
    // allowedSites 为空时服务端会兜底成第一个站点，列表按"实际生效值"显示，避免误判成全部关闭
    const fallbackKey = sites.value.length ? sites.value[0].key : '';
    users.value = (usersData.users || []).map((u) => ({
      ...u,
      allowedSites: (Array.isArray(u.allowedSites) && u.allowedSites.length)
        ? u.allowedSites
        : (u.role === '管理员' || !fallbackKey ? [] : [fallbackKey]),
    }));
  } catch (e) { /* 401 已全局处理 */ }
  loading.value = false;
}

const filteredUsers = computed(() => {
  let list = users.value;
  if (search.value) {
    const k = search.value.toLowerCase();
    list = list.filter(u => u.username.toLowerCase().includes(k) || (u.displayName || '').toLowerCase().includes(k) || (u.email || '').toLowerCase().includes(k));
  }
  if (roleFilter.value) list = list.filter(u => u.role === roleFilter.value);
  if (siteFilter.value) {
    list = list.filter(u => u.role === '管理员' || (Array.isArray(u.allowedSites) && u.allowedSites.includes(siteFilter.value)));
  }
  const key = sortKey.value, dir = sortDir.value;
  return [...list].sort((a, b) => {
    const va = a[key] || '', vb = b[key] || '';
    return va < vb ? -dir : va > vb ? dir : 0;
  });
});

const totalPages = computed(() => Math.ceil(filteredUsers.value.length / pageSize) || 0);
const pagedUsers = computed(() => filteredUsers.value.slice((page.value - 1) * pageSize, page.value * pageSize));
watch([search, roleFilter, siteFilter], () => { page.value = 1; });

// 消费从「站点管理→授权用户」跳转带来的站点筛选（一次性）
try {
  const preset = sessionStorage.getItem('admin.users.siteFilter');
  if (preset) {
    siteFilter.value = preset;
    sessionStorage.removeItem('admin.users.siteFilter');
  }
} catch (_) {}

const adminCount = computed(() => users.value.filter(u => u.role === '管理员').length);

function sortBy(key) {
  if (sortKey.value === key) sortDir.value = -sortDir.value;
  else { sortKey.value = key; sortDir.value = -1; }
}
function sortIcon(key) {
  if (sortKey.value !== key) return '⇅';
  return sortDir.value === 1 ? '↑' : '↓';
}
function sortCls(key) {
  return sortKey.value === key ? (sortDir.value === 1 ? 'sort-asc' : 'sort-desc') : '';
}
function formatDate(s) {
  if (!s) return '—';
  return String(s).slice(0, 10);
}

/* ---------- 新建 / 编辑 ---------- */
const formModal = reactive({
  show: false, mode: 'create',
  username: '', displayName: '', password: '', role: '学习者',
  allowedSites: [],
  saving: false,
});

function openCreate() {
  Object.assign(formModal, {
    show: true, mode: 'create',
    username: '', displayName: '', password: '', role: '学习者',
    allowedSites: sites.value.length ? [sites.value[0].key] : [], // 默认选第一个
    saving: false,
  });
}
function openEdit(u) {
  Object.assign(formModal, {
    show: true, mode: 'edit',
    username: u.username, displayName: u.displayName, password: '', role: u.role,
    allowedSites: Array.isArray(u.allowedSites) ? [...u.allowedSites] : [],
    saving: false,
  });
  if (detail.show) detail.show = false;
}
function closeForm() { formModal.show = false; }

function toggleAllowedSite(key) {
  const idx = formModal.allowedSites.indexOf(key);
  if (idx >= 0) formModal.allowedSites.splice(idx, 1);
  else formModal.allowedSites.push(key);
}

async function saveForm() {
  if (!formModal.username) return toast('请输入用户名', 'error');
  if (formModal.mode === 'create' && (!formModal.password || formModal.password.length < 6)) {
    return toast('初始密码至少 6 位', 'error');
  }
  if (!formModal.allowedSites.length) return toast('请至少选择一个可访问站点', 'error');
  formModal.saving = true;
  try {
    const payload = {
      displayName: formModal.displayName,
      role: formModal.role,
      allowedSites: formModal.allowedSites,
    };
    if (formModal.mode === 'create') {
      await http('/api/admin/users', {
        method: 'POST',
        body: { username: formModal.username, password: formModal.password, ...payload },
      });
      toast('用户创建成功');
    } else {
      await http(`/api/admin/users/${encodeURIComponent(formModal.username)}`, {
        method: 'PUT', body: payload,
      });
      toast('用户信息已更新');
    }
    formModal.show = false;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  formModal.saving = false;
}

/* ---------- 重置密码 ---------- */
const pwModal = reactive({ show: false, username: '', newPassword: '', saving: false });

function openResetPw(u) {
  Object.assign(pwModal, { show: true, username: u.username, newPassword: '', saving: false });
  if (detail.show) detail.show = false;
}

async function saveResetPw() {
  if (!pwModal.newPassword || pwModal.newPassword.length < 6) return toast('新密码至少 6 位', 'error');
  pwModal.saving = true;
  try {
    await http(`/api/admin/users/${encodeURIComponent(pwModal.username)}/reset-password`, { method: 'POST', body: { newPassword: pwModal.newPassword } });
    toast('密码已重置');
    pwModal.show = false;
  } catch (e) {
    toast(e.message, 'error');
  }
  pwModal.saving = false;
}

/* ---------- 注册设置（邀请码 / 邮箱验证码） ---------- */
const inviteModal = reactive({ show: false, enabled: true, code: '', saving: false });

async function openInvite() {
  inviteModal.show = true;
  try {
    const r = await http('/api/admin/invite');
    inviteModal.enabled = !!r.enabled;
    inviteModal.code = r.code || '';
  } catch (e) {
    toast(e.message, 'error');
  }
}

/** 生成新码但不落盘：换完要点保存才生效，避免误点把已经发出去的码换掉 */
async function regenInvite() {
  try {
    const r = await http('/api/admin/invite/generate', { method: 'POST', body: {} });
    inviteModal.code = r.code || '';
    toast('已生成新邀请码，记得点保存');
  } catch (e) {
    toast(e.message, 'error');
  }
}

function copyInvite() {
  const text = inviteModal.code;
  if (!text) return;
  const done = () => toast('邀请码已复制');
  const fail = () => toast('复制失败，请手动选中复制', 'error');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, fail);
  } else {
    fail();
  }
}

async function saveInvite() {
  const code = String(inviteModal.code || '').trim();
  if (inviteModal.enabled && !/^[A-Za-z0-9]{6,32}$/.test(code)) {
    return toast('邀请码需为 6-32 位字母或数字', 'error');
  }
  inviteModal.saving = true;
  try {
    const r = await http('/api/admin/invite', {
      method: 'PUT',
      body: { enabled: inviteModal.enabled, code: code.toUpperCase() },
    });
    inviteModal.enabled = !!r.enabled;
    inviteModal.code = r.code || code;
    toast('注册设置已保存');
    inviteModal.show = false;
  } catch (e) {
    toast(e.message, 'error');
  }
  inviteModal.saving = false;
}

/* ---------- 删除 ---------- */
async function removeUser(u) {
  const ok = await confirmDialog({
    title: '删除用户',
    message: `确定删除用户「${u.displayName || u.username}」吗？其全部学习数据将一并删除，且无法恢复。`,
    danger: true,
    requireText: u.username,
  });
  if (!ok) return;
  try {
    await http(`/api/admin/users/${encodeURIComponent(u.username)}`, { method: 'DELETE' });
    toast('用户已删除');
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ---------- 详情抽屉 ---------- */
const detail = reactive({ show: false, loading: false, data: {}, raw: null });
const levelDraft = ref(1);       // 待调整的目标等级（详抽屉内）
const levelSaving = ref(false);  // 等级保存中

async function saveLevel() {
  const lv = Number(levelDraft.value) || 0;
  if (lv < 1 || lv > LEVEL_CAP) return toast(`等级需为 1-${LEVEL_CAP}`, 'error');
  if (!detail.raw?.username) return;
  levelSaving.value = true;
  try {
    await http(`/api/admin/users/${encodeURIComponent(detail.raw.username)}/level`, {
      method: 'PUT',
      body: { level: lv },
    });
    toast('等级已更新并自动同步');
    // 刷新详情与列表：re-open 一次详情以重载聚合等级
    detail.show = false;
    load();
    openDetail(detail.raw.username);
  } catch (e) {
    toast(e.message || '调整失败', 'error');
  }
  levelSaving.value = false;
}

async function openDetail(username) {
  detail.show = true;
  detail.loading = true;
  detail.raw = users.value.find(u => u.username === username) || { username };
  try {
    const data = await http(`/api/admin/users/${encodeURIComponent(username)}/detail`);
    detail.data = data.detail;
    levelDraft.value = data.detail?.stats?.level ?? 1; // 打开抽屉即对齐当前等级
  } catch (e) {
    toast(e.message, 'error');
  }
  detail.loading = false;
}
function closeDetail() { detail.show = false; }

load();
defineExpose({ load });
</script>

<style scoped>
.users-view { display: flex; flex-direction: column; }

.table-count { font-size: 12px; color: var(--muted); }

.u-cell { display: flex; align-items: center; gap: 9px; }
.u-avatar {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 800;
  color: var(--teal-dark);
  background: var(--teal-light);
  flex-shrink: 0;
  overflow: hidden;
}
.u-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
.u-name { font-weight: 700; }
.u-date { color: var(--muted); font-size: 12.5px; }
.u-email { color: var(--muted); font-size: 12.5px; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.u-sites { display: flex; gap: 4px; flex-wrap: wrap; }
.u-none { color: var(--muted); font-size: 12px; }
.th-tip { display: block; font-style: normal; font-size: 11px; font-weight: 400; color: var(--muted); margin-top: 2px; }

/* 列表内一键开通/取消站点：未开通为浅描边，已开通为实心 */
.site-toggle {
  border: 1px dashed var(--line);
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  line-height: 1;
  padding: 4px 9px;
  border-radius: 999px;
  cursor: pointer;
  transition: background .15s, border-color .15s, color .15s;
  white-space: nowrap;
}
.site-toggle:hover { border-color: var(--accent, #2563eb); color: var(--accent, #2563eb); }
.site-toggle.on {
  border-style: solid;
  border-color: var(--accent, #2563eb);
  background: color-mix(in srgb, var(--accent, #2563eb) 12%, transparent);
  color: var(--accent, #2563eb);
  font-weight: 600;
}
.site-toggle.on::before { content: '✓'; margin-right: 4px; font-size: 11px; }
.site-toggle.busy { opacity: .5; cursor: wait; }
.site-toggle:disabled { cursor: wait; }

/* 注册设置：顶部按钮组 + 邀请码输入行 */
.page-head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.switch-row { display: flex; align-items: center; gap: 8px; font-size: 13.5px; cursor: pointer; }
.switch-row input { width: 16px; height: 16px; accent-color: #2563eb; cursor: pointer; }
.invite-code-row { display: flex; gap: 8px; align-items: center; }
.invite-code-row .input { flex: 1 1 auto; min-width: 0; }
.invite-code-row .btn { flex: 0 0 auto; white-space: nowrap; }

/* ---- 站点多选 Chips ---- */
.chip-group { display: flex; gap: 8px; flex-wrap: wrap; }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px 6px 6px;
  border: 1.5px solid var(--line-soft);
  border-radius: 999px;
  cursor: pointer;
  background: #fff;
  transition: all 150ms ease;
  user-select: none;
  margin-bottom: 4px;
}
.chip:hover { border-color: var(--teal); background: var(--teal-light); }
.chip.active {
  border-color: var(--teal);
  background: rgba(33, 107, 87, 0.08);
  box-shadow: 0 0 0 2px rgba(33, 107, 87, 0.12);
}
.chip-ico {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
}
.chip-name { font-size: 12.5px; font-weight: 600; color: var(--ink); }
.chip-check {
  font-size: 11px;
  color: var(--teal);
  margin-left: 2px;
}

.row-actions { display: inline-flex; gap: 2px; }
.row-actions .btn-link.danger { color: var(--red); }
.row-actions .btn-link.danger:hover { background: var(--red-light); }
.row-actions .btn-link:disabled,
.row-actions .btn-link.danger:disabled {
  color: #b6bcc6;
  cursor: not-allowed;
  background: transparent;
  opacity: 0.7;
}

/* ---- 详情抽屉 ---- */
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(28, 33, 48, 0.45);
  backdrop-filter: blur(3px);
  display: flex;
  justify-content: flex-end;
  animation: fadeIn 180ms ease;
}
.drawer {
  width: 100%;
  max-width: 420px;
  height: 100%;
  background: #fff;
  box-shadow: -18px 0 60px rgba(28, 33, 48, 0.25);
  display: flex;
  flex-direction: column;
  animation: slideIn 260ms cubic-bezier(0.3, 1, 0.4, 1);
}
@keyframes slideIn { from { transform: translateX(60px); opacity: 0; } to { transform: none; opacity: 1; } }

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 22px;
  border-bottom: 1px solid var(--line-soft);
  background: #fff;
}
.drawer-user { display: flex; align-items: center; gap: 13px; }
.drawer-avatar {
  width: 52px;
  height: 52px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  font-size: 22px;
  font-weight: 800;
  color: var(--teal-dark);
  background: var(--teal-light);
  border: 1px solid var(--line-soft);
}
.drawer-head h3 { font-family: var(--font-serif); font-size: 19px; margin: 0 0 2px; }
.drawer-sub { font-size: 12px; color: var(--muted); }

.drawer-body { flex: 1; overflow-y: auto; padding: 20px 22px 28px; }

.d-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 16px;
}
.d-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 12px 4px;
  border-radius: 11px;
  background: var(--bg);
  border: 1px solid var(--line-soft);
}
.d-stat-val { font-size: 15px; font-weight: 800; color: var(--teal-dark); letter-spacing: -0.02em; }
.d-stat-label { font-size: 10px; color: var(--muted); }

.d-progress { margin-bottom: 20px; }
.d-progress-line { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-bottom: 7px; }

.d-section { margin-bottom: 20px; }
.d-section-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 800;
  color: var(--ink);
  margin: 0 0 10px;
}.d-section-title .ui-svg { color: var(--teal); font-size: 11.5px; }

.d-kv {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 9px 14px;
  font-size: 12.5px;
}
.d-k { color: var(--muted); }
.d-v { font-weight: 600; }

.d-badges { display: flex; flex-wrap: wrap; gap: 6px; }
.d-sites { display: flex; flex-direction: column; gap: 10px; }
.d-site {
  border: 1px solid var(--border, #ececf1);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--panel, #fff);
}
.d-site-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.d-site-name { font-weight: 700; font-size: 13px; }
.d-site-rate { font-weight: 800; color: var(--teal, #14b8a6); font-size: 13px; }
.d-site-meta {
  display: flex; flex-wrap: wrap; gap: 4px 12px;
  margin-top: 7px; font-size: 11.5px; color: var(--muted, #888);
}
.d-badge {
  padding: 5px 11px;
  border-radius: 99px;
  font-size: 11.5px;
  font-weight: 700;
  background: rgba(242, 201, 76, 0.16);
  color: #9a7b16;
}
.d-none { font-size: 12.5px; color: var(--muted); }

.d-activity { list-style: none; display: flex; flex-direction: column; }
.d-activity li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 9px 2px;
  border-bottom: 1px solid var(--line-soft);
  font-size: 12.5px;
}
.d-activity li:last-child { border-bottom: none; }
.d-act-sec { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.d-act-time { color: var(--teal); font-weight: 700; flex-shrink: 0; }

.d-actions { display: flex; gap: 10px; margin-top: 8px; }
.d-actions .btn { flex: 1; justify-content: center; }

.level-edit { border: 1px solid var(--border, #ececf1); border-radius: 10px; padding: 12px; background: var(--panel, #fff); }
.level-edit-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.level-current { font-weight: 800; font-size: 13px; color: var(--ink, #222); }
.level-input-wrap { display: inline-flex; align-items: center; gap: 8px; }
.level-hint { display: block; margin-top: 9px; font-size: 11.5px; color: var(--muted, #888); line-height: 1.5; }

@media (max-width: 768px) {
  .d-stats { grid-template-columns: repeat(2, 1fr); }
}
</style>
