<template>
  <div class="cg-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Content Guard</span>
        <h1>内容安全检查</h1>
        <p>词表状态、真实命中记录、在线试跑</p>
      </div>
      <button class="btn btn-primary" :disabled="loading" @click="reloadAll">
        <svg class="ui-svg" :class="{ 'ui-spin': loading }" aria-hidden="true"><use :href="iconHref(loading ? 'circle-notch' : 'rotate')"/></svg>
        {{ loading ? '读取中…' : '刷新' }}
      </button>
    </div>

    <!-- 观察模式：这是全页最重要的一条状态，必须一眼看到 -->
    <div v-if="observing.length" class="cg-banner">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-eye"/></svg>
      <div>
        <b>当前是「只观察、不拦截」模式</b>（{{ observeText }}）
        <p>
          命中的内容会被记下来，但<strong>不会</strong>拦截用户、也<strong>不会</strong>打码。
          先这么跑一两周，看真实命中里有多少是误伤，再决定收紧。
        </p>
      </div>
    </div>

    <!-- 统计卡 -->
    <div class="cg-cards">
      <div class="cg-card">
        <svg class="ui-svg" style="color: var(--teal)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-ul"/></svg>
        <div><b>{{ stats.wordCount || 0 }}</b><span>词表条数</span></div>
      </div>
      <div class="cg-card">
        <svg class="ui-svg" style="color: var(--orange-dark)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-calendar-days"/></svg>
        <div><b>{{ (logDates || []).length }}</b><span>有记录的日期</span></div>
      </div>
      <div class="cg-card">
        <svg class="ui-svg" style="color: var(--red)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crosshairs"/></svg>
        <div><b>{{ latestDayHits || 0 }}</b><span>最近一天命中</span></div>
      </div>
      <div class="cg-card">
        <svg class="ui-svg" style="color: var(--green)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-shield-halved"/></svg>
        <div><b>{{ stats.guard ? '开' : '关' }}</b><span>短词护栏</span></div>
      </div>
    </div>

    <!-- Tab -->
    <div class="cg-tabs">
      <button :class="{ on: tab === 'logs' }" @click="tab = 'logs'">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crosshairs"/></svg> 命中记录
        <em v-if="logs.total">{{ logs.total }}</em>
      </button>
      <button :class="{ on: tab === 'words' }" @click="tab = 'words'; loadWords()">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-ul"/></svg> 词表
        <em v-if="stats.wordCount">{{ stats.wordCount }}</em>
      </button>
    </div>

    <!-- ================= 命中记录 ================= -->
    <div v-show="tab === 'logs'" class="panel">
      <div class="panel-header">
        <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crosshairs"/></svg>真实命中</div>
        <div class="panel-tools">
          <select v-if="(logDates || []).length" v-model="logDate" class="select" @change="loadLogs(1)">
            <option v-for="d in logDates" :key="d" :value="d">{{ d }}</option>
          </select>
          <select v-model="logChannel" class="select" @change="loadLogs(1)">
            <option value="">全部渠道</option>
            <option v-for="c in channels" :key="c" :value="c">{{ c }}</option>
          </select>
        </div>
      </div>

      <!-- 汇总：观察期的核心结论就在这 -->
      <div v-if="logs.total" class="cg-summary">
        <span v-for="(n, c) in (logs.summary || {}).byChannel" :key="c" class="tag tag-teal">
          {{ c }} · {{ n }}
        </span>
        <span class="cg-sum-sep"></span>
        <span v-for="w in ((logs.summary || {}).topWords || []).slice(0, 8)" :key="w[0]" class="tag tag-gray">
          {{ w[0] }} ×{{ w[1] }}
        </span>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>时间</th><th>渠道</th><th>用户</th><th>级别</th>
              <th>动作</th><th>命中</th><th>原文片段</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!logs.rows.length">
              <td colspan="7" class="empty-row">
                这一天还没有命中记录 —— 说明提交的内容都干净，或者还没人到这一步。
              </td>
            </tr>
            <tr v-for="(r, i) in logs.rows" :key="i">
              <td class="cg-nowrap">{{ fmtTime(r.at) }}</td>
              <td><span class="tag tag-gray">{{ r.channel }}</span></td>
              <td>{{ r.username || '—' }}</td>
              <td><span class="tag" :class="levelTag(r.level)">{{ r.level }}</span></td>
              <td>{{ r.action }}</td>
              <!-- 命中项就地处理：观察期的高频动作就是"这条是误伤 → 降级或删掉"。
                   不用翻到词表页去找，两个按钮直接落在命中的词上。 -->
              <td class="cg-hits">
                <span v-for="(h, j) in parseHits(r.hits)" :key="j" class="cg-hit">
                  {{ h.word }}
                  <em>{{ h.category }}</em>
                  <span class="cg-hit-acts">
                    <button
                      class="cg-hit-act" title="降为 log（往后只记录、不拦）"
                      @click="fixHit(h, 'downgrade')"
                    >↓</button>
                    <button
                      class="cg-hit-act" title="从词表删掉这个词"
                      @click="fixHit(h, 'remove')"
                    >×</button>
                  </span>
                </span>
              </td>
              <td class="cg-excerpt">{{ r.excerpt || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="logs.total > logs.size" class="pagination">
        <button class="page-btn" :disabled="logs.page <= 1" @click="loadLogs(logs.page - 1)">上一页</button>
        <span class="page-info">{{ logs.page }} / {{ Math.max(1, Math.ceil(logs.total / logs.size)) }}</span>
        <button class="page-btn" :disabled="logs.page * logs.size >= logs.total" @click="loadLogs(logs.page + 1)">下一页</button>
      </div>
    </div>

    <!-- ================= 词表 ================= -->
    <div v-show="tab === 'words'" class="panel">
      <div class="panel-header">
        <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-ul"/></svg>词表</div>
        <div class="panel-tools">
          <select v-model="wordCategory" class="select" @change="loadWords()">
            <option value="">全部分类</option>
            <option v-for="(c, k) in (stats.categories || {})" :key="k" :value="k">{{ k }}（{{ c }}）</option>
          </select>
          <select v-model="wordLevel" class="select" @change="loadWords()">
            <option value="">全部级别</option>
            <option v-for="lv in LEVELS" :key="lv" :value="lv">{{ lv }}</option>
          </select>
          <input v-model="wordKeyword" class="input" placeholder="搜词…" @keydown.enter="loadWords()" />
          <button class="btn btn-primary btn-sm" @click="addOpen = !addOpen">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(addOpen ? 'xmark' : 'plus')"/></svg>
            {{ addOpen ? '收起' : '添加词条' }}
          </button>
        </div>
      </div>

      <!-- 添加区：单个和批量**共用同一个输入框** —— 一行就是个单个添加，多行就是批量，
           不为了"少点一次"搞两套 UI。 -->
      <div v-if="addOpen" class="cg-addbox">
        <div class="cg-addrow">
          <select v-model="addCategory" class="select">
            <option v-for="(c, k) in (stats.categories || {})" :key="k" :value="k">{{ k }}（{{ c }}）</option>
          </select>
          <select v-model="addLevel" class="select">
            <option v-for="lv in LEVELS" :key="lv" :value="lv">默认 {{ lv }}</option>
          </select>
          <button class="btn btn-primary btn-sm" :disabled="adding" @click="doAdd">
            <svg class="ui-svg" :class="{ 'ui-spin': adding }" aria-hidden="true"><use :href="iconHref(adding ? 'circle-notch' : 'check')"/></svg>
            {{ adding ? '处理中…' : '写入词表' }}
          </button>
        </div>
        <textarea
          v-model="addText" class="textarea" rows="3"
          placeholder="一行一个词。想单独指定级别就写「词,级别」。"
        ></textarea>
        <p class="cg-addhint">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-shield-halved"/></svg>
          <b>短词护栏是硬的</b>：1 字词只会是 <code>log</code>、2 字词最高 <code>mask</code>，
          设更高也会被自动降级（写入结果里会告诉你）。写入前会自动备份原文件。
        </p>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>词</th><th style="width: 90px">级别</th><th style="width: 120px">分类</th>
              <th style="width: 70px">字数</th><th style="width: 80px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!words.rows.length">
              <td colspan="5" class="empty-row">没有匹配的词</td>
            </tr>
            <tr v-for="(w, i) in words.rows" :key="i">
              <td>{{ w.word }}</td>
              <td><span class="tag" :class="levelTag(w.level)">{{ w.level }}</span></td>
              <td>{{ w.category }}</td>
              <td>{{ w.len }}</td>
              <td>
                <button class="btn-link" title="从词表删除" @click="doRemove(w.word)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="words.total > words.size" class="pagination">
        <button class="page-btn" :disabled="words.page <= 1" @click="loadWords(words.page - 1)">上一页</button>
        <span class="page-info">{{ words.page }} / {{ Math.max(1, Math.ceil(words.total / words.size)) }}（共 {{ words.total }} 条）</span>
        <button class="page-btn" :disabled="words.page * words.size >= words.total" @click="loadWords(words.page + 1)">下一页</button>
      </div>
    </div>

    <!-- ================= 在线试跑 ================= -->
    <div class="panel">
      <div class="panel-header">
        <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-flask"/></svg>在线试跑</div>
        <div class="panel-tools">
          <select v-model="testChannel" class="select">
            <option v-for="c in channels" :key="c" :value="c">{{ c }}</option>
          </select>
          <button class="btn btn-primary btn-sm" :disabled="testing" @click="runTest">
            <svg class="ui-svg" :class="{ 'ui-spin': testing }" aria-hidden="true"><use :href="iconHref(testing ? 'circle-notch' : 'play')"/></svg> 试跑
          </button>
        </div>
      </div>
      <div class="panel-body">
        <textarea
          v-model="testText" class="textarea" rows="3"
          placeholder="贴一段文本，看它会命中哪些词、会被打成什么样（试跑不落库、不记日志）"
        ></textarea>

        <div v-if="testResult" class="cg-test-result">
          <p v-if="!testResult.matched" class="cg-clean">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-circle"/></svg> 没有命中任何词。
          </p>
          <template v-else>
            <p>
              命中 <b>{{ testResult.hits.length }}</b> 项，最严级别
              <span class="tag" :class="levelTag(testResult.level)">{{ testResult.level }}</span>
              ：
            </p>
            <div class="cg-hits">
              <span v-for="(h, i) in testResult.hits" :key="i" class="cg-hit">
                {{ h.word }} <em>{{ h.category }} · {{ h.level }}</em>
              </span>
            </div>
            <p class="cg-mask-preview">
              <span>当前模式下用户会看到：</span>
              <code>{{ testResult.masked }}</code>
            </p>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 内容安全检查 · 管理后台
 *
 * 这一页存在的理由：检查跑在 `observe` 模式（只记不拦）时，**唯一产出就是命中日志** ——
 * 而日志是服务器上的裸 JSONL 文件，不让人看见的话，观察期等于白跑。
 *
 * ⚠️ 这一页显示的是**审核字典本身**和**用户原文片段**，只能给管理员看。
 *    后端 `/api/admin/content-guard/*` 全部挂了 `requireAdmin`。
 * ⚠️ 试跑走的是 `check()`（不记日志），不是 `guard()` —— 否则管理员试一次就污染一条真实数据。
 */
import { ref, computed, onMounted } from 'vue';
import {
  get, post, del, toast, confirmDialog,
} from './api';

const loading = ref(false);
const tab = ref('logs');

const stats = ref({});
const observing = ref([]);
// 全渠道都是观察模式时只说"全部渠道" —— 把 5 个 key 全列出来反而看不清重点
const observeText = computed(() => {
  const list = observing.value || [];
  if (!list.length) return '';
  return list.length >= 4 ? '全部渠道' : list.join(' / ');
});
const logDates = ref([]);
const latestDayHits = ref(0);

const CHANNEL_KEYS = ['feedback', 'note', 'task', 'default'];
const channels = CHANNEL_KEYS;
/** 级别从紧到松；顺序与后端 LEVEL_RANK 一致 */
const LEVELS = ['block', 'review', 'mask', 'log'];

const logs = ref({ rows: [], total: 0, page: 1, size: 50, summary: {} });
const logDate = ref('');
const logChannel = ref('');

const words = ref({ rows: [], total: 0, page: 1, size: 50 });
const wordCategory = ref('');
const wordLevel = ref('');
const wordKeyword = ref('');

// 添加词条（单个和批量共用）
const addOpen = ref(false);
const addText = ref('');
const addCategory = ref('adlaw');
const addLevel = ref('mask');
const adding = ref(false);

const testText = ref('');
const testChannel = ref('feedback');
const testResult = ref(null);
const testing = ref(false);

function levelTag(level) {
  return {
    block: 'tag-red', mask: 'tag-orange', review: 'tag-teal', log: 'tag-gray',
  }[level] || 'tag-gray';
}

function fmtTime(at) {
  if (!at) return '—';
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function loadOverview() {
  const r = await get('/api/admin/content-guard/overview');
  stats.value = r.stats || {};
  observing.value = r.observing || [];
  logDates.value = r.logDates || [];
  latestDayHits.value = r.latestDayHits || 0;
  if (!logDate.value && logDates.value.length) logDate.value = r.latestDay || logDates.value[0];
}

async function loadLogs(page = 1) {
  try {
    const q = new URLSearchParams({ page: String(page), size: '50' });
    if (logDate.value) q.set('date', logDate.value);
    if (logChannel.value) q.set('channel', logChannel.value);
    const r = await get(`/api/admin/content-guard/logs?${q}`);
    logs.value = {
      rows: r.rows || [], total: r.total || 0, page: r.page || 1, size: r.size || 50, summary: r.summary || {},
    };
    if (r.day) logDate.value = r.day;
    if (r.dates) logDates.value = r.dates;
  } catch (e) {
    toast(e.message || '读取命中记录失败', 'error');
  }
}

/** 日志里 hits 存的是 `分类:词`，拆开供逐项操作。词本身可能含冒号，所以只切第一个 */
function parseHits(list) {
  return (list || []).map((s) => {
    const t = String(s);
    const i = t.indexOf(':');
    return i < 0
      ? { category: '', word: t }
      : { category: t.slice(0, i), word: t.slice(i + 1) };
  });
}

/**
 * 就地处理一条命中：降级 / 删除。观察期的核心动作 —— 看到误伤立刻降级，
 * 不用翻到词表页去找。
 * ⚠️ 降级到 `log` 后**仍然会被记录**（只是不再拦、不再打码），所以还能继续观察它；
 *    想要它彻底消失才用删除。
 */
async function fixHit(h, act) {
  try {
    if (act === 'remove') {
      const yes = await confirmDialog({
        title: '从词表删除',
        message: `确定删掉「${h.word}」吗？删掉后它不再被检查（历史日志不受影响）。`,
        danger: true,
      });
      if (!yes) return;
      const r = await del(`/api/admin/content-guard/words?word=${encodeURIComponent(h.word)}`);
      const from = ((r.result || {}).removedFrom || []).join(' / ');
      toast(`已从 ${from || '词表'} 删除「${h.word}」`, 'success');
    } else {
      const r = await post('/api/admin/content-guard/words', {
        word: h.word, level: 'log', category: h.category,
      });
      const res = r.result || {};
      toast(`「${h.word}」已降为 ${res.level || 'log'}（往后只记录、不拦）`, 'success');
    }
    await loadOverview();
    await loadLogs(logs.value.page);
  } catch (e) {
    toast(e.message || '处理失败', 'error');
  }
}

async function loadWords(page = 1) {
  try {
    const q = new URLSearchParams({ page: String(page), size: '50' });
    if (wordCategory.value) q.set('category', wordCategory.value);
    if (wordLevel.value) q.set('level', wordLevel.value);
    if (wordKeyword.value.trim()) q.set('keyword', wordKeyword.value.trim());
    const r = await get(`/api/admin/content-guard/words?${q}`);
    words.value = {
      rows: r.rows || [], total: r.total || 0, page: r.page || 1, size: r.size || 50,
    };
  } catch (e) {
    toast(e.message || '读取词表失败', 'error');
  }
}

/**
 * 写入词表。单个和批量**走同一个接口**（`/import`）—— 一行输入就是单个、多行就是批量，
 * 没必要为了"少点一次"搞两套 UI 和两个接口。
 * ⚠️ 护栏降级必须**显式告诉用户**：他设了 block 却被压成 log，不说不等于没发生。
 */
async function doAdd() {
  const text = addText.value.trim();
  if (!text) { toast('先输入要添加的词', 'warning'); return; }
  adding.value = true;
  try {
    const r = await post('/api/admin/content-guard/import', {
      text, category: addCategory.value, level: addLevel.value,
    });
    const res = r.result || {};
    const parts = [];
    if (res.added) parts.push(`新增 ${res.added}`);
    if (res.updated) parts.push(`更新 ${res.updated}`);
    if (res.skipped) parts.push(`跳过 ${res.skipped}`);
    if (res.downgraded) parts.push(`护栏降级 ${res.downgraded}`);
    toast(`已写入 ${res.category || ''}：${parts.join(' / ') || '没有变化'}`, 'success');
    if (res.downgraded) {
      toast(`有 ${res.downgraded} 个词被短词护栏降级（1 字词只能是 log、2 字词最高 mask）`, 'warning');
    }
    addText.value = '';
    await loadWords(words.value.page);
    await loadOverview();
  } catch (e) {
    toast(e.message || '写入失败', 'error');
  } finally {
    adding.value = false;
  }
}

/** 删除一个词。⚠️ 会**跨分类文件**删 —— 同一个词可能被导进过多个文件 */
async function doRemove(word) {
  const yes = await confirmDialog({
    title: '从词表删除',
    message: `确定删掉「${word}」吗？删掉后它就不再被检查了。`,
    danger: true,
  });
  if (!yes) return;
  try {
    const r = await del(`/api/admin/content-guard/words?word=${encodeURIComponent(word)}`);
    const from = ((r.result || {}).removedFrom || []).join(' / ');
    toast(`已从 ${from || '词表'} 删除`, 'success');
    await loadWords(words.value.page);
    await loadOverview();
  } catch (e) {
    toast(e.message || '删除失败', 'error');
  }
}

async function runTest() {
  if (!testText.value.trim()) { toast('先贴一段文本', 'warning'); return; }
  testing.value = true;
  try {
    testResult.value = await post('/api/admin/content-guard/test', {
      text: testText.value, channel: testChannel.value,
    });
  } catch (e) {
    toast(e.message || '试跑失败', 'error');
  } finally {
    testing.value = false;
  }
}

async function reloadAll() {
  loading.value = true;
  try {
    await loadOverview();
    if (tab.value === 'words') await loadWords(words.value.page);
    else await loadLogs(logs.value.page);
  } catch (e) {
    toast(e.message || '读取失败', 'error');
  } finally {
    loading.value = false;
  }
}

onMounted(reloadAll);
defineExpose({ load: reloadAll });
</script>

<style scoped>
/* 观察模式横幅：全页最重要的一条状态，用暖色把它推到最前面 */
.cg-banner {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 14px 16px;
  margin-bottom: 16px;
  border: 1px solid var(--orange-light, #fde3c8);
  border-left: 3px solid var(--orange-dark, #c2410c);
  border-radius: 10px;
  background: #fffbf5;
  font-size: 13px;
  color: var(--ink, #1f2329);
}.cg-banner > .ui-svg { color: var(--orange-dark, #c2410c); margin-top: 2px; }
.cg-banner p { margin: 4px 0 0; color: var(--muted, #6b7280); line-height: 1.6; }

.cg-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.cg-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--line, #e8e6e0);
  border-radius: 10px;
  background: #fff;
}.cg-card > .ui-svg { font-size: 18px; }
.cg-card b { display: block; font-size: 20px; line-height: 1.2; }
.cg-card span { font-size: 12px; color: var(--muted, #6b7280); }

.cg-tabs { display: flex; gap: 6px; margin-bottom: 12px; }
.cg-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border: 1px solid var(--line, #e8e6e0);
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
  color: var(--muted, #6b7280);
}
.cg-tabs button.on { border-color: var(--teal, #0f6e56); color: var(--teal, #0f6e56); font-weight: 700; }
.cg-tabs em {
  font-style: normal;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--teal-light, #e1f5ee);
}

.cg-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line, #e8e6e0);
}
.cg-sum-sep { width: 1px; height: 16px; background: var(--line, #e8e6e0); margin: 0 4px; }

/* 工具栏里的控件别吃满整行：.select / .input 默认是块级的，会把 panel-tools 撑成好几行 */
.cg-view .panel-tools .select {
  width: auto;
  min-width: 132px;
  max-width: 190px;
}
.cg-view .panel-tools .input { width: 170px; }

/* 添加区（单个 / 批量共用） */
.cg-addbox {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line, #e8e6e0);
  background: #fbfbfd;
}
.cg-addrow { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.cg-addrow .select { width: auto; min-width: 132px; }
.cg-addbox .textarea { width: 100%; font-family: inherit; font-size: 13px; }
.cg-addhint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 12px;
  color: var(--muted, #6b7280);
}
.cg-addhint code {
  padding: 1px 5px;
  border-radius: 4px;
  background: #eef0f3;
}

.cg-nowrap { white-space: nowrap; }
.cg-hits { display: flex; flex-wrap: wrap; gap: 4px; }
.cg-hit {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 6px;
  background: #f4f2ec;
  font-size: 12px;
}
.cg-hit em { font-style: normal; color: var(--muted, #6b7280); font-size: 11px; }
/* 就地处理按钮：默认很轻，hover 才显形 —— 别让一排 × 把日志页面搞得像删除界面 */
.cg-hit-acts { display: inline-flex; gap: 2px; margin-left: 2px; }
.cg-hit-act {
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--muted, #6b7280);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
}
.cg-hit-act:hover { background: #e8e5dd; color: var(--ink, #1f2937); }
.cg-hit-act:last-child:hover { background: #fbe9e9; color: #b42318; }
.cg-excerpt { max-width: 320px; color: var(--muted, #6b7280); }

.cg-test-result { margin-top: 12px; font-size: 13px; }
.cg-test-result p { margin: 0 0 8px; }
.cg-clean { color: var(--green, #0f6e56); }
.cg-mask-preview { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.cg-mask-preview code {
  padding: 4px 8px;
  border-radius: 6px;
  background: #f4f2ec;
  word-break: break-all;
}
</style>
