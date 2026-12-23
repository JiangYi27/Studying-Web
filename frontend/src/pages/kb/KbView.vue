<template>
  <div class="kb-view">
    <!-- 头部 -->
    <div class="kb-head">
      <div class="kb-head-l">
        <h1 class="kb-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-keyboard"/></svg> 计算机基础知识</h1>
        <p class="kb-sub">
          快捷键 · Win+R · 命令行 · 进制 · 补码 · 编码 · 环境 · 概念 —— 点任意一条即可复制
        </p>
      </div>
      <div class="kb-stat">
        <b>{{ SECTIONS.length }}</b><span>分区</span>
        <b>{{ totalCount }}</b><span>条</span>
      </div>
    </div>

    <!-- 工具条：搜索 + 分区胶囊（吸顶） -->
    <div class="kb-bar">
      <div class="kb-search">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
        <input
          v-model="q"
          type="search"
          placeholder="搜任意东西：截图 / 补码 / gcc / 注册表 / PATH / 端口（支持拼音首字母）"
        />
        <button v-if="q" class="kb-clear" type="button" aria-label="清空" @click="q = ''">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
        </button>
        <span v-if="q.trim()" class="kb-hit">{{ hits.length }} 条命中</span>
      </div>

      <!-- 搜索时收起，避免抢注意力 -->
      <div v-if="!q.trim()" ref="tabsEl" class="kb-tabs">
        <button
          v-for="s in SECTIONS"
          :key="s.id"
          type="button"
          class="kb-tab"
          :class="{ on: active === s.id }"
          :title="s.name"
          @click="jump(s.id)"
        >
          <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(s.icon)"/></svg>
          <span>{{ s.short || s.name }}</span>
          <em>{{ countOf(s) }}</em>
        </button>
      </div>
    </div>

    <main class="kb-main">
      <!-- 搜索结果 -->
      <template v-if="q.trim()">
        <div v-if="!hits.length" class="kb-empty">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-face-frown"/></svg>
          没找到「{{ q }}」。试试更短的关键词，或者从上面的分区里翻。
        </div>
        <div v-else class="kb-hits">
          <div v-for="h in hits" :key="h.uid" class="kb-hit-row" @click="copy(h)">
            <span class="kb-hit-sec">{{ h.secName }}</span>
            <div class="kb-hit-body">
              <template v-if="h.term">
                <b class="kb-k">{{ h.term }}</b>
                <span class="kb-v" v-html="rich(h.what)"></span>
              </template>
              <template v-else>
                <b class="kb-k">{{ h.k }}</b>
                <span class="kb-v" v-html="rich(h.v)"></span>
              </template>
            </div>
          </div>
        </div>
      </template>

      <!-- 正常分区 -->
      <template v-else>
        <section v-for="s in SECTIONS" :id="s.id" :key="s.id" class="kb-sec">
          <div class="kb-sec-h">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(s.icon)"/></svg>
            <h2>{{ s.name }}</h2>
            <span class="kb-sec-c">{{ countOf(s) }} 条</span>
          </div>
          <p class="kb-sec-d">{{ s.desc }}</p>

          <!-- 工具：插在对应分区顶部 -->
          <NumTool v-if="s.id === 'twos'" />
          <CharTool v-if="s.id === 'encode'" />

          <div v-for="g in s.groups" :key="g.name" class="kb-grp">
            <div class="kb-grp-h">{{ g.name }}</div>

            <!-- 速查条目 -->
            <template v-if="g.items">
              <div
                v-for="it in g.items"
                :key="it.k"
                class="kb-item"
                :class="{ nocopy: !copyable(it) }"
                @click="copy(it)"
              >
                <code class="kb-k">{{ it.k }}</code>
                <div class="kb-vw">
                  <span class="kb-v" v-html="rich(it.v)"></span>
                  <span v-if="it.note" class="kb-note" v-html="rich(it.note)"></span>
                </div>
                <svg class="ui-svg kb-cp" v-if="copyable(it)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-copy"/></svg>
              </div>
            </template>

            <!-- 概念卡 -->
            <template v-if="g.concepts">
              <div v-for="c in g.concepts" :key="c.term" class="kb-concept">
                <div class="kb-term">
                  <b>{{ c.term }}</b>
                  <svg class="ui-svg kb-cp" @click="copyTerm(c)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-copy"/></svg>
                </div>
                <p class="kb-what" v-html="rich(c.what)"></p>
                <p class="kb-line so">
                  <span class="kb-lab">所以</span><span v-html="rich(c.so)"></span>
                </p>
                <p class="kb-line avoid">
                  <span class="kb-lab">别碰</span><span v-html="rich(c.avoid)"></span>
                </p>
              </div>
            </template>
          </div>

          <p v-if="s.tip" class="kb-tip" v-html="s.tip"></p>
        </section>

        <div class="kb-foot">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book"/></svg>
          想知道「为什么」而不是「是多少」？<br />
          补码推导 → <a href="/co" target="_blank" rel="noopener">计算机组成原理 · 数据表示</a>　·　
          网络概念 → <a href="/cn" target="_blank" rel="noopener">计算机网络</a>　·　
          进程与内存 → <a href="/os" target="_blank" rel="noopener">操作系统</a>
        </div>
      </template>
    </main>

    <!-- 复制提示：成功/失败两种态，别在失败时也显示「✓ 已复制」 -->
    <transition name="kb-toast">
      <div v-if="toast" class="kb-toast" :class="{ bad: !toast.ok }">
        <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(toast.ok ? 'check' : 'triangle-exclamation')"/></svg>
        {{ toast.ok ? '已复制' : toast.msg }}
        <code v-if="toast.ok">{{ toast.code }}</code>
      </div>
    </transition>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { SECTIONS } from './kb-data.js';
import NumTool from './NumTool.vue';
import CharTool from './CharTool.vue';

const q = ref('');
/** 复制提示：{ ok, code, msg } —— 失败时不能显示「✓ 已复制」 */
const toast = ref(null);
const active = ref(SECTIONS[0].id);
const tabsEl = ref(null);
let toastTimer = null;
let io = null;

function countOf(s) {
  return s.groups.reduce((a, g) => a + (g.items || g.concepts || []).length, 0);
}
const totalCount = computed(() => SECTIONS.reduce((a, s) => a + countOf(s), 0));

/** 这条能不能复制（学术性条目 copy 是空串，不该弹「已复制」） */
function copyable(it) {
  return Boolean(it.copy || it.k);
}

/**
 * 数据里的 `**重点**` 要显示成粗体（kb-data.js 是手写的，作者习惯用 markdown 强调）。
 * ⛔ 必须先转义再拼标签：正文里有 `x << n`、`(unsigned)x >> 1`、`> 文件` 这类字符，
 *    直接 v-html 会被当成标签起始。转义后只认 `**…**` 一种标记。
 */
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function rich(s) {
  if (s === undefined || s === null || s === '') return '';
  return String(s)
    .replace(/[&<>"']/g, (m) => ESC_MAP[m])
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

/** 跨分区搜索：命中 k / v / note / term / what / so / avoid / tags */
const hits = computed(() => {
  const key = q.value.trim().toLowerCase();
  if (!key) return [];
  const out = [];
  for (const s of SECTIONS) {
    for (const g of s.groups) {
      for (const it of g.items || []) {
        const hay = [it.k, it.v, it.note, ...(it.tags || [])].join(' ').toLowerCase();
        if (hay.includes(key)) out.push({ ...it, uid: s.id + '|' + it.k, secName: s.name });
      }
      for (const c of g.concepts || []) {
        const hay = [c.term, c.what, c.so, c.avoid, ...(c.tags || [])].join(' ').toLowerCase();
        if (hay.includes(key)) out.push({ ...c, uid: s.id + '|' + c.term, secName: s.name });
      }
    }
  }
  return out;
});

async function writeClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    /* 落到下面的兜底 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

function say(next) {
  toast.value = next;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = null;
  }, 1600);
}

async function copy(it) {
  const text = it.term || it.copy || it.k;
  if (!text) {
    say({ ok: false, msg: '这条是说明，没有可复制的命令' });
    return;
  }
  const ok = await writeClipboard(text);
  say(ok ? { ok: true, code: text } : { ok: false, msg: '复制失败，请手动选中' });
}

function copyTerm(c) {
  copy({ term: c.term });
}

/**
 * 跳到某个分区。
 * ⛔ 不能用 window.scrollTo —— 这个页面挂在 `.shell-content{overflow-y:auto}` 里，
 *    window 根本不动（这就是上一版「点左栏没反应」的原因）。
 *    scrollIntoView 会自己找最近的可滚动祖先，配合 CSS 的 scroll-margin-top 让开吸顶条。
 */
function jump(id) {
  const el = document.getElementById(id);
  if (!el) return;
  active.value = id;
  // 远距离（整页两万像素，跨 4 个分区就上万）用平滑滚动要等 1.5s 以上才到位，
  // 点一下等两秒像坏了 → 超过一屏半就瞬移，近处仍然平滑。
  const pane = scrollParentOf(el);
  const from = pane ? pane.getBoundingClientRect().top : 0;
  const far = Math.abs(el.getBoundingClientRect().top - from) > 1600;
  el.scrollIntoView({ behavior: far ? 'auto' : 'smooth', block: 'start' });
}

/** 找最近的可滚动祖先（IO 的 root 必须是它，否则 rootMargin 算的是视口） */
function scrollParentOf(el) {
  let p = el && el.parentElement;
  while (p && p !== document.body) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 4) return p;
    p = p.parentElement;
  }
  return null;
}

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return;
  const first = document.getElementById(SECTIONS[0].id);
  io = new IntersectionObserver(
    (entries) => {
      const vis = entries.filter((e) => e.isIntersecting);
      if (!vis.length) return;
      // boundingClientRect 是 IO 自带的，不需要额外读布局
      vis.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      active.value = vis[0].target.id;
    },
    { root: scrollParentOf(first), rootMargin: '-130px 0px -55% 0px', threshold: 0 }
  );
  SECTIONS.forEach((s) => {
    const el = document.getElementById(s.id);
    if (el) io.observe(el);
  });
});

// 胶囊条可能横向溢出：让当前分区自己滚进可视区。
// ⛔ 这里**不能**用 btn.scrollIntoView()：它会连带滚动所有祖先，
//    而且会在 jump() 的平滑滚动刚开始时把它打断（实测点完胶囊页面纹丝不动）。
//    只动胶囊条自己的 scrollLeft，别碰任何祖先。
watch(active, (id) => {
  nextTick(() => {
    const wrap = tabsEl.value;
    if (!wrap) return;
    const btn = wrap.querySelector('.kb-tab.on');
    if (!btn) return;
    const wr = wrap.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    const delta = br.left - wr.left - (wrap.clientWidth - br.width) / 2;
    wrap.scrollLeft += delta;
  });
});

onBeforeUnmount(() => {
  if (io) io.disconnect();
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<style scoped>

.kb-view {
  max-width: 980px;
  margin: 0 auto;
  padding: 4px 0 60px;
}

/* ---------- 头部 ---------- */
.kb-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}
.kb-title {
  font-size: 22px;
  font-weight: 750;
  color: var(--text, #0b1017);
  display: flex;
  align-items: center;
  gap: 12px;
  letter-spacing: -0.01em;
}.kb-title .ui-svg {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  flex: 0 0 auto;
  background: color-mix(in srgb, var(--accent, #4338ca) 12%, transparent);
  color: var(--accent, #4338ca);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
}
.kb-sub {
  margin: 8px 0 0 48px;
  font-size: 13px;
  color: var(--text-secondary, #283241);
  line-height: 1.65;
}
.kb-stat {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font-size: 12px;
  color: var(--text-secondary, #283241);
  padding: 8px 14px;
  background: var(--bg-secondary, #fff);
  border: 1px solid var(--border, #e2e8f0);
  border-radius: 12px;
}
.kb-stat b {
  font-size: 16px;
  font-weight: 800;
  color: var(--accent, #4338ca);
  font-variant-numeric: tabular-nums;
}
.kb-stat b + span { margin-right: 6px; }

/* ---------- 吸顶工具条 ----------
 * ⛔ 三条铁律别动：top 用 --shell-pad 抵消内边距盒；背景必须实色（--bg-secondary），
 *    不能用 --surface（0.65 透明，滚过去的正文会透上来）。 */
.kb-bar {
  position: sticky;
  top: calc(-1 * var(--shell-pad, 20px));
  z-index: 20;
  padding: 11px 14px 10px;
  margin-bottom: 20px;
  background: var(--bg-secondary, #fff);
  border: 1px solid var(--border, #e2e8f0);
  border-radius: 14px;
  box-shadow: 0 2px 14px rgba(20, 28, 50, 0.05);
}
.kb-search { display: flex; align-items: center; gap: 10px; }.kb-search > .ui-svg {
  color: var(--text-secondary, #283241);
  font-size: 13px;
  opacity: 0.7;
}
.kb-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text, #0b1017);
  font-size: 13.5px;
  font-family: inherit;
}
.kb-clear {
  border: 0;
  background: transparent;
  color: var(--text-secondary, #283241);
  cursor: pointer;
  padding: 2px 4px;
}
.kb-clear:hover { color: var(--accent, #4338ca); }
.kb-hit {
  font-size: 11.5px;
  color: var(--text-secondary, #283241);
  white-space: nowrap;
}

/* 分区胶囊：一行横排，溢出横向滚动（不是第二根侧边栏） */
.kb-tabs {
  display: flex;
  gap: 6px;
  margin-top: 11px;
  padding-top: 11px;
  border-top: 1px solid var(--border-light, rgba(226, 232, 240, 0.4));
  overflow-x: auto;
  /* 右侧留一格：窄屏最后一枚胶囊不会正好贴着边缘被切一半 */
  padding-right: 14px;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.kb-tabs::-webkit-scrollbar { display: none; }
.kb-tab {
  /* 8 个短名在一行里放得下 → 均分铺满；放不下（窄屏）不压缩，改横向滚动 */
  flex: 1 0 auto;
  justify-content: center;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border: 1px solid var(--border, #e2e8f0);
  border-radius: 999px;
  background: var(--bg-secondary, #fff);
  color: var(--text-secondary, #283241);
  font-size: 13px;
  font-family: inherit;
  line-height: 1.5;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}/* 去掉图标：8 个图标 + 8 个数字是工具条的主要噪点（2026-11-02 改版） */
.kb-tab .ui-svg { display: none; }
.kb-tab em {
  font-style: normal;
  font-size: 10.5px;
  color: var(--text-secondary, #283241);
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}
.kb-tab:hover {
  border-color: color-mix(in srgb, var(--accent, #4338ca) 40%, var(--border, #e2e8f0));
  color: var(--accent, #4338ca);
}
.kb-tab.on {
  background: var(--accent, #4338ca);
  border-color: var(--accent, #4338ca);
  color: #fff;
  font-weight: 700;
}
.kb-tab.on em { color: #fff; opacity: 0.8; }

/* ---------- 分区：一张卡 ----------
 * 之前 223 条全铺在白底上、只有 1px 底线分隔 → 像一张无限长的表格草稿。
 * 现在每个分区一张卡：有边界、有留白，滚动时一眼知道"换章节了"。 */
.kb-main { min-width: 0; }
.kb-sec {
  background: var(--bg-secondary, #fff);
  border: 1px solid var(--border, #e2e8f0);
  border-radius: 16px;
  padding: 22px 24px 18px;
  margin-bottom: 18px;
  box-shadow: 0 1px 3px rgba(20, 28, 50, 0.03), 0 8px 24px rgba(120, 130, 200, 0.04);
  scroll-margin-top: 104px;
}
.kb-sec + .kb-sec { margin-top: 0; }
.kb-sec-h {
  display: flex;
  align-items: center;
  gap: 14px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border-light, rgba(226, 232, 240, 0.4));
}.kb-sec-h .ui-svg {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  flex: 0 0 auto;
  background: color-mix(in srgb, var(--accent, #4338ca) 11%, transparent);
  color: var(--accent, #4338ca);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}
.kb-sec-h h2 {
  font-size: 17px;
  font-weight: 750;
  color: var(--text, #0b1017);
  letter-spacing: -0.01em;
}
.kb-sec-c {
  margin-left: auto;
  font-size: 11px;
  font-weight: 700;
  color: var(--accent, #4338ca);
  background: color-mix(in srgb, var(--accent, #4338ca) 10%, transparent);
  border-radius: 999px;
  padding: 3px 10px;
  font-variant-numeric: tabular-nums;
}
.kb-sec-d {
  font-size: 12.5px;
  color: var(--text-secondary, #283241);
  margin: 10px 0 0;
  line-height: 1.65;
}

/* 分组：左侧一根强调色竖条代替纯灰小字，层次一眼就分得开 */
.kb-grp { margin: 20px 0 2px; }
.kb-grp-h {
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--text-secondary, #283241);
  margin-bottom: 6px;
  padding-left: 11px;
  position: relative;
}
.kb-grp-h::before {
  content: "";
  position: absolute;
  left: 0;
  top: 2px;
  bottom: 2px;
  width: 3px;
  border-radius: 2px;
  background: var(--accent, #4338ca);
}

/* 速查条目：两列（键名固定宽 / 说明自适应）——
 * 比原来的「三行式」省一半高度，223 条的页面不会翻到怀疑人生。 */
.kb-item {
  display: flex;
  align-items: baseline;
  gap: 16px;
  padding: 8px 12px;
  border-radius: 9px;
  cursor: pointer;
  transition: background 0.14s, border-color 0.14s;
  border-bottom: 1px solid var(--border-light, rgba(226, 232, 240, 0.4));
}
.kb-item:last-child { border-bottom: 0; }
.kb-item:hover {
  background: color-mix(in srgb, var(--accent, #4338ca) 4.5%, transparent);
  border-bottom-color: transparent;
}
.kb-item.nocopy { cursor: default; }
.kb-item .kb-k {
  flex: 0 0 172px;
  max-width: 172px;
  font-family: Consolas, Menlo, monospace;
  font-size: 12.8px;
  font-weight: 600;
  line-height: 1.5;
  color: color-mix(in srgb, var(--accent, #4338ca) 78%, var(--text, #0b1017));
  background: transparent;
  padding: 0;
  word-break: break-all;
}
.kb-vw {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.kb-v { font-size: 13.5px; color: var(--text, #0b1017); line-height: 1.6; }
.kb-note {
  font-size: 12px;
  color: var(--text-secondary, #283241);
  opacity: 0.75;
  line-height: 1.55;
}
/* 数据里 **…** 渲染出来的粗体：统一字重，不换色（换色会和语义色打架） */
.kb-v b, .kb-note b, .kb-what b, .kb-line b { font-weight: 700; color: inherit; }
.kb-cp {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--text-secondary, #283241);
  opacity: 0;
  transition: opacity 0.13s, color 0.13s;
}
.kb-item:hover .kb-cp { opacity: 0.7; color: var(--accent, #4338ca); }

/* 概念卡：嵌在分区卡里，用淡底 + 左侧色条区分（不能再套一层白卡，否则两层白叠在一起没边界） */
.kb-concept {
  background: color-mix(in srgb, var(--accent, #4338ca) 3%, var(--bg-tertiary, #f8fafc));
  border: 1px solid var(--border, #e2e8f0);
  border-left: 3px solid color-mix(in srgb, var(--accent, #4338ca) 60%, transparent);
  border-radius: 12px;
  padding: 14px 16px;
  margin-bottom: 10px;
}
.kb-term {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 7px;
}
.kb-term b { font-size: 14px; color: var(--text, #0b1017); }
.kb-term .kb-cp { cursor: pointer; opacity: 0.35; }
.kb-term:hover .kb-cp { opacity: 1; color: var(--accent, #4338ca); }
.kb-what {
  font-size: 13.5px;
  color: var(--text-secondary, #283241);
  line-height: 1.8;
  margin-bottom: 8px;
}
.kb-line {
  font-size: 12.5px;
  line-height: 1.8;
  padding: 7px 10px;
  border-radius: 8px;
  margin-top: 6px;
}
.kb-line .kb-lab {
  display: inline-block;
  font-size: 10.5px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 4px;
  margin-right: 7px;
  vertical-align: 1px;
}
.kb-line.so { background: #f0fdf9; color: #14532d; }
.kb-line.so .kb-lab { background: #d1fae5; color: #065f46; }
.kb-line.avoid { background: #fffbeb; color: #78350f; }
.kb-line.avoid .kb-lab { background: #fef3c7; color: #92400e; }

/* 搜索结果 */
.kb-hits { display: flex; flex-direction: column; }
.kb-hit-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 8px;
  cursor: pointer;
  border-bottom: 1px solid #f6f8fc;
}
.kb-hit-row:hover { background: var(--surface, #f7f9ff); }
.kb-hit-sec {
  flex: 0 0 auto;
  font-size: 10.5px;
  color: #8a90a8;
  background: #f2f4fa;
  border-radius: 4px;
  padding: 1px 6px;
}
.kb-hit-body { flex: 1; min-width: 0; display: flex; gap: 10px; align-items: baseline; }
.kb-hit-body .kb-v {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-secondary, #5b6478);
}
.kb-empty {
  padding: 40px 20px;
  text-align: center;
  color: var(--text-secondary, #8a90a8);
  font-size: 13px;
}.kb-empty .ui-svg { display: block; font-size: 24px; margin-bottom: 10px; color: #d5dae6; }

/* 底部指路 */
.kb-tip {
  margin: 10px 0 4px;
  padding: 10px 13px;
  background: #f8faff;
  border: 1px dashed #dbe2f5;
  border-radius: 9px;
  font-size: 12.5px;
  color: #5b6478;
  line-height: 1.8;
}
.kb-foot {
  margin-top: 30px;
  padding: 16px 18px;
  background: var(--surface, #fff);
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 12px;
  font-size: 12.5px;
  color: var(--text-secondary, #667085);
  line-height: 2;
}.kb-foot .ui-svg { color: var(--accent, #4338ca); margin-right: 6px; }
.kb-foot a { color: var(--accent, #4338ca); text-decoration: none; }
.kb-foot a:hover { text-decoration: underline; }

/* 复制提示 */
.kb-toast {
  position: fixed;
  left: 50%;
  bottom: 32px;
  transform: translateX(-50%);
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 16px;
  background: #1f2447;
  color: #fff;
  border-radius: 10px;
  font-size: 12.5px;
  box-shadow: 0 8px 24px rgba(16, 24, 40, 0.22);
}.kb-toast .ui-svg { color: #6ee7b7; }
/* 失败态：换成暖色，别让「复制失败」顶着绿色对勾 */
.kb-toast.bad { background: #3b2f1d; }.kb-toast.bad .ui-svg { color: #fbbf24; }
.kb-toast code {
  font-family: Consolas, Menlo, monospace;
  background: rgba(255, 255, 255, 0.14);
  padding: 1px 6px;
  border-radius: 4px;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.kb-toast-enter-active, .kb-toast-leave-active { transition: opacity 0.2s, transform 0.2s; }
.kb-toast-enter-from, .kb-toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(8px); }

/* 移动端 */
@media (max-width: 860px) {
  .kb-head { gap: 10px; }
  .kb-title { font-size: 19px; }
  .kb-sub { margin-left: 0; }
  .kb-stat { padding: 6px 10px; }
  .kb-bar { padding: 8px 10px; margin-bottom: 14px; }
  .kb-sec {
    padding: 16px 14px 12px;
    border-radius: 14px;
    scroll-margin-top: 92px;
  }
  .kb-sec-h { gap: 10px; padding-bottom: 12px; }.kb-sec-h .ui-svg { width: 36px; height: 36px; border-radius: 10px; font-size: 15px; }
  .kb-sec-h h2 { font-size: 15.5px; }
  .kb-item { flex-wrap: wrap; gap: 4px; padding: 8px 10px; }
  /* 窄屏键名独占一行：否则 172px 的键名列会把说明挤成一条缝 */
  .kb-item .kb-k { flex: 0 0 100%; max-width: 100%; }
  .kb-cp { display: none; }
}
</style>
