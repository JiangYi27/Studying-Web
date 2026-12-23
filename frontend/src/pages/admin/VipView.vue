<template>
  <div class="vip-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Membership</span>
        <h1>会员管理</h1>
        <p>VIP 是「授予制」（无支付）。总闸一关 = <b>全站免费</b>（所有权益对所有人开放），授予记录保留，重开即恢复按授予判定。</p>
      </div>
      <button class="btn btn-secondary" @click="grantSelf">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-user-shield"/></svg>给自己开 VIP
      </button>
    </div>

    <div v-if="loading" class="panel"><div class="panel-body">
      <div class="skeleton" style="height: 120px"></div>
    </div></div>

    <template v-else>
      <div class="panel vip-gate" :class="{ off: !config.enabled }">
        <div class="panel-body vip-gate-body">
          <div>
            <div class="vip-gate-title">
              全站 VIP 总闸
              <span class="tag" :class="config.enabled ? 'tag-green' : 'tag-gray'">
                {{ config.enabled ? '已开启' : '已关闭' }}
              </span>
            </div>
            <p class="vip-gate-desc">
              {{ config.enabled
                ? 'VIP 权益按授予生效：只有管理员和被授予的账号能用，其余人是普通档。'
                : '全站免费中：翻译课程、拓展全文、收藏、高亮、外观自定义全部对所有人开放，不需要授予。授予记录未删除，重新开启总闸即恢复按授予判定。' }}
            </p>
          </div>
          <button
            class="vip-switch" :class="{ on: config.enabled }" :disabled="switching"
            :aria-pressed="config.enabled" @click="toggleGate"
          ><span class="vip-switch-knob"></span></button>
        </div>
      </div>

      <div class="vip-grid">
        <div class="panel">
          <div class="panel-body">
            <h3 class="vip-h3">权益开关
              <em v-if="!config.enabled" class="vip-h3-note">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg>总闸已关闭，以下开关当前不生效
              </em>
            </h3>
            <div class="vip-benefits">
              <div v-for="b in config.benefitDefs" :key="b.key" class="vip-benefit">
                <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(b.icon)"/></svg>
                <div class="vip-benefit-text">
                  <span class="vip-benefit-name">{{ b.label }}</span>
                  <span class="vip-benefit-desc">{{ b.desc }}</span>
                </div>
                <button
                  class="vip-switch vip-switch-sm"
                  :class="{ on: config.benefits[b.key], muted: !config.enabled }"
                  :disabled="!config.enabled || switching"
                  :aria-pressed="!!config.benefits[b.key]"
                  :title="!config.enabled ? '总闸关闭时不生效，开启总闸后才能调整' : (config.benefits[b.key] ? '点击停用这条权益' : '点击启用这条权益')"
                  @click="toggleBenefit(b.key)"
                ><span class="vip-switch-knob"></span></button>
              </div>
            </div>
            <p class="vip-hint">
              关掉某条权益 = 该权益<b>全站停用</b>（含管理员，用来验证下线效果）；
              上方总闸是"关掉会员功能" —— 关掉后<b>所有人都能用</b>，不再需要授予。
            </p>
          </div>
        </div>

        <div class="panel">
          <div class="panel-body">
            <h3 class="vip-h3">数值口径</h3>
            <div class="vip-levels">
              <div class="vip-level-row"><span>每日经验上限 · 普通</span><b>{{ config.levels.normal }}</b></div>
              <div class="vip-level-row"><span>每日经验上限 · VIP</span><b>{{ config.levels.vip }}</b></div>
              <div class="vip-level-row"><span>每日经验上限 · 管理员</span><b>{{ config.levels.admin }}</b></div>
              <div class="vip-level-row"><span>默认有效期</span><b>{{ config.defaultDays }} 天</b></div>
            </div>
            <p class="vip-hint">数值口径改 <code>config/vip.json</code>；此处只读展示，避免误改。</p>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-body">
          <h3 class="vip-h3">拓展知识 · 普通档每篇试读比例</h3>
          <div class="vip-grant" style="align-items:center">
            <input
              v-model.number="ratioPercent" class="vip-input vip-days" type="number"
              min="0" max="100" step="5" style="max-width:110px"
            />
            <span style="font-size:13px; color:var(--text-2)">% （0 = 完全不给看，100 = 全站放开）</span>
            <button class="btn btn-primary" :disabled="savingRatio" @click="saveRatio">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>保存
            </button>
          </div>
          <p class="vip-hint">
            普通档每篇只能读到正文的前这个比例，其余遮罩提示升级；VIP / 管理员看全文。
            <b>总闸关闭时此比例无效</b>（全站免费）。改完立即生效。
            <br><span style="color:var(--text-2)">旧版"按分类勾选"的开关已于 2026-10-10 停用，现已移除该面板。</span>
          </p>
        </div>
      </div>

      <div class="panel">
        <div class="panel-body">
          <h3 class="vip-h3">授予 VIP</h3>
          <div class="vip-grant">
            <input v-model.trim="form.username" class="vip-input" placeholder="用户名（如 ADMIN）" @keyup.enter="doGrant" />
            <input v-model.number="form.days" class="vip-input vip-days" type="number" min="1" :disabled="form.permanent" placeholder="天数" />
            <input v-model.trim="form.note" class="vip-input vip-note" maxlength="200" placeholder="备注（可选，如「内测用户」）" @keyup.enter="doGrant" />
            <label class="vip-perm"><input type="checkbox" v-model="form.permanent" />永久</label>
            <button class="btn btn-primary" :disabled="granting" @click="doGrant">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg>授予
            </button>
          </div>
          <p class="vip-hint">
            对已有会员再次授予 = <b>续期</b>（在原到期日上顺延，不会新增一条）；已是永久的保持永久。
          </p>
        </div>
      </div>

      <div class="panel">
        <div class="panel-body">
          <h3 class="vip-h3">批量授予</h3>
          <textarea
            v-model.trim="batch.text" class="vip-textarea" rows="3"
            placeholder="粘贴用户名，逗号 / 空格 / 换行分隔都行（一次最多 100 个）"
          ></textarea>
          <div class="vip-grant vip-grant-batch">
            <input v-model.number="batch.days" class="vip-input vip-days" type="number" min="1" :disabled="batch.permanent" placeholder="天数" />
            <input v-model.trim="batch.note" class="vip-input vip-note" maxlength="200" placeholder="备注（可选）" />
            <label class="vip-perm"><input type="checkbox" v-model="batch.permanent" />永久</label>
            <button class="btn btn-secondary" :disabled="batching" @click="doBatch">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-users"/></svg>批量授予
            </button>
          </div>
          <p class="vip-hint">
            任一用户名不存在会<b>整批拒绝</b>（不部分执行），先把账号建好再来。
          </p>
        </div>
      </div>

      <div class="panel">
        <div class="panel-body">
          <h3 class="vip-h3">生效中的会员 <span class="tag tag-gray">{{ members.length }}</span></h3>
          <p v-if="!config.enabled" class="vip-hint">
            <b>总闸已关闭</b>：下面这些授予记录当前<b>不产生任何差别</b>（所有人都已按免费开放），
            重新开启总闸后才会恢复按授予判定。
          </p>
          <div class="vip-table-wrap">
            <table class="vip-table">
              <thead>
                <tr><th>账号</th><th>昵称</th><th>到期</th><th>剩余</th><th>来源</th><th>备注</th><th></th></tr>
              </thead>
              <tbody>
                <tr v-for="m in members" :key="m.id">
                  <td class="vip-user">{{ m.username }}</td>
                  <td>{{ m.displayName }}</td>
                  <td>{{ m.permanent ? '永久' : fmt(m.expiresAt) }}</td>
                  <td>
                    <span v-if="m.permanent" class="tag tag-gray">—</span>
                    <span v-else class="tag" :class="leftTag(m.expiresAt)">{{ leftText(m.expiresAt) }}</span>
                  </td>
                  <td><span class="tag tag-gray">{{ m.source }}</span></td>
                  <td class="vip-note-cell">{{ m.note || '—' }}</td>
                  <td class="vip-op">
                    <button class="btn btn-link danger" @click="revoke(m)">
                      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-ban"/></svg>撤销
                    </button>
                  </td>
                </tr>
                <tr v-if="!members.length"><td colspan="7" class="vip-empty">还没有生效中的会员</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-body">
          <button class="vip-h3 vip-h3-btn" @click="showHistory = !showHistory">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(showHistory ? 'chevron-down' : 'chevron-right')"/></svg>
            授予历史 <span class="tag tag-gray">{{ history.length }}</span>
          </button>
          <template v-if="showHistory">
            <p class="vip-hint">
              含已过期与已撤销的记录 —— 撤销只是打标记、<b>不删行</b>，所以历史永远查得到。
            </p>
            <div class="vip-table-wrap">
              <table class="vip-table">
                <thead>
                  <tr><th>账号</th><th>状态</th><th>到期</th><th>操作人</th><th>授予时间</th><th>备注</th></tr>
                </thead>
                <tbody>
                  <tr v-for="h in history" :key="h.id" class="vip-hist-row" :class="{ muted: h.state !== 'active' }">
                    <td class="vip-user">{{ h.username }}</td>
                    <td><span class="tag" :class="stateTag(h.state)">{{ stateText(h.state) }}</span></td>
                    <td>{{ h.permanent ? '永久' : fmt(h.expiresAt) }}</td>
                    <td>{{ h.grantedBy || '—' }}</td>
                    <td>{{ fmtDateTime(h.grantedAt) }}</td>
                    <td class="vip-note-cell">{{ h.note || '—' }}</td>
                  </tr>
                  <tr v-if="!history.length"><td colspan="6" class="vip-empty">还没有任何授予记录</td></tr>
                </tbody>
              </table>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * VIP 会员管理 · 后台
 *
 * 这一页只有两件事：**一键开关整个 VIP** + **给账号授予/撤销 VIP**。
 * ⚠️ 关总闸**不删授予记录** —— 只是让它不生效，重开即恢复（这是产品决定，别改成删数据）。
 * ⚠️ 数值口径（各档经验上限）不在这一页改，避免误改把全站额度调乱。
 */
import { ref, reactive, onMounted } from 'vue';
import { get, put, post, del, toast, confirmDialog } from './api';

const loading = ref(true);
const switching = ref(false);
const granting = ref(false);

const config = reactive({
  enabled: true,
  defaultDays: 30,
  benefits: {},
  // 权益定义由后端注册表下发（label/desc/icon）—— 本页不再硬编码清单
  benefitDefs: [],
  levels: { normal: 200, vip: 400, admin: 400 },
  extensionPreviewRatio: 0.2,
});
const ratioPercent = ref(20);
const savingRatio = ref(false);
const members = ref([]);
const history = ref([]);
const showHistory = ref(false);
const batching = ref(false);
const form = reactive({ username: '', days: 30, permanent: false, note: '' });
const batch = reactive({ text: '', days: 30, permanent: false, note: '' });

function applyConfig(c) {
  if (!c) return;
  config.enabled = !!c.enabled;
  config.defaultDays = c.defaultDays;
  config.benefits = c.benefits || {};
  config.benefitDefs = c.benefitDefs || [];
  config.levels = c.levels || config.levels;
  config.extensionPreviewRatio = typeof c.extensionPreviewRatio === 'number' ? c.extensionPreviewRatio : 0.2;
  ratioPercent.value = Math.round(config.extensionPreviewRatio * 100);
}

/* ---------- 拓展：普通档试读比例 ---------- */
async function saveRatio() {
  const pct = Number(ratioPercent.value);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    toast('比例需在 0~100 之间', 'error');
    return;
  }
  savingRatio.value = true;
  try {
    const d = await put('/api/admin/vip/config', { extensionPreviewRatio: pct / 100 });
    applyConfig(d.config);
    toast('已保存', 'success');
  } catch (e) {
    toast(e.message || '保存失败', 'error');
  } finally {
    savingRatio.value = false;
  }
}

async function load() {
  loading.value = true;
  try {
    const d = await get('/api/admin/vip');
    applyConfig(d.config);
    members.value = d.members || [];
    history.value = d.history || [];
  } catch (e) {
    toast(e.message || '加载失败', 'error');
  } finally {
    loading.value = false;
  }
}

async function toggleGate() {
  switching.value = true;
  try {
    const d = await put('/api/admin/vip/switch', { enabled: !config.enabled });
    applyConfig(d.config);
    toast(d.enabled ? '总闸已开启' : '总闸已关闭（授予记录保留）', d.enabled ? 'success' : 'warning');
  } catch (e) {
    toast(e.message || '操作失败', 'error');
  } finally {
    switching.value = false;
  }
}

async function toggleBenefit(key) {
  const next = { ...config.benefits, [key]: !config.benefits[key] };
  try {
    const d = await put('/api/admin/vip/config', { benefits: next });
    applyConfig(d.config);
    toast('已保存', 'success');
  } catch (e) {
    toast(e.message || '保存失败', 'error');
  }
}

async function doGrant() {
  if (!form.username) return toast('请填用户名', 'warning');
  granting.value = true;
  try {
    await put(`/api/admin/vip/members/${encodeURIComponent(form.username)}`, {
      days: form.permanent ? undefined : (Number(form.days) || undefined),
      permanent: form.permanent,
      note: form.note || '',
    });
    toast(`已授予 ${form.username}`, 'success');
    form.username = '';
    form.note = '';
    await load();
  } catch (e) {
    toast(e.message || '授予失败', 'error');
  } finally {
    granting.value = false;
  }
}

async function doBatch() {
  const names = String(batch.text || '').split(/[\s,，;；\n]+/).filter(Boolean);
  if (!names.length) return toast('请粘贴用户名', 'warning');
  if (names.length > 100) return toast('一次最多 100 个', 'warning');
  batching.value = true;
  try {
    const d = await post('/api/admin/vip/batch', {
      usernames: names,
      days: batch.permanent ? undefined : (Number(batch.days) || undefined),
      permanent: batch.permanent,
      note: batch.note || '',
    });
    toast(`已授予 ${d.granted} 人${d.failed && d.failed.length ? `，${d.failed.length} 个失败` : ''}`, 'success');
    batch.text = '';
    await load();
  } catch (e) {
    toast(e.message || '批量授予失败', 'error');
  } finally {
    batching.value = false;
  }
}

async function grantSelf() {
  try {
    await post('/api/admin/vip/self', {});
    toast('已给自己开 VIP', 'success');
    await load();
  } catch (e) {
    toast(e.message || '操作失败', 'error');
  }
}

async function revoke(m) {
  const okc = await confirmDialog({
    title: '撤销 VIP',
    message: `撤销 ${m.username} 的 VIP？记录会保留，只是不再生效。`,
    danger: true,
  });
  if (!okc) return;
  try {
    await del(`/api/admin/vip/members/${encodeURIComponent(m.username)}`);
    toast('已撤销', 'success');
    await load();
  } catch (e) {
    toast(e.message || '撤销失败', 'error');
  }
}

function parseDate(s) {
  if (!s) return null;
  const d = new Date(String(s).replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}

function fmt(s) {
  const d = parseDate(s);
  if (!d) return '—';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtDateTime(s) {
  const d = parseDate(s);
  if (!d) return '—';
  return `${fmt(s)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 剩余天数（向上取整：不到一天也算 1 天，避免出现"剩 0 天"这种看着像已过期的文案） */
function leftDays(expiresAt) {
  const d = parseDate(expiresAt);
  if (!d) return null;
  return Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86400000));
}
function leftText(expiresAt) {
  const n = leftDays(expiresAt);
  return n === null ? '—' : (n <= 0 ? '今天到期' : `剩 ${n} 天`);
}
function leftTag(expiresAt) {
  const n = leftDays(expiresAt);
  if (n === null) return 'tag-gray';
  if (n <= 3) return 'vip-tag-danger';   // 3 天内：快没了
  if (n <= 7) return 'vip-tag-warn';     // 一周内：提醒
  return 'tag-gray';
}

const STATE_TEXT = { active: '生效中', expired: '已过期', revoked: '已撤销' };
function stateText(s) { return STATE_TEXT[s] || s || '—'; }
function stateTag(s) {
  if (s === 'active') return 'tag-green';
  if (s === 'expired') return 'vip-tag-warn';
  return 'tag-gray';
}

onMounted(load);
defineExpose({ load });
</script>

<style scoped>
.vip-view { display: flex; flex-direction: column; gap: 16px; }
.vip-h3-note {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  font-weight: 400;
  font-style: normal;
  color: #b45309;
}.vip-h3-note .ui-svg { margin-right: 4px; }
.vip-h3-note {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  font-weight: 400;
  font-style: normal;
  color: #b45309;
}.vip-h3-note .ui-svg { margin-right: 4px; }
.vip-h3 { margin: 0 0 12px; font-size: 14px; font-weight: 500; }

.vip-gate-body { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.vip-gate-title { font-size: 15px; font-weight: 500; display: flex; align-items: center; gap: 8px; }
.vip-gate-desc { margin: 6px 0 0; font-size: 13px; color: var(--text-secondary, #6b7280); line-height: 1.6; }
.vip-gate.off { border-color: #f0c98a; }

.vip-switch {
  position: relative; flex: none; width: 46px; height: 26px; border-radius: 999px;
  border: 1px solid #d5d2c8; background: #e5e2d9; cursor: pointer; padding: 0;
  transition: background .18s ease, border-color .18s ease;
}
.vip-switch.on { background: #4338ca; border-color: #4338ca; }
.vip-switch:disabled { opacity: .6; cursor: default; }
/* 总闸关闭时，权益开关一律走灰态：只加 opacity 的话蓝色底还在，
   看起来像「开着」，和「当前不生效」的提示互相打脸。 */
.vip-switch.muted,
.vip-switch.muted.on { background: #cbd5e1; border-color: #cbd5e1; opacity: .8; }
.vip-switch.muted .vip-switch-knob { background: #f8fafc; box-shadow: none; }
/* 总闸关闭时，权益开关一律走灰态：只加 opacity 的话蓝色底还在，
   看起来像「开着」，和「当前不生效」的提示互相打脸。 */
.vip-switch.muted,
.vip-switch.muted.on { background: #cbd5e1; border-color: #cbd5e1; opacity: .8; }
.vip-switch.muted .vip-switch-knob { background: #f8fafc; box-shadow: none; }
.vip-switch-knob {
  position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%;
  background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.25); transition: left .18s ease;
}
.vip-switch.on .vip-switch-knob { left: 22px; }
.vip-switch-sm { width: 38px; height: 22px; }
.vip-switch-sm .vip-switch-knob { width: 16px; height: 16px; }
.vip-switch-sm.on .vip-switch-knob { left: 18px; }

.vip-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; }
@media (max-width: 720px) { .vip-grid { grid-template-columns: 1fr; } }

.vip-benefits { display: flex; flex-direction: column; gap: 4px; }
.vip-benefit { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid #f0eee6; }
.vip-benefit:first-child { border-top: none; }.vip-benefit > .ui-svg { width: 18px; text-align: center; color: #4338ca; }
.vip-benefit-text { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.vip-benefit-name { font-size: 13px; }
.vip-benefit-desc { font-size: 12px; color: var(--text-secondary, #6b7280); }

.vip-levels { display: flex; flex-direction: column; gap: 8px; }.vip-level-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
.vip-level-row b { font-weight: 500; color: #4338ca; }
.vip-hint { margin: 12px 0 0; font-size: 12px; color: var(--text-secondary, #6b7280); line-height: 1.6; }
.vip-hint code { background: #f1efe8; padding: 1px 5px; border-radius: 4px; }

.vip-cats { display: flex; flex-wrap: wrap; gap: 10px 18px; }
.vip-cat { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
.vip-cat input { width: 15px; height: 15px; accent-color: #4338ca; }

.vip-grant { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.vip-grant-batch { margin-top: 10px; }
.vip-input {
  height: 34px; padding: 0 10px; border: 1px solid #d5d2c8; border-radius: 8px;
  font-size: 13px; background: #fff; outline: none;
}
.vip-input:focus { border-color: #4338ca; }
.vip-days { width: 96px; }
.vip-note { flex: 1; min-width: 180px; max-width: 320px; }
.vip-textarea {
  width: 100%; padding: 8px 10px; border: 1px solid #d5d2c8; border-radius: 8px;
  font-size: 13px; background: #fff; outline: none; resize: vertical;
  font-family: inherit; line-height: 1.6;
}
.vip-textarea:focus { border-color: #4338ca; }
.vip-perm { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary, #6b7280); }

.vip-h3-btn {
  display: flex; align-items: center; gap: 8px; width: 100%;
  background: none; border: none; padding: 0; cursor: pointer;
  font: inherit; color: inherit; text-align: left;
}
.vip-tag-warn { background: #fdf3e3; color: #a15c07; }
.vip-tag-danger { background: #fdeaea; color: #b42318; }
.vip-note-cell { max-width: 220px; color: var(--text-secondary, #6b7280); }
.vip-hist-row.muted { color: var(--text-secondary, #6b7280); }

.vip-table-wrap { overflow-x: auto; }
.vip-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.vip-table th { text-align: left; font-weight: 500; color: var(--text-secondary, #6b7280); padding: 8px 10px; border-bottom: 1px solid #e8e5dc; }
.vip-table td { padding: 10px; border-bottom: 1px solid #f0eee6; }
.vip-user { font-weight: 500; }
.vip-op { text-align: right; }
.vip-empty { text-align: center; color: var(--text-secondary, #6b7280); padding: 24px 0; }
</style>
