<template>
  <div class="ct">
    <div class="ct-view">
      <!-- 唯一的一条目录：分组 + 打勾即已完成 -->
      <aside class="ct-dir">
        <div class="ct-dir-head">
          <span class="ct-dir-title">C 编程训练</span>
          <span class="ct-dir-count">{{ doneCount }}/{{ ITEMS.length }}</span>
        </div>
        <div class="ct-dir-prog">
          <span class="ct-prog-bar"><i :style="{ width: pct + '%' }"></i></span>
          <span class="ct-prog-tx">{{ pct }}%</span>
        </div>

        <div class="ct-dir-list" ref="listEl">
          <div v-for="g in groups" :key="g.name" class="ct-grp">
            <button class="ct-grp-h" @click="toggleGroup(g.name)">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(isOpen(g.name) ? 'chevron-down' : 'chevron-right')"/></svg>
              <span class="ct-grp-name">{{ g.name }}</span>
              <span class="ct-grp-n" :class="{ done: g.done === g.n }">{{ g.done }}/{{ g.n }}</span>
            </button>
            <div v-show="isOpen(g.name)" class="ct-grp-body">
              <button
                v-for="it in g.items" :key="it.no" class="ct-item"
                :class="{ active: cur && cur.no === it.no }"
                :title="it.t"
                @click="select(it.no)">
                <span class="ct-check" :class="{ done: doneSet[it.no] }" @click.stop="toggleDone(it.no)">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
                </span>
                <span class="ct-no">{{ it.no }}</span>
                <span class="ct-tt">{{ it.t }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="ct-dir-foot">
          <button class="ct-back" @click="goBack"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回</button>
        </div>
      </aside>

      <section class="ct-content" ref="contentEl">
        <template v-if="cur">
          <div class="ct-head">
            <div class="ct-head-inner">
              <div class="ct-head-info">
                <h2 class="ct-title"><span class="ct-title-no">例 {{ cur.no }}</span>{{ cur.ft }}</h2>
                <p class="ct-meta">
                  <span class="ct-chip grp">{{ cur.g }}</span>
                  <span v-if="cur.tb" class="ct-chip warn">需 Turbo C / graphics.h</span>
                  <span v-if="cur.ia" class="ct-chip">需键盘输入</span>
                </p>
              </div>
              <div class="ct-actions">
                <button class="ct-btn" :class="{ on: doneSet[cur.no] }" @click="toggleDone(cur.no)">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(doneSet[cur.no] ? 'circle-check' : 'circle')"/></svg>
                  {{ doneSet[cur.no] ? '已完成' : '标为完成' }}
                </button>
                <button class="ct-btn" @click="copyCode"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-copy"/></svg> 复制代码</button>
              </div>
            </div>
          </div>

          <div class="ct-body">
            <section class="ct-sec">
              <h3><span class="ct-dot"></span>题目</h3>
              <p class="ct-text" v-html="cur.q"></p>
            </section>

            <section v-if="cur.a" class="ct-sec">
              <h3><span class="ct-dot"></span>程序分析</h3>
              <p class="ct-text" v-html="cur.a"></p>
            </section>

            <section class="ct-sec">
              <h3><span class="ct-dot"></span>参考答案</h3>
              <pre class="ct-code" ref="codeEl"><code v-html="cur.h"></code></pre>
            </section>

            <section v-if="cur.o" class="ct-sec">
              <h3>
                <span class="ct-dot"></span>运行结果
                <span v-if="!cur.rl" class="ct-mini">示例会话</span>
              </h3>
              <pre class="ct-out">{{ cur.o }}</pre>
            </section>

            <section v-if="cur.d" class="ct-sec ct-detail">
              <h3><span class="ct-dot"></span>详解 · 一步一步来</h3>
              <p class="ct-detail-lead" v-html="cur.d.lead"></p>

              <ol class="ct-steps">
                <li v-for="(s, i) in cur.d.steps" :key="i" class="ct-step">
                  <span class="ct-step-n">{{ i + 1 }}</span>
                  <div class="ct-step-txt" v-html="s"></div>
                </li>
              </ol>

              <div v-if="cur.d.checks.length" class="ct-checklist">
                <div class="ct-checklist-h"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-check"/></svg> 做完回头自查</div>
                <div v-for="(c, i) in cur.d.checks" :key="i" class="ct-checklist-item">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-square-check"/></svg><span v-html="c"></span>
                </div>
              </div>

              <div v-if="cur.d.alts.length" class="ct-alts">
                <div class="ct-alts-h">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-code-branch"/></svg>
                  <span>换一种解法 · 同一道题的另一条路</span>
                  <em>不必定死在一种写法上</em>
                </div>
                <div v-for="(a, i) in cur.d.alts" :key="i" class="ct-alt">
                  <button class="ct-alt-h" type="button" @click="toggleAlt(i)">
                    <span class="ct-alt-badge">解法{{ altLabel(i) }}</span>
                    <span class="ct-alt-name">{{ a.name }}</span>
                    <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(openAlts[i] ? 'chevron-down' : 'chevron-right')"/></svg>
                  </button>
                  <div v-show="openAlts[i]" class="ct-alt-body">
                    <p class="ct-text" v-html="a.idea"></p>
                    <pre class="ct-code ct-code-alt"><code v-html="a.h"></code></pre>
                    <pre v-if="a.o" class="ct-out ct-out-alt">{{ a.o }}</pre>
                    <p v-if="a.note" class="ct-note" v-html="a.note"></p>
                  </div>
                </div>
              </div>
            </section>

            <p v-if="cur.nt" class="ct-note"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg> {{ cur.nt }}</p>
            <p v-if="cur.tb" class="ct-note">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-triangle-exclamation"/></svg>
              这题用的是 Turbo C 的 BGI 图形库（graphics.h），现代编译器跑不了，代码保留原样作参考。
            </p>
          </div>
        </template>
        <div v-else class="ct-empty">← 从左侧目录选一道题</div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, onMounted, watch, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { GROUPS, ITEMS, BANK_VERSION } from './ctrain-data';
import { kGet, kSet, vocabLoad, vocabFlushOnLeave } from '@/api/vocabSync';

const router = useRouter();

const listEl = ref(null);
const contentEl = ref(null);
const codeEl = ref(null);

const doneSet = reactive({});
const openGroups = reactive({});
const openAlts = reactive({});
const curNo = ref(ITEMS.length ? ITEMS[0].no : 0);
const altLabel = (i) => ['一', '二', '三', '四'][i] || String(i + 1);
function toggleAlt(i) { openAlts[i] = !openAlts[i]; }
function resetAlts() { for (const k of Object.keys(openAlts)) delete openAlts[k]; }

const cur = computed(() => ITEMS.find((x) => x.no === curNo.value) || null);
const doneCount = computed(() => Object.keys(doneSet).filter((k) => doneSet[k]).length);
const pct = computed(() => (ITEMS.length ? Math.round((doneCount.value / ITEMS.length) * 100) : 0));

const groups = computed(() => {
  const bucket = new Map();
  for (const it of ITEMS) {
    if (!bucket.has(it.g)) bucket.set(it.g, []);
    bucket.get(it.g).push(it);
  }
  const order = GROUPS.filter((g) => bucket.has(g));
  for (const g of bucket.keys()) if (!order.includes(g)) order.push(g);
  return order.map((name) => {
    const items = bucket.get(name);
    return { name, items, n: items.length, done: items.filter((x) => doneSet[x.no]).length };
  });
});

function isOpen(name) { return openGroups[name] !== false; }
function toggleGroup(name) { openGroups[name] = !isOpen(name); }

function select(no) {
  resetAlts();
  curNo.value = no;
  kSet('ct_prev', no);
  if (contentEl.value) contentEl.value.scrollTop = 0;
}
function toggleDone(no) {
  doneSet[no] = doneSet[no] ? 0 : 1;
  kSet('ct_done', JSON.parse(JSON.stringify(doneSet)));
}
function goBack() {
  if (window.history && window.history.length > 1) window.history.back();
  else router.push('/home');
}
async function copyCode() {
  const el = codeEl.value;
  if (!el) return;
  const text = el.innerText;
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e2) { /* 忽略 */ }
    document.body.removeChild(ta);
  }
}

/* 当前题滚到目录视野中间（算 offsetTop，别用 scrollIntoView 连带滚祖先） */
function scrollActiveIntoView(smooth) {
  const list = listEl.value;
  if (!list) return;
  const el = list.querySelector('.ct-item.active');
  if (!el) return;
  const lr = list.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  if (er.top >= lr.top && er.bottom <= lr.bottom) return;
  const top = el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2;
  list.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
}
// flush:'post' —— 必须等 .active 打到 DOM 上再查
watch(curNo, () => { scrollActiveIntoView(true); }, { flush: 'post' });

onMounted(async () => {
  try { await vocabLoad(); } catch (e) { /* 离线用本地 */ }
  // 题库换版后题号体系变了：清掉旧版按 no 存的进度，避免「做过却显示没做 / 错位」
  const bankVer = kGet('ct_bank_ver', '');
  if (bankVer !== BANK_VERSION) {
    kSet('ct_done', {});
    kSet('ct_prev', 0);
    kSet('ct_bank_ver', BANK_VERSION);
  }
  const done = kGet('ct_done', null);
  if (done && typeof done === 'object') Object.assign(doneSet, done);
  const last = kGet('ct_prev', 0);
  if (last && ITEMS.some((x) => x.no === last)) curNo.value = last;
  await nextTick();
  scrollActiveIntoView(false);
});
onMounted(() => {
  window.addEventListener('beforeunload', () => {
    try { vocabFlushOnLeave(); } catch (e) { /* ignore */ }
  });
});
</script>

<style scoped>
.ct {
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 10px;
  color: var(--text);
}
.ct-view {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 330px minmax(0, 1fr);
  gap: 10px;
}

/* ===== 左：唯一目录 ===== */
.ct-dir {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--bg-tertiary);
  background: color-mix(in srgb, var(--accent) 12%, var(--bg-tertiary));
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(35, 46, 74, 0.05), 0 12px 30px -16px rgba(52, 66, 120, 0.28);
}
.ct-dir-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 13px 14px 12px;
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.1), rgba(var(--accent-rgb), 0.03));
  font-size: 13px;
}
.ct-dir-title {
  position: relative;
  padding-left: 9px;
  font-weight: 600;
  letter-spacing: 0.3px;
}
.ct-dir-title::before {
  content: '';
  position: absolute;
  left: 0; top: 50%;
  width: 3px; height: 13px;
  margin-top: -6.5px;
  border-radius: 2px;
  background: var(--accent);
}
.ct-dir-count {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
  font-size: 11px;
  font-weight: 500;
}
.ct-dir-prog {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px 10px;
  border-bottom: 1px solid var(--border);
}
.ct-prog-bar {
  flex: 1;
  height: 4px;
  border-radius: 999px;
  background: var(--border);
  overflow: hidden;
}
.ct-prog-bar i { display: block; height: 100%; border-radius: 999px; background: #10b981; transition: width 0.3s ease; }
.ct-prog-tx { flex: 0 0 auto; font-size: 11px; color: var(--muted); }

.ct-dir-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px 8px 12px;
}
.ct-grp-h {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 8px 8px 6px;
  border: 0;
  background: var(--bg-tertiary);
  background: color-mix(in srgb, var(--accent) 12%, var(--bg-tertiary));
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: var(--muted);
  cursor: pointer;
  text-align: left;
}.ct-grp-h .ui-svg { width: 10px; font-size: 9px; color: var(--muted); opacity: 0.65; }
.ct-grp-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ct-grp-n { flex: 0 0 auto; font-size: 10.5px; font-weight: 400; color: var(--muted); opacity: 0.7; }
.ct-grp-n.done { color: #10b981; opacity: 1; font-weight: 500; }
.ct-grp-body { display: flex; flex-direction: column; gap: 1px; padding-bottom: 4px; }

.ct-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease, box-shadow 0.14s ease;
}
.ct-item:hover { background: var(--bg-secondary); }
.ct-item.active {
  background: var(--bg-secondary);
  box-shadow: inset 3px 0 0 var(--accent), 0 1px 2px rgba(35, 46, 74, 0.06);
}
.ct-check {
  flex: 0 0 auto;
  width: 15px; height: 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1.5px solid var(--border);
  background: var(--bg-secondary);
  color: transparent;
  font-size: 8px;
  opacity: 0.55;
  transition: opacity 0.14s ease, background-color 0.14s ease, border-color 0.14s ease;
}
.ct-check.done { background: #10b981; border-color: #10b981; color: #fff; opacity: 1; }
.ct-item:hover .ct-check, .ct-item.active .ct-check { opacity: 1; }
.ct-no {
  flex: 0 0 auto;
  width: 22px;
  font-size: 11px;
  color: var(--muted);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.ct-item.active .ct-no { color: var(--accent); }
.ct-tt {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ct-item.active .ct-tt { color: var(--accent); font-weight: 600; }

.ct-dir-foot {
  flex: 0 0 auto;
  padding: 9px;
  border-top: 1px solid var(--border);
  background: rgba(var(--accent-rgb), 0.04);
}
.ct-back {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-secondary);
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}
.ct-back:hover { border-color: var(--accent); color: var(--accent); background: rgba(var(--accent-rgb), 0.06); }

/* ===== 右：内容 ===== */
.ct-content {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--bg-secondary);
  background: color-mix(in srgb, var(--accent) 2%, var(--bg-secondary));
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 0;
  box-shadow: 0 1px 2px rgba(35, 46, 74, 0.05), 0 14px 38px -18px rgba(52, 66, 120, 0.3);
  --ct-measure: 1000px;
  --ct-pad: 30px;
}
.ct-head {
  margin: 0 0 20px;
  padding: 20px 0 16px;
  border-bottom: 1px solid var(--border);
  background:
    radial-gradient(620px 150px at 0% 0%, rgba(var(--accent-rgb), 0.12), transparent 72%),
    linear-gradient(180deg, rgba(var(--accent-rgb), 0.05), rgba(var(--accent-rgb), 0));
  position: relative;
}
.ct-head::after {
  content: '';
  position: absolute;
  left: max(var(--ct-pad), calc((100% - var(--ct-measure)) / 2 + var(--ct-pad)));
  bottom: -1px;
  width: 64px; height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--accent), rgba(var(--accent-rgb), 0.12));
}
.ct-head-inner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  width: 100%;
  max-width: var(--ct-measure);
  margin: 0 auto;
  padding: 0 var(--ct-pad);
  box-sizing: border-box;
}
.ct-title {
  margin: 0 0 8px;
  font-size: 21px;
  font-weight: 600;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ct-title-no {
  display: inline-block;
  margin-right: 10px;
  padding: 1px 9px;
  border-radius: 7px;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent);
  font-size: 13px;
  font-weight: 600;
  vertical-align: 3px;
}
.ct-meta { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
.ct-chip {
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  font-size: 11.5px;
  color: var(--muted);
}
.ct-chip.grp { background: rgba(var(--accent-rgb), 0.08); border-color: rgba(var(--accent-rgb), 0.2); color: var(--accent); }
.ct-chip.warn { background: rgba(217, 119, 6, 0.1); border-color: rgba(217, 119, 6, 0.28); color: #b45309; }
.ct-actions { display: flex; gap: 8px; flex: 0 0 auto; }
.ct-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-tertiary);
  color: var(--muted);
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}
.ct-btn:hover { border-color: var(--accent); color: var(--accent); }
.ct-btn.on {
  border-color: rgba(16, 185, 129, 0.5);
  background: rgba(16, 185, 129, 0.09);
  color: #059669;
}

.ct-body {
  max-width: var(--ct-measure);
  margin: 0 auto;
  padding: 0 var(--ct-pad) 34px;
  box-sizing: border-box;
}
.ct-sec { margin-bottom: 22px; }
.ct-sec h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.3px;
  color: var(--text);
}
.ct-dot {
  width: 4px; height: 13px;
  border-radius: 2px;
  background: var(--accent);
  opacity: 0.75;
}
.ct-mini {
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  font-size: 10.5px;
  font-weight: 400;
  color: var(--muted);
}
.ct-text {
  margin: 0;
  font-size: 15px;
  line-height: 1.85;
  color: var(--text-secondary);
  white-space: pre-wrap;
}
.ct-text :deep(b) { color: var(--text); font-weight: 600; }
.ct-text :deep(code) {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
  font-family: Consolas, 'Courier New', monospace;
  font-size: 13.5px;
}

/* 代码：深色 IDE 块，跟 408 讲次页同一套着色变量 */
.ct-code {
  margin: 0;
  padding: 16px 18px;
  border-radius: 12px;
  background: linear-gradient(180deg, #232647, #1e2044);
  color: #e8eaff;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 13.5px;
  line-height: 1.72;
  overflow-x: auto;
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.22);
}
.ct-code :deep(.kw) { color: #c792ea; }
.ct-code :deep(.ty) { color: #82aaff; }
.ct-code :deep(.fn) { color: #ffcb6b; }
.ct-code :deep(.cm) { color: #6b7396; font-style: italic; }
.ct-code :deep(.st) { color: #c3e88d; }
.ct-code :deep(.num-l) { color: #f78c6c; }

.ct-out {
  margin: 0;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--border);
  border-left: 3px solid rgba(var(--accent-rgb), 0.35);
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-family: Consolas, 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.7;
  overflow-x: auto;
  max-height: 460px;
  white-space: pre-wrap;
}
.ct-note {
  display: flex;
  gap: 8px;
  margin: 0 0 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(var(--accent-rgb), 0.06);
  border: 1px solid rgba(var(--accent-rgb), 0.16);
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-secondary);
}.ct-note .ui-svg { margin-top: 3px; color: var(--accent); }
.ct-empty { text-align: center; color: var(--muted); padding: 80px 24px; font-size: 14px; }

/* ===== 详解：一步步引导 + 自查 + 换一种解法 ===== */
.ct-detail { padding-top: 4px; }
.ct-detail-lead {
  margin: 0 0 16px;
  padding: 13px 16px;
  border-radius: 12px;
  border: 1px solid rgba(var(--accent-rgb), 0.18);
  border-left: 3px solid var(--accent);
  background: rgba(var(--accent-rgb), 0.055);
  font-size: 14.5px;
  line-height: 1.85;
  color: var(--text-secondary);
}
.ct-steps { list-style: none; margin: 0 0 18px; padding: 0; display: flex; flex-direction: column; gap: 9px; }
.ct-step {
  display: flex;
  gap: 12px;
  padding: 12px 15px 12px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-tertiary);
}
.ct-step-n {
  flex: 0 0 auto;
  width: 25px; height: 25px;
  margin-top: 1px;
  border-radius: 50%;
  display: grid; place-items: center;
  background: rgba(var(--accent-rgb), 0.13);
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.ct-step-txt {
  flex: 1; min-width: 0;
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-secondary);
  white-space: pre-wrap;
}
.ct-step-txt :deep(b) { color: var(--text); font-weight: 700; }
.ct-step-txt :deep(code) {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
  font-family: Consolas, 'Courier New', monospace;
  font-size: 13px;
}
.ct-checklist {
  margin-bottom: 20px;
  padding: 13px 16px;
  border: 1px dashed rgba(var(--accent-rgb), 0.3);
  border-radius: 12px;
  background: rgba(var(--accent-rgb), 0.035);
}
.ct-checklist-h {
  display: flex; align-items: center; gap: 7px;
  margin-bottom: 8px;
  font-size: 13px; font-weight: 600; color: var(--accent);
}
.ct-checklist-item {
  display: flex; gap: 8px; align-items: baseline;
  font-size: 13px; line-height: 1.8; color: var(--text-secondary);
}.ct-checklist-item .ui-svg { font-size: 11px; color: var(--muted); }
.ct-alts { border-top: 1px solid var(--border); padding-top: 14px; }
.ct-alts-h {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  margin-bottom: 10px;
  font-size: 13.5px; font-weight: 600; color: var(--text);
}.ct-alts-h .ui-svg { color: var(--accent); }
.ct-alts-h em {
  font-style: normal; font-size: 11px; font-weight: 400; color: var(--muted);
  padding: 2px 8px; border-radius: 999px; background: var(--bg-tertiary);
}
.ct-alt {
  margin-bottom: 8px;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  background: var(--bg-tertiary);
}
.ct-alt-h {
  display: flex; align-items: center; gap: 10px;
  width: 100%; padding: 11px 14px;
  border: 0; background: transparent;
  font-family: inherit; text-align: left; cursor: pointer;
  color: var(--text);
  transition: background-color 0.15s ease;
}
.ct-alt-h:hover { background: rgba(var(--accent-rgb), 0.06); }
.ct-alt-badge {
  flex: 0 0 auto;
  padding: 3px 9px; border-radius: 7px;
  background: rgba(var(--accent-rgb), 0.13);
  color: var(--accent);
  font-size: 11px; font-weight: 700;
}
.ct-alt-name { flex: 1; min-width: 0; font-size: 13.5px; font-weight: 600; }.ct-alt-h > .ui-svg { color: var(--muted); font-size: 11px; }
.ct-alt-body { padding: 2px 14px 14px; border-top: 1px solid var(--border); }
.ct-alt-body .ct-text { font-size: 14px; margin: 12px 0; }
.ct-code-alt { font-size: 13px; padding: 14px 16px; }
.ct-out-alt { margin-top: 10px; max-height: 260px; font-size: 12.5px; }
.ct-alt-body .ct-note { margin: 10px 0 0; font-size: 12.5px; }


@media (max-width: 1000px) {
  .ct { height: auto; padding: 10px 10px 40px; }
  .ct-view { display: block; }
  .ct-dir { max-height: 46vh; margin-bottom: 10px; }
  .ct-content { overflow: visible; --ct-pad: 18px; --ct-measure: 100%; }
  .ct-head { padding: 16px 0 14px; }
  .ct-head-inner { flex-wrap: wrap; }
  .ct-actions { width: 100%; margin-top: 8px; }
}
@media (max-width: 640px) {
  /* 手机上目录再高就把题目正文顶到第二屏：30vh 大约露出两组，
     列表内部照样能滚，想翻题不必离开当前页。 */
  .ct-dir { max-height: 30vh; }
  /* 列表行的点击区从 ~30px 抬到 42px，符合手指点按；行高不影响目录总高。 */
  .ct-item { min-height: 42px; padding: 10px 9px; }
  .ct-content { --ct-pad: 14px; }
  .ct-title { font-size: 19px; }
  .ct-text { font-size: 14.5px; }
  .ct-code { font-size: 12.5px; padding: 13px 14px; }
}
</style>
