<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 「学习」tab —— 课程首页
 *
 * 结构照搬小程序 `pages/course/index`：
 *   ① 概览卡（已学小节 N / M + 一句进度话 + 全书章/节数）
 *   ② 搜索框（本地过滤小节标题）
 *   ③ 章节卡列表（章号 / 标题 / done-total / 折叠箭头 / 底部进度带）
 *      展开后是小节行（完成勾 + 标题 + 「继续」标记）
 *   ④ 页脚：全书 N 章 M 节
 *
 * ⚠️ 阅读正文仍是 `/course?sec=xxx`（CourseView），本页只做「选哪一节」。
 *    点小节 → 拼对应模块的 path（语法 /course、C语言 /c、翻译），别写死 /course。
 */
import { ref, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import http from '@/api/http';
import { useSiteStore } from '@/stores/siteStore';
import { modulesForSite } from '@/data/courseModules';
import { resumeLatest, resumeOf } from '@/lib/courseResume';

const router = useRouter();
const siteStore = useSiteStore();

const loading = ref(true);
const loadError = ref('');
const chapters = ref([]);
const completed = ref(new Set());
const openSet = ref(new Set());
const query = ref('');

const mods = computed(() => modulesForSite(siteStore.siteKey));
const curIndex = ref(0);
const curMod = computed(() => mods.value[curIndex.value] || mods.value[0] || null);

/** 所有小节（扁平化） */
const flatSections = computed(() =>
  chapters.value.flatMap((ch) => (ch.sections || []).map((s) => ({ ...s, chTitle: ch.title, folder: ch.folder })))
);
const totalSections = computed(() => flatSections.value.length);
const doneSections = computed(() => flatSections.value.filter((s) => completed.value.has(s.id)).length);
const percent = computed(() => (totalSections.value ? Math.round((doneSections.value / totalSections.value) * 100) : 0));

const heroSay = computed(() => {
  if (!totalSections.value) return '还没有课程内容。';
  if (doneSections.value >= totalSections.value) return '全书都过完了，可以回头把易错的地方再看一遍。';
  if (doneSections.value === 0) {
    return siteStore.siteKey === 'clang'
      ? '从第一节开始，把 C 语言一点点啃下来。'
      : '从第一节开始，把语感一点点攒起来。';
  }
  return `还剩 ${totalSections.value - doneSections.value} 节，按自己的节奏来。`;
});
const heroMeta = computed(() => `${chapters.value.length} 章 · ${totalSections.value} 节`);

/** 断点：优先当前模块的本地记录，其次全站最近，最后用服务端 lastSection 兜底
 *  （换设备/清缓存后本地没有记录，只有服务端那份）。 */
const serverLast = ref('');
const lastSectionId = computed(() => {
  const m = curMod.value && curMod.value.module;
  const r = (m && resumeOf(m)) || resumeLatest(siteStore.siteKey);
  return (r && r.sectionId) || serverLast.value || '';
});
const lastSection = computed(() => flatSections.value.find((s) => s.id === lastSectionId.value) || null);

/** 「继续学习」的目标：断点 → 第一个没学完的 → 第一节。
 *  ⚠️ 不能只判断点：换设备/清缓存后断点可能为空，但用户明明还有没学完的节，
 *     按钮直接不显示会让人以为课程是空的。 */
const nextSection = computed(() =>
  lastSection.value
  || flatSections.value.find((s) => !completed.value.has(s.id))
  || flatSections.value[0]
  || null
);
const nextHint = computed(() => {
  if (!nextSection.value) return '';
  return lastSection.value ? nextSection.value.title : '从「' + nextSection.value.title + '」开始';
});

/** 搜索：只在标题里找（全文搜索走课程页里的搜索，这里保持轻量） */
const results = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return [];
  return flatSections.value.filter((s) => (s.title || '').toLowerCase().includes(q) || (s.chTitle || '').toLowerCase().includes(q)).slice(0, 40);
});

function doneIn(ch) {
  return (ch.sections || []).filter((s) => completed.value.has(s.id)).length;
}
function pctIn(ch) {
  const n = (ch.sections || []).length;
  return n ? Math.round((doneIn(ch) / n) * 100) : 0;
}
function stateOf(ch) {
  const n = (ch.sections || []).length;
  if (!n) return 'todo';
  const d = doneIn(ch);
  if (d === n) return 'done';
  return d > 0 ? 'doing' : 'todo';
}

function toggle(ch) {
  const key = ch.folder || ch.id;
  const next = new Set(openSet.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  openSet.value = next;
}

function goSection(sec) {
  const mod = curMod.value;
  const path = (mod && mod.path) || '/course';
  router.push(`${path}?sec=${encodeURIComponent(sec.id)}`);
}

function goContinue() {
  if (nextSection.value) goSection(nextSection.value);
}

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    // ⚠️ 站点 key 在 AppShell 的 bootstrapAll() 里异步下发，本页 onMounted 时它还是空的。
    //    空 key → modulesForSite() 回退全量 → curMod 变成「语法」→ 只授权 clang 的账号
    //    拿 /api/chapters?module=语法 得到 [] → 学习 tab 看起来「没有课程内容」。
    //    所以加载前先等站点配置到位；bootstrap 与本页并发时也由下面的 watch 再拉一次。
    if (!siteStore.loaded) {
      try { await siteStore.loadSiteConfig(); } catch (e) { loadError.value = '站点配置没读到，请重试。'; }
    }
    const mod = curMod.value ? curMod.value.module : '';
    const [chs, pg, ud] = await Promise.all([
      http('/api/chapters' + (mod ? '?module=' + encodeURIComponent(mod) : '')),
      http('/api/progress').catch(() => ({ completed: [] })),
      http('/api/user-data').catch(() => null),
    ]);
    chapters.value = Array.isArray(chs) ? chs : [];
    completed.value = new Set((pg && pg.completed) || []);
    // 服务端断点兜底（换设备 / 清缓存后本地没有记录）
    serverLast.value = (ud && ud.lastSection) || '';

    // 默认展开：断点所在章；没有断点就展开第一章
    const target = flatSections.value.find((s) => s.id === lastSectionId.value);
    const owner = target
      ? chapters.value.find((c) => (c.sections || []).some((s) => s.id === target.id))
      : chapters.value[0];
    if (owner) openSet.value = new Set([owner.folder || owner.id]);
  } catch (e) {
    chapters.value = [];
    loadError.value = '目录没加载出来，点下面的按钮重试。';
  } finally {
    loading.value = false;
  }
}

function pickMod(i) {
  if (i === curIndex.value) return;
  curIndex.value = i;
  query.value = '';
  openSet.value = new Set();
  load();
}

onMounted(load);

// bootstrapAll() 与本页并发：key 从空变成真实站点时，模块列表会跟着变，必须重新拉目录。
// 只认「空 → 有值」这一次，避免用户手动切模块时被 watch 覆盖。
watch(
  () => siteStore.siteKey,
  (key, old) => { if (key && !old) load(); }
);
</script>

<template>
  <div class="study-view">
    <!-- 模块切换（只有一个模块时不显示） -->
    <div v-if="mods.length > 1" class="sv-mods">
      <button
        v-for="(m, i) in mods" :key="m.module" type="button"
        class="sv-mod" :class="{ on: i === curIndex }" @click="pickMod(i)"
      >{{ m.label }}</button>
    </div>

    <!-- ① 概览卡 -->
    <div class="sv-hero">
      <div class="sv-spine"><i :style="{ height: percent + '%' }"></i></div>
      <div class="sv-hero-txt">
        <div class="sv-hero-top">
          <span class="sv-lbl">已学小节</span>
          <span class="sv-big"><b>{{ doneSections }}</b><em>/ {{ totalSections }}</em></span>
        </div>
        <p class="sv-say">{{ heroSay }}</p>
        <p class="sv-meta">{{ heroMeta }}</p>
      </div>
    </div>

    <!-- 继续学习 -->
    <button v-if="nextSection" type="button" class="sv-continue" @click="goContinue">
      <span class="sv-continue-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-play"/></svg></span>
      <span class="sv-continue-tx">
        <b>继续学习</b>
        <small>{{ nextHint }}</small>
      </span>
      <svg class="ui-svg sv-continue-go" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
    </button>

    <!-- ② 搜索 -->
    <div class="sv-search">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
      <input v-model="query" type="search" placeholder="搜小节名，比如「虚拟语气」" />
      <button v-if="query" type="button" @click="query = ''">清空</button>
    </div>

    <!-- 搜索结果 -->
    <div v-if="query.trim()" class="sv-results">
      <div v-if="!results.length" class="sv-empty">没找到「{{ query }}」，换个词试试。</div>
      <button v-for="r in results" :key="r.id" type="button" class="sv-result" @click="goSection(r)">
        <span class="sv-result-t">{{ r.title }}</span>
        <span class="sv-result-c">{{ r.chTitle }}</span>
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
      </button>
    </div>

    <!-- ③ 章节列表 -->
    <template v-else>
      <div v-if="loading" class="sv-loading">加载目录中…</div>
      <div v-else-if="loadError" class="sv-empty">
        {{ loadError }}
        <button type="button" class="sv-retry" @click="load">重试</button>
      </div>
      <div v-else-if="!chapters.length" class="sv-empty">暂无课程内容</div>

      <div
        v-for="(ch, i) in chapters" :key="ch.id"
        class="sv-chapter" :class="'st-' + stateOf(ch)"
      >
        <i class="sv-ch-spine"></i>

        <button type="button" class="sv-ch-head" @click="toggle(ch)">
          <span class="sv-ch-no">{{ i + 1 }}</span>
          <span class="sv-ch-title">{{ ch.title }}</span>
          <span class="sv-ch-progress" :class="stateOf(ch)">{{ doneIn(ch) }}/{{ (ch.sections || []).length }}</span>
          <svg class="ui-svg sv-ch-chev" :class="{ open: openSet.has(ch.folder || ch.id) }" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-down"/></svg>
        </button>

        <div v-if="openSet.has(ch.folder || ch.id)" class="sv-secs">
          <button
            v-for="sec in ch.sections" :key="sec.id" type="button"
            class="sv-sec" :class="{ done: completed.has(sec.id), cur: sec.id === lastSectionId }"
            @click="goSection(sec)"
          >
            <span class="sv-check" :class="{ on: completed.has(sec.id) }">
              <svg class="ui-svg" v-if="completed.has(sec.id)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
            </span>
            <span class="sv-sec-t">{{ sec.title }}</span>
            <span v-if="sec.id === lastSectionId" class="sv-sec-go">继续</span>
          </button>
        </div>

        <div class="sv-band"><i :style="{ width: pctIn(ch) + '%' }"></i></div>
      </div>

      <div v-if="chapters.length" class="sv-end">全书 {{ chapters.length }} 章 · {{ totalSections }} 节</div>
    </template>
  </div>
</template>

<style scoped>
.study-view {
  max-width: 760px;
  margin: 0 auto;
  padding: 4px 0 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 模块胶囊 */
.sv-mods { display: flex; gap: 8px; }
.sv-mod {
  min-height: 36px; padding: 0 14px;
  border: 1px solid var(--border); border-radius: 99px;
  background: var(--surface); color: var(--muted);
  font-size: 13px; font-family: inherit; cursor: pointer;
}
.sv-mod.on { color: #fff; background: var(--accent); border-color: var(--accent); font-weight: 700; }

/* ① 概览卡 */
.sv-hero {
  position: relative;
  display: flex; gap: 14px;
  padding: 16px 16px 16px 20px;
  border: 1px solid var(--border); border-radius: 16px;
  background: var(--surface);
  box-shadow: 0 1px 3px rgba(15, 23, 42, .04), 0 8px 24px rgba(15, 23, 42, .05);
  overflow: hidden;
}
.sv-spine {
  position: absolute; left: 8px; top: 14px; bottom: 14px; width: 3px;
  border-radius: 99px; background: var(--hover); overflow: hidden;
}
.sv-spine i { display: block; width: 100%; background: var(--accent); transition: height .3s ease; }
.sv-hero-txt { flex: 1; min-width: 0; }
.sv-hero-top { display: flex; align-items: baseline; gap: 10px; }
.sv-lbl { font-size: 12.5px; color: var(--muted); }
.sv-big { margin-left: auto; }
.sv-big b { font-size: 24px; font-weight: 800; color: var(--text); }
.sv-big em { font-style: normal; font-size: 13px; color: var(--muted); margin-left: 2px; }
.sv-say { margin: 8px 0 0; font-size: 13.5px; color: var(--text); line-height: 1.6; }
.sv-meta { margin: 4px 0 0; font-size: 12px; color: var(--muted); }

/* 继续学习 */
.sv-continue {
  display: flex; align-items: center; gap: 12px;
  width: 100%; min-height: 58px; padding: 10px 14px;
  border: 1px solid var(--border); border-radius: 14px;
  background: var(--surface); text-align: left;
  font-family: inherit; color: var(--text); cursor: pointer;
}
.sv-continue:active { background: var(--hover); }
.sv-continue-ic {
  flex: none; width: 32px; height: 32px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 11px; color: #fff; background: var(--accent);
}
.sv-continue-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.sv-continue-tx b { font-size: 14px; }
.sv-continue-tx small { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sv-continue-go { flex: none; font-size: 11px; color: var(--muted); }

/* ② 搜索 */
.sv-search {
  display: flex; align-items: center; gap: 8px;
  height: 44px; padding: 0 14px;
  border: 1px solid var(--border); border-radius: 14px; background: var(--surface);
}.sv-search > .ui-svg { font-size: 13px; color: var(--muted); }
.sv-search input {
  flex: 1; min-width: 0; height: 100%; border: 0; outline: none; background: transparent;
  font-size: 14px; color: var(--text); font-family: inherit;
}
.sv-search input::placeholder { color: var(--muted); }
.sv-search button { border: 0; background: none; color: var(--muted); font-size: 12.5px; font-family: inherit; cursor: pointer; }

.sv-results { display: flex; flex-direction: column; }
.sv-result {
  display: flex; align-items: center; gap: 10px;
  min-height: 48px; padding: 8px 14px;
  border: 0; border-bottom: 1px solid var(--border);
  background: transparent; text-align: left; font-family: inherit; color: var(--text); cursor: pointer;
}
.sv-result-t { flex: 1; min-width: 0; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sv-result-c { flex: none; font-size: 11.5px; color: var(--muted); }.sv-result .ui-svg { flex: none; font-size: 11px; color: var(--muted); }

/* ③ 章节卡 */
.sv-chapter {
  position: relative;
  border: 1px solid var(--border); border-radius: 14px; background: var(--surface);
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(15, 23, 42, .04);
}
/* 左侧状态色带：完成绿 / 进行中靛 / 未开始灰 */
.sv-ch-spine {
  position: absolute; left: 0; top: 0; bottom: 0; width: 3px; display: block;
  background: var(--border);
}
.sv-chapter.st-done .sv-ch-spine { background: #10b981; }
.sv-chapter.st-doing .sv-ch-spine { background: var(--accent); }

.sv-ch-head {
  display: flex; align-items: center; gap: 10px;
  width: 100%; min-height: 54px; padding: 10px 14px 10px 16px;
  border: 0; background: transparent; text-align: left;
  font-family: inherit; color: var(--text); cursor: pointer;
}
.sv-ch-no {
  flex: none; width: 24px; height: 24px; border-radius: 8px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 11.5px; font-weight: 700; color: var(--muted); background: var(--hover);
}
.sv-ch-title {
  flex: 1; min-width: 0; font-size: 14.5px; font-weight: 700;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.sv-ch-progress { flex: none; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
.sv-ch-progress.done { color: #10b981; }
.sv-ch-chev { flex: none; font-size: 11px; color: var(--muted); transition: transform .2s ease; }
.sv-ch-chev.open { transform: rotate(180deg); }

.sv-secs { padding: 0 0 6px 16px; }
.sv-sec {
  display: flex; align-items: center; gap: 10px;
  width: 100%; min-height: 44px; padding: 6px 14px 6px 10px;
  border: 0; background: transparent; text-align: left;
  font-family: inherit; color: var(--text); cursor: pointer;
  border-radius: 10px;
}
.sv-sec:active { background: var(--hover); }
.sv-check {
  flex: none; width: 18px; height: 18px; border-radius: 50%;
  border: 1.5px solid var(--border);
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 9px; color: #fff;
}
.sv-check.on { background: #10b981; border-color: #10b981; }
.sv-sec-t { flex: 1; min-width: 0; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sv-sec.done .sv-sec-t { color: var(--muted); }
.sv-sec.cur .sv-sec-t { color: var(--accent); font-weight: 700; }
.sv-sec-go {
  flex: none; font-size: 11px; font-weight: 700; color: var(--accent);
  padding: 2px 7px; border-radius: 99px;
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}

/* 章底进度带 */
.sv-band { height: 3px; background: var(--hover); }
.sv-band i { display: block; height: 100%; background: #10b981; transition: width .3s ease; }
.sv-chapter.st-doing .sv-band i { background: var(--accent); }

.sv-end { text-align: center; font-size: 12px; color: var(--muted); padding: 6px 0 2px; }
.sv-loading, .sv-empty {
  padding: 28px 14px; text-align: center; font-size: 13px; color: var(--muted);
}
.sv-retry {
  display: block; margin: 10px auto 0;
  padding: 8px 20px; border: 1px solid var(--border); border-radius: 99px;
  background: var(--surface); color: var(--accent);
  font: inherit; font-weight: 700; cursor: pointer;
}
</style>
