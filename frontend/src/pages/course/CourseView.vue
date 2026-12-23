<template>
  <div class="course-view">
    <!-- 手机端：目录浮层的遮罩，点空白收起 -->
    <div v-if="isMobile && dirOpen" class="m-tree-mask" @click="dirOpen = false"></div>

    <!-- 章节树：桌面是常驻卡片；手机是从顶部滑出的浮层（点目录条唤出） -->
    <aside class="tree-pane" :class="{ 'm-open': dirOpen }">
      <div class="tree-header">
        <button class="course-back" title="返回" @click="goBack"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回</button>
        <span class="tree-title">目录</span>
        <!-- 当前课程：**一个按钮**，点开才出选择层。
             不再平铺成一排（课程一多就挤不下），切换 = 换路由（可收藏/可刷新）。 -->
        <button
          class="course-cur" :style="{ '--tone': currentModule.cover.tone }"
          :title="'当前：' + currentModule.label + '课程 · 点击切换'"
          aria-haspopup="dialog" :aria-expanded="pickerOpen"
          @click="openPicker"
        >
          <span class="cc-chip"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(currentModule.cover.icon)"/></svg></span>
          <span class="cc-cur-name">{{ currentModule.label }}</span>
          <svg class="ui-svg cc-cur-caret" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-down"/></svg>
        </button>
        <span v-if="chapters.length" class="tree-count">{{ sections.length }} 节</span>
      </div>
      <div class="tree-search">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
        <input v-model="query" placeholder="搜索章节 / 全文" />
        <button v-if="query" class="tree-search-clear" @click="query = ''"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
      </div>

      <div class="tree-scroll">
      <!-- 搜索结果 -->
      <div v-if="query.trim()" class="search-panel">
        <div v-if="searching" class="search-state"><svg class="ui-svg ui-spin" aria-hidden="true"><use href="/icons/nav-icons.svg#i-spinner"/></svg> 搜索中…</div>
        <div v-else-if="!searchResults.length" class="search-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg> 未找到结果</div>
        <button
          v-for="r in searchResults" :key="r.sectionId"
          class="search-item" @click="pickResult(r)"
        >
          <span class="si-badge"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(r.type === 'title' ? 'tag' : 'file-lines')"/></svg></span>
          <span class="si-body">
            <span class="si-title">{{ r.secTitle || r.title }}</span>
            <span class="si-sub">{{ r.chTitle || r.chapter }}</span>
            <span v-if="r.type !== 'title' && r.snippet" class="si-snippet" v-html="highlight(r.snippet)"></span>
          </span>
        </button>
      </div>

      <template v-else>
        <div v-if="loading" class="placeholder">加载目录中…</div>
        <div v-else-if="error" class="placeholder error">{{ error }}</div>
        <div v-else class="tree">
        <div v-for="g in grouped" :key="g.name" class="grp" :class="{ flat: !g.name }">
          <!-- 组：手风琴，一次只展开一个。组内章名平铺，章自己只折叠"节"。
               这样任何时刻侧边栏最多 = 4 条组标题 + 当前组的几个章名，不会溢出。 -->
          <button v-if="g.name" class="grp-head" type="button" @click="toggleGroup(g.name)">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(openGroups.has(g.name) ? 'chevron-down' : 'chevron-right')"/></svg>
            <span class="grp-title">{{ g.name }}</span>
            <span class="grp-count">{{ g.chapters.length }} 章 · {{ grpSections(g) }} 节</span>
          </button>
          <div class="grp-body" v-show="openGroups.has(g.name) || !g.name">
            <div v-for="ch in g.chapters" :key="ch.id" class="ch-item" :class="{ 'is-current': isCurrentChapter(ch) }">
              <!-- 章行：左侧状态圆点（已完成绿 / 进行中半环 / 未开始空心）+ 章名 +
                   右侧进度（未开始的章不显示 0/x，省掉一列噪音）+ 折叠箭头 -->
              <button class="ch-head" @click="toggleChapter(ch)">
                <svg class="ui-svg ch-dot" aria-hidden="true"><use :href="iconHref(chState(ch))"/></svg>
                <span class="ch-title">{{ ch.title }}</span>
                <span v-if="chState(ch) !== 'todo'" class="ch-progress">
                  {{ chState(ch) === 'done' ? '✓' : doneInChapter(ch).done + '/' + ch.sections.length }}
                </span>
                <svg class="ui-svg ch-cv" aria-hidden="true"><use :href="iconHref(openChapters.has(ch.id) ? 'chevron-down' : 'chevron-right')"/></svg>
              </button>
              <div v-if="openChapters.has(ch.id)" class="ch-sections">
                <button
                  v-for="sec in ch.sections"
                  :key="sec.id"
                  class="sec-item"
                  :class="{ active: sectionId === sec.id }"
                  @click="openSection(sec)"
                >
                  <span class="sec-check" :class="{ done: completed.has(sec.id) }" @click.stop="toggleComplete(sec)">
                    <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(completed.has(sec.id) ? 'check' : 'circle-notch')"/></svg>
                  </span>
                  <span class="sec-title">{{ sec.title }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      </template>
      </div>
    </aside>

    <!-- 手机端：目录入口 + 当前小节名（桌面不渲染） -->
    <div v-if="isMobile" class="m-dirbar">
      <button type="button" class="m-dir-btn" @click="dirOpen = true">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-ul"/></svg> 目录 · {{ sections.length }} 节
      </button>
      <span class="m-dir-cur">{{ (content && content.title) || '选一节开始' }}</span>
    </div>

    <!-- 内容区 -->
    <section class="content-pane">
      <template v-if="loadingContent">
        <div class="placeholder">加载内容中…</div>
      </template>
      <template v-else-if="content">
        <div class="content-head">
          <div>
            <!-- 章名做眉标：原来章名是拼在 H1 里（「排错与速查 · 老手坑·类型与内存」），
                 和页头 h2 重复成两块大标题。现在拆成「小字章名 + 大字节名」。 -->
            <div v-if="content.chapterTitle" class="content-eyebrow">{{ content.chapterTitle }}</div>
            <h2 class="content-title">{{ content.title }}</h2>
            <span class="content-status" :class="isCompleted ? 'done' : ''">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(isCompleted ? 'check-circle' : 'circle')"/></svg>
              {{ isCompleted ? '已学完' : '未标记' }}
            </span>
            <span class="study-chip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-hourglass-half"/></svg> 本节已学 {{ liveMinutes }} 分钟</span>
          </div>
          <div class="head-actions">
            <button
              class="btn bookmark-toggle" :class="{ active: isBookmarked }"
              @click="toggleBookmark" :title="isBookmarked ? '移除书签' : '添加书签'"
            >
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(isBookmarked ? 'bookmark' : 'bookmark')"/></svg>
              {{ isBookmarked ? '已收藏' : '收藏' }}
            </button>
            <button class="btn" :class="isCompleted ? 'btn-ghost' : 'btn-primary'" @click="toggleComplete(currentSection)">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(isCompleted ? 'undo' : 'check')"/></svg>
              {{ isCompleted ? '取消完成' : '标记完成' }}
            </button>
          </div>
        </div>
        <article class="content-body markdown-body" v-html="content.html"></article>

        <!-- 上一篇 / 下一篇（置于文档正文之后） -->
        <nav class="pn-nav">
          <button class="pn-btn" :disabled="!prevSection" @click="openSection(prevSection)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 上一篇
          </button>
          <button class="pn-btn" :disabled="!nextSection" @click="openSection(nextSection)">
            下一篇 <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg>
          </button>
        </nav>

        <!-- 笔记 -->
        <div class="note-block">
          <div class="note-head">
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-note-sticky"/></svg> 学习笔记</span>
            <span class="note-hint">自动保存</span>
          </div>
          <textarea v-model="note" placeholder="写下你的笔记，自动保存…"></textarea>
        </div>
      </template>
      <template v-else>
        <div class="placeholder empty">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book-open"/></svg>
          <p>从左侧选择一节开始学习</p>
        </div>
      </template>
    </section>

    <!-- 课程选择层：入口是「目录」旁的一个按钮，选本身只在这一层里。
         卡片式 + 封面，所以课程加到多少本都能排下（网格自动换行、可滚动）。 -->
    <div v-if="pickerOpen" class="cp-overlay" @click.self="closePicker">
      <div class="cp-panel" role="dialog" aria-modal="true" aria-label="切换课程">
        <div class="cp-head">
          <div class="cp-head-text">
            <div class="cp-title">切换课程</div>
            <div class="cp-sub">
              当前在「{{ currentModule.label }}」。切换后目录、搜索、进度都只算该课程 ——
              你已学过的小节不会丢，只是各课程分开计数。
            </div>
          </div>
          <button class="cp-close" title="关闭" @click="closePicker"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>

        <div class="cp-grid">
          <button
            v-for="m in courseModules" :key="m.module"
            class="cp-card" :class="{ active: m.module === courseModule, locked: isModuleLocked(m) }"
            @click="onModuleClick(m)"
          >
            <span class="cp-cover" :style="{ '--tone': m.cover.tone, '--deep': m.cover.deep }">
              <span class="cp-glyph" aria-hidden="true">{{ m.cover.glyph }}</span>
              <span class="cp-frame" aria-hidden="true"></span>
              <span class="cp-script">{{ m.cover.script }}</span>
              <span class="cp-mid">
                <span class="cp-main">{{ m.cover.main }}</span>
                <span class="cp-rule" aria-hidden="true"></span>
                <span class="cp-latin">{{ m.cover.latin }}</span>
              </span>
              <span class="cp-badge" v-if="m.module === courseModule">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg> 在读
              </span>
              <span class="cp-badge cp-lock" v-else-if="isModuleLocked(m)">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg> VIP
              </span>
            </span>
            <span class="cp-name">{{ m.label }}</span>
            <span class="cp-desc">{{ m.desc }}</span>
            <span class="cp-stat" v-if="moduleStat(m.module)">{{ moduleStat(m.module) }}</span>
          </button>
        </div>
        <p v-if="vipHint" class="cp-vip-hint"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg> {{ vipHint }}</p>
      </div>
    </div>
    </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import http from '@/api/http';
import { reportSaveFailed, reportSaveOk } from '@/network/saveHealth';
import { useExp } from '@/hud/exp';
import { enhanceMarkdown } from '@/lib/mdEnhance';
import { moduleInfo, rememberModule, modulesForSite } from '@/data/courseModules';
import { useSiteStore } from '@/stores/siteStore';
import { useUserStore } from '@/stores/userStore';
import { rememberSection, resumeOf, adoptServerResume } from '@/lib/courseResume';
import '@/markdown.css';
import './course.css';

function getLocalDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 按 studyRecords 逐日回溯算连击（与首页日历同一口径，断签不会沿用旧值） */
function calcStreakFromRecords(records, todayKey) {
  const rec = records || {};
  const has = (k) => (rec[k] || 0) > 0;
  const parts = String(todayKey).split('-').map(Number);
  const cursor = new Date(parts[0], parts[1] - 1, parts[2]);
  if (!has(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (has(getLocalDateKey(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export default {
  name: 'CourseView',
  setup() {
    const router = useRouter();
    const route = useRoute();
    // 本页服务于「哪个模块」由**路由的 meta.courseModule** 决定（模块表见 @/courseModules）：
    //   /course       → meta.courseModule = '语法'
    //   /translation  → meta.courseModule = '翻译'
    //   /c            → meta.courseModule = 'C语言'（C 语言站点）
    // 侧边栏只有「课程学习」一个入口，模块切换走「目录」旁的**当前课程按钮**
    // → 点开选择层（切换 = 换路由，所以刷新/收藏/前进后退都能回到同一个模块）。
    // ⚠️ 模块名必须与 knowledge/<site>/*/_meta.md 里的 `module:` 字段一致。
    // ⚠️ 模块列表**按当前站点过滤**（2026-10-17 加 C 语言站点后）：
    //    不过滤的话语法站的切换器里会冒出「C语言」，点进去在 grammar 内容里筛出 0 章。
    const siteStore = useSiteStore();
    const siteModules = computed(() => modulesForSite(siteStore.siteKey));
    const courseModule = computed(() => route.meta.courseModule || siteModules.value[0].module);
    const courseModules = siteModules;
    // 按钮与选择层都读它拿 label / 封面参数
    const currentModule = computed(() => moduleInfo(courseModule.value));

    // ---- VIP 课程门控（前端只负责"上锁提示"，真正的拦截在服务端）----
    // 服务端三处拦：/api/chapters 过滤、/api/content 拦截、/api/search 排除。
    // 这里只决定"卡片画不画锁、点了给不给切"。VIP 专属模块清单来自站点配置
    // （config/vip.js 的 vipCourseModules → /api/site/config 下发），前端不写死。
    const userStore = useUserStore();
    const vipOnlyModules = computed(() => new Set(
      (siteStore.site && siteStore.site.vipCourseModules) || []
    ));
    // 只做"上锁提示"；真正的拦截在服务端。判定走 userStore.hasBenefit（与后端 hasBenefit 同口径），
    // 这样后台关掉「翻译课程」这条权益时，卡片会立刻变锁 —— 而不是只有 isAdmin/isVip 的粗判。
    const canUseVipCourse = computed(() => userStore.hasBenefit('translationCourse'));
    function isModuleLocked(m) {
      return vipOnlyModules.value.has(m.module) && !canUseVipCourse.value;
    }
    const vipHint = ref('');
    function onModuleClick(m) {
      if (isModuleLocked(m)) {
        vipHint.value = `「${m.label}」是 VIP 专享课程。开通后即可学习（本站不涉及付费，由管理员授予）。`;
        return;
      }
      vipHint.value = '';
      switchModule(m);
    }

    // ---- 课程选择层 ----
    // 打开的瞬间并发不了：章/节数要现算，见 moduleStat。
    const pickerOpen = ref(false);
    function openPicker() {
      pickerOpen.value = true;
      loadAllStructure();
    }
    function closePicker() {
      pickerOpen.value = false;
    }
    // 选择层卡片下方的「6 章 · 48 节」。
    // 用**不带 module** 的 /api/chapters 一次拿全量再按模块分组 ——
    // 不传 module 是既有约定（首页/成就/学习记录也这么拿），不是这里临时加的宽松。
    // 拉过就缓存（同一会话内不再请求）；失败则退化为不显示（卡片仍然可点）。
    const allChapters = ref(null);
    async function loadAllStructure() {
      if (allChapters.value) return;
      try { allChapters.value = await http('/api/chapters'); }
      catch (_) { allChapters.value = []; }
    }
    function moduleStat(mod) {
      const all = allChapters.value;
      if (!all || !all.length) return '';
      const mine = all.filter((c) => c.module === mod);
      if (!mine.length) return '';
      const secs = mine.reduce((n, c) => n + ((c.sections && c.sections.length) || 0), 0);
      return `${mine.length} 章 · ${secs} 节`;
    }

    // 切换课程模块：先收掉选择层（点卡片即选中）。已经在这一档就什么都不做
    // （避免重复跳转触发一次无谓的目录重载）。
    // ⚠️ 必须用 replace 而不是 push：模块切换是**同一页内换标签**，不是一次页面导航。
    //    用 push 会压一条历史，于是「返回」（history.back()）不是离开课程页，
    //    而是把刚刚的切换撤销 → 切到翻译后点返回又落回语法（用户 2026-10-07 报的 bug）。
    //    replace 后 URL 照样变（刷新/收藏仍能定位到该模块），只是不占历史。
    function switchModule(m) {
      // 防御：VIP 专属模块不许从任何入口切进去（卡片点击已挡，这里再兜一层）
      if (isModuleLocked(m)) { onModuleClick(m); return; }
      pickerOpen.value = false;
      if (m.module === courseModule.value) return;
      query.value = '';
      router.replace(m.path);
    }
    const expHud = useExp();
    const chapters = ref([]);
    const openChapters = ref(new Set());
    const sectionId = ref('');
    const content = ref(null);
    const currentSection = ref(null);
    const completed = ref(new Set());
    const note = ref('');

    // ── 目录：按 _meta.md 的 group 分段（入门 / 核心 / 实战）──────────────
    // 2026-10-26 曾取消过分组（当时觉得那几行标题「多余」），2026-11-09 按用户要求恢复：
    // 分组标题**保留可点、可收起**（手风琴，一次只展开一个），章行改成「状态圆点」式。
    // ⚠️ 语法站没写 group → 全部归入一个空名字组，模板靠 v-if="g.name" 不渲染标题、全靠 .grp.flat 平铺。
    const GROUP_FALLBACK = '其他';
    const grouped = computed(() => {
      if (!chapters.value.length) return [];
      const ungrouped = chapters.value.every((c) => !c.group);
      const list = [];
      const idx = new Map();
      for (const ch of chapters.value) {
        const name = ungrouped ? '' : (ch.group || GROUP_FALLBACK);
        if (!idx.has(name)) {
          idx.set(name, { name, chapters: [] });
          list.push(idx.get(name));
        }
        idx.get(name).chapters.push(ch);
      }
      return list;
    });

    // 组：手风琴 —— 一次只展开一个；当前节所在的组自动展开
    /* ===== 手机端目录浮层（≤900px） =====
     * 桌面是「目录卡片在上、正文在下」，手机竖屏下目录吃掉一半高度，正文只剩 296px。
     * 手机改成：目录变成从顶部滑出的浮层，正文整屏；上方留一条「目录 · N 节」按钮。
     * ⚠️ 新增的 key 必须在 setup 的 return 里暴露，否则模板拿不到（本项目踩过的坑）。
     */
    const isMobile = ref(typeof window !== 'undefined' && window.innerWidth <= 900);
    const dirOpen = ref(false);
    function syncMobile() {
      const next = window.innerWidth <= 900;
      if (isMobile.value && !next) dirOpen.value = false;
      isMobile.value = next;
    }

    const openGroups = ref(new Set());
    function toggleGroup(name) {
      openGroups.value = openGroups.value.has(name) ? new Set() : new Set([name]);
    }
    watch(
      [chapters, sectionId],
      () => {
        if (!chapters.value.length) return;
        const cur = chapters.value.find((c) => c.sections.some((s) => s.id === sectionId.value));
        const name = (cur && cur.group) || (grouped.value[0] && grouped.value[0].name) || '';
        if (!name || openGroups.value.has(name)) return;
        openGroups.value = new Set([name]);
      },
      { immediate: true }
    );

    // 当前节所在的章自动展开：直接打开带 ?sec= 的链接时，目录要能滚到并显示那一节。
    // 只在「章变了」时补展开，不抢用户手动收起的操作（收起不改 sectionId，不会触发本 watch）。
    watch(
      [chapters, sectionId],
      () => {
        if (!chapters.value.length || !sectionId.value) return;
        const owner = chapters.value.find((c) => c.sections.some((s) => s.id === sectionId.value));
        if (!owner) return;
        if (!openChapters.value.has(owner.id)) {
          const next = new Set(openChapters.value);
          next.add(owner.id);
          openChapters.value = next;
        }
      },
      { immediate: true }
    );

    const loading = ref(true);
    const loadingContent = ref(false);
    const error = ref('');
    let noteTimer = null;
    let searchTimer = null;

    // 搜索（目录标题联想 + 全文检索）
    const query = ref('');
    const searching = ref(false);
    const fullResults = ref([]);
    // 收藏
    const bookmarks = ref(new Set());
    let userData = {}; // 完整 user-data 快照（写书签时合并，避免覆盖其它字段）

    // 学习计时（分钟级，课程页可见即计时，写回 user-data）
    const liveMinutes = ref(0);
    let studyTimer = null;      // interval
    let timerActive = false;    // 计时器是否在跑
    let tickStart = 0;          // 当前计时段的起点
    let sessionElapsed = 0;     // 本次页面累计学习分钟（用于 UI 展示）

    const titleResults = computed(() => {
      const q = query.value.trim().toLowerCase();
      if (!q) return [];
      const out = [];
      for (const ch of chapters.value) {
        for (const s of ch.sections) {
          if ((ch.title + ' ' + s.title).toLowerCase().includes(q)) {
            out.push({ sectionId: s.id, chTitle: ch.title, secTitle: s.title, type: 'title' });
          }
        }
      }
      return out;
    });
    const searchResults = computed(() => {
      const map = new Map(titleResults.value.map((x) => [x.sectionId, x]));
      for (const f of fullResults.value) {
        if (!map.has(f.sectionId)) map.set(f.sectionId, f);
      }
      return [...map.values()].slice(0, 25);
    });
    const isBookmarked = computed(() => bookmarks.value.has(sectionId.value));

    // HTML 转义：结果会被 v-html 渲染，任何拼接进来的内容都必须先转义，
    // 否则搜索片段里的 <img onerror=...> 会被浏览器当作标签执行（XSS）。
    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function highlight(text) {
      const q = query.value.trim();
      // 先转义原文再高亮：顺序反了会把用户输入的标签原样注入到 v-html 里
      if (!q) return escapeHtml(text);
      const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return escapeHtml(text).replace(new RegExp(esc, 'gi'), (m) => `<em class="hl">${m}</em>`);
    }

    function pickResult(r) {
      const sec = sections.value.find((s) => s.id === r.sectionId);
      if (sec) openSection(sec);
      query.value = '';
    }

    async function loadUserData() {
      try {
        userData = (await http('/api/user-data')) || {};
        const arr = Array.isArray(userData.bookmarks) ? userData.bookmarks : [];
        bookmarks.value = new Set(arr.map((b) => b && b.sectionId).filter(Boolean));
        // 服务端那份「上次读到哪一节」—— 换设备靠它（本机 localStorage 只是兜底）
        adoptServerResume(userData.lastSection);
      } catch (_) { userData = {}; }
    }

    async function persistUserData(payload) {
      try {
        await http('/api/user-data', { method: 'POST', body: payload });
        reportSaveOk('course:userdata');
      } catch (e) {
        // payload 是调用方现算的快照：重试时重发它即可，不依赖组件是否还在
        reportSaveFailed('course:userdata', '课程笔记 / 书签', () => persistUserData(payload), e);
      }
    }

    async function toggleBookmark() {
      const sec = currentSection.value;
      if (!sec) return;
      const owner = chapters.value.find((c) => c.sections.some((s) => s.id === sec.id));
      const arr = Array.isArray(userData.bookmarks) ? userData.bookmarks.slice() : [];
      const i = arr.findIndex((b) => b && b.sectionId === sec.id);
      if (i >= 0) {
        arr.splice(i, 1);
        bookmarks.value = new Set([...bookmarks.value].filter((id) => id !== sec.id));
      } else {
        arr.push({ sectionId: sec.id, chTitle: owner ? owner.title : '', secTitle: sec.title, date: new Date().toISOString() });
        bookmarks.value = new Set(bookmarks.value).add(sec.id);
      }
      userData.bookmarks = arr;
      // 只提交书签字段，别把整份挂载期快照写回去（会抹掉小程序端的 badges / wrongbook / tasks）
      await persistUserData({ bookmarks: arr });
    }

    // ---------- 学习计时 ----------
    async function ensureUserData() {
      if (!userData || Object.keys(userData).length === 0) {
        try { userData = (await http('/api/user-data')) || {}; } catch (_) { userData = {}; }
      }
      return userData;
    }

    // 每满 1 分钟：累加总时长 / 当前小节时长 / 当日记录，并更新连续打卡
    function tickOnce() {
      if (!tickStart || !userData) return;
      const now = Date.now();
      const mins = Math.floor((now - tickStart) / 60000);
      if (mins > 0) {
        sessionElapsed += mins;
        liveMinutes.value = sessionElapsed;
        userData.totalStudyTime = (userData.totalStudyTime || 0) + mins;
        if (sectionId.value) {
          userData.sectionStudyTime = userData.sectionStudyTime || {};
          userData.sectionStudyTime[sectionId.value] =
            (userData.sectionStudyTime[sectionId.value] || 0) + mins;
        }
        const d = new Date();
        const key = getLocalDateKey(d);
        userData.studyRecords = userData.studyRecords || {};
        userData.studyRecords[key] = (userData.studyRecords[key] || 0) + mins;
        const h = d.getHours();
        if (h >= 5 && h < 7) userData.studiedEarly = true;
        if (h >= 22 || h < 2) userData.studiedAtNight = true;
        recordStudyDay(key);
        saveTimedData(userData);
        tickStart = now;
      }
    }

    // 当日首次学习（满 1 分钟）时更新连续打卡天数
    function recordStudyDay(todayKey) {
      if (userData.lastStudyDate !== todayKey) {
        userData.totalDays = (userData.totalDays || 0) + 1;
        userData.lastStudyDate = todayKey;
      }
      userData.streak = calcStreakFromRecords(userData.studyRecords, todayKey);
    }

    async function saveTimedData(ud) {
      // 只提交计时相关字段（都在服务端 mergeStudyStats 的保护范围内，逐键取大值）。
      // 原来是整份 userData 回写 —— 那会拿挂载期快照覆盖 badges / wrongbook / tasks。
      // currentSection 供服务端把本次时长落到 study_records 的对应小节（后台统计用）。
      const payload = {
        totalStudyTime: ud.totalStudyTime,
        sectionStudyTime: ud.sectionStudyTime,
        studyRecords: ud.studyRecords,
        studiedEarly: ud.studiedEarly,
        studiedAtNight: ud.studiedAtNight,
        streak: ud.streak,
        totalDays: ud.totalDays,
        lastStudyDate: ud.lastStudyDate,
        currentSection: sectionId.value || '',
      };
      try {
        const r = await http('/api/user-data', { method: 'POST', body: payload });
        reportSaveOk('course:study');
        return r;
      } catch (e) {
        reportSaveFailed('course:study', '学习时长', () => http('/api/user-data', { method: 'POST', body: payload }), e);
        return null;
      }
    }

    function startTimer() {
      if (timerActive) return;
      timerActive = true;
      ensureUserData();
      if (!tickStart) tickStart = Date.now();
      studyTimer = setInterval(tickOnce, 60000);
    }

    function stopTimer(settle = true) {
      if (!timerActive) { if (settle) tickOnce(); return; }
      clearInterval(studyTimer);
      studyTimer = null;
      timerActive = false;
      if (settle && tickStart) { tickOnce(); tickStart = Date.now(); }
    }

    function onVisibility() {
      if (document.hidden) stopTimer(); else startTimer();
    }

    // 正文内链跳转：讲义里的链接形如 ?sec=<目录/文件名.md>（相对查询串）。
    // 直接让它走浏览器默认行为会整页刷新（丢掉当前小节与滚动位置），
    // 这里拦下来改成路由内跳转 + 复用 openSection，连载都不进。
    // 绑在 document 上用委托：正文是 v-html 渲染的，节点每次都会重建。
    function onContentLinkClick(e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('.markdown-body a[href^="?sec="]');
      if (!a) return;
      const id = new URLSearchParams(a.getAttribute('href').slice(1)).get('sec');
      if (!id) return;
      const target = sections.value.find((s) => s.id === id);
      if (!target) return; // 交给默认行为，避免点了完全没反应
      e.preventDefault();
      openSection(target);
    }

    // Esc 收起课程选择层（遮罩点击也关，见模板 @click.self）
    function onPickerKeydown(e) {
      if (e.key === 'Escape' && pickerOpen.value) closePicker();
    }

    onBeforeUnmount(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('click', onContentLinkClick);
      document.removeEventListener('keydown', onPickerKeydown);
      window.removeEventListener('resize', syncMobile);
      stopTimer();
    });

    // 扁平化所有小节（用于上一篇/下一篇）
    const sections = computed(() => {
      const out = [];
      for (const ch of chapters.value) out.push(...ch.sections);
      return out;
    });
    const idx = computed(() => sections.value.findIndex((s) => s.id === sectionId.value));
    const prevSection = computed(() => (idx.value > 0 ? sections.value[idx.value - 1] : null));
    const nextSection = computed(() =>
      (idx.value >= 0 && idx.value < sections.value.length - 1) ? sections.value[idx.value + 1] : null
    );
    const isCompleted = computed(() => completed.value.has(sectionId.value));

    function doneInChapter(ch) {
      let done = 0;
      for (const s of ch.sections) if (completed.value.has(s.id)) done++;
      return { done, total: ch.sections.length };
    }

    // 当前正在读的这一节属于哪一章 —— 给那一章加左侧竖条，方便在 14 章里定位
    function isCurrentChapter(ch) {
      for (const s of ch.sections) if (s.id === sectionId.value) return true;
      return false;
    }

    function grpSections(g) {
      let n = 0;
      for (const c of g.chapters) n += c.sections.length;
      return n;
    }

    // 章状态：给目录里的状态圆点用（已完成 / 进行中 / 未开始）
    function chState(ch) {
      const d = doneInChapter(ch);
      if (d.total > 0 && d.done >= d.total) return 'done';
      return d.done > 0 ? 'doing' : 'todo';
    }

    // 章完成度 → 给 .ch-head 底部细进度条（CSS 用 scaleX(var(--p))）
    function chapterRatio(ch) {
      const total = ch.sections.length || 1;
      return (doneInChapter(ch).done / total).toFixed(3);
    }

    function toggleChapter(ch) {
      const next = new Set(openChapters.value);
      if (next.has(ch.id)) next.delete(ch.id); else next.add(ch.id);
      openChapters.value = next;
    }

    // 由 section.id（"目录/文件名.md"）拆出 content 接口所需参数
    function splitSectionId(id) {
      const parts = id.split('/');
      const folder = parts[0];
      const section = parts.slice(1).join('/').replace(/\.md$/i, '');
      return { folder, section };
    }

    async function loadChapters() {
      try {
        // 只要当前模块的章节（?module= 与后端 models/contentModel.js 的过滤对应）
        chapters.value = await http(`/api/chapters?module=${encodeURIComponent(courseModule.value)}`);
        // 章折叠：不默认铺开。真正打开的那一节会由 openSection 自动展开所属章，
        // 这里只保证"目录一开始是收着的"，侧边栏才装得下。
        if (chapters.value.length) openChapters.value = new Set();
        // 打开哪一节，优先级从左到右：
        //   ① 地址栏 ?sec=（刷新 / 收藏 / 从首页「继续学习」「学习记录」点进来）
        //   ② 本模块的断点 = **上次读到的那一节**（从侧边栏「课程学习」进来时靠它）
        //   ③ 第一节（兜底，避免进入即空态 —— 这种不算"读到过"，见 openSection 的 remember）
        // ①② 命中的小节必须是当前模块真实存在的：别的模块的 ?sec=、或改过名的旧 id
        // 查不到就会被静默跳过，看起来像"每次都跳回第一章"。
        const target = new URLSearchParams(window.location.search).get('sec');
        const resume = resumeOf(courseModule.value);
        const pick =
          (target && sections.value.find((s) => s.id === target)) ||
          (resume && sections.value.find((s) => s.id === resume.sectionId)) ||
          null;
        if (pick) await openSection(pick);
        else if (sections.value.length) await openSection(sections.value[0], { remember: false });
      } catch (e) {
        error.value = e.message;
      } finally {
        loading.value = false;
      }
    }

    async function loadProgress() {
      try {
        const d = await http('/api/progress');
        completed.value = new Set(d.completed || []);
      } catch (e) { /* 忽略 */ }
    }

    /**
     * 打开一节。
     * @param {object} sec
     * @param {{remember?:boolean}} [opts] remember:false = "不是用户主动选的"（页面自动打开第一节）
     *        —— 这种不写断点，否则断点永远停在第一节，等于没有断点。
     */
    async function openSection(sec, opts) {
      if (!sec) return;
      // 手机端点了目录里的某一节 → 收起目录浮层，直接看正文
      dirOpen.value = false;
      // ⚠️ 不能按 sec.chapterId 找 —— 拍平的节列表（sections）里没有这个字段，
      // 那样 owner 永远是 null，所属章节不会自动展开（2026-10-17 修）。
      const owner = chapters.value.find((c) => c.sections.some((s) => s.id === sec.id));
      // 断点：记下「上次读到哪儿」，供首页「继续学习」和各「课程学习」入口复用（@/courseResume）
      if (!opts || opts.remember !== false) {
        rememberSection(sec.id, {
          module: courseModule.value,
          chTitle: owner ? owner.title : '',
          secTitle: sec.title,
        });
      }
      loadingContent.value = true;
      sectionId.value = sec.id;
      currentSection.value = sec;
      // 打开所属章节
      if (owner && !openChapters.value.has(owner.id)) toggleChapter(owner);
      const { folder, section } = splitSectionId(sec.id);
      try {
        content.value = await http(`/api/content/${encodeURIComponent(folder)}/${encodeURIComponent(section)}`);
        loadNote(sec.id);
        // 更新地址栏以便刷新后定位。
        // 必须是真实存在的 SPA 路由，不能写 /course.html ——
        // 那份 html 是源码里的遗留文件，从未进入 vite 的 input、线上 dist 也没有；
        // 写成它会让地址栏指向 302 跳转，正文里的相对链接（?sec=…）随之解析到
        // /course.html?sec=… → 整页刷新而非路由内跳转。
        // ⚠️ 用 route.path 而不是写死 '/course'：翻译模块在 /translation，
        //    写死会让地址栏跳回语法页，刷新后进错模块。
        window.history.replaceState(null, '', `${route.path}?sec=${encodeURIComponent(sec.id)}`);
        window.scrollTo(0, 0);
        // ⚠️ 课程页正文是 .content-pane **自己滚**（.course-view 是 height:100% + overflow:hidden），
        // window.scrollTo 对它无效：手机上从长节底部点「下一篇」，新一节会直接停在原来的中段。
        const pane = document.querySelector('.content-pane');
        if (pane) pane.scrollTop = 0;
      } catch (e) {
        content.value = null;
      } finally {
        loadingContent.value = false;
      }
      // loadingContent 置 false 后正文分支才挂载，须等渲染完成再增强
      await nextTick();
      // 课程高亮（`==…==`）由服务端按档位开关：普通档后端已剥掉 <mark>，
      // 这里把开关传给增强器，让**图例项也一起消失**（整功能关掉，不是只少样式）。
      enhanceMarkdown(document, { highlight: !content.value || content.value.highlight !== false }); // 代码高亮 / 复制按钮 / 表格滚动 / 图片放大
      if (!document.hidden) startTimer();
    }

    async function toggleComplete(sec) {
      if (!sec) return;
      const id = sec.id;
      const now = completed.value.has(id);
      const next = new Set(completed.value);
      if (now) next.delete(id); else next.add(id);
      completed.value = next;
      const r = await http('/api/progress', {
        method: 'POST',
        body: { sectionId: id, completed: !now, sectionTitle: sec.title },
      });
      // 经验反馈：顶栏 +N 浮条 / 升级庆祝（服务端权威发放）
      if (r && r.exp) {
        expHud.applyExpInfo(r.exp);
        if (r.exp.expGained > 0) expHud.showGain(r.exp.expGained, sec.title || '完成小节');
      }
    }

    // 读取笔记时的抑制标记：loadNote 给 note 赋值是"回填"，不是用户输入，
    // 不能触发自动保存 —— 否则切到一个没笔记的小节就把空内容 POST 成一条空笔记，
    // 仪表盘「最近笔记」就会出现"没写过却有一条空的"。
    let noteLoading = false;
    async function loadNote(id) {
      noteLoading = true;
      try {
        const d = await http(`/api/note?sectionId=${encodeURIComponent(id)}`);
        note.value = (d && d.content) || '';
      } catch (e) {
        note.value = '';
      } finally {
        // 等 watch 回调跑完再解锁：nextTick 后的赋值不再被当作"回填"
        await nextTick();
        noteLoading = false;
      }
    }

    // 笔记防抖自动保存（每日首篇笔记有经验反馈）
    watch(note, (val) => {
      if (noteLoading || !sectionId.value) return;
      clearTimeout(noteTimer);
      noteTimer = setTimeout(async () => {
        try {
          const r = await http('/api/note', { method: 'POST', body: { sectionId: sectionId.value, content: val } });
          if (r && r.exp) {
            expHud.applyExpInfo(r.exp);
            if (r.exp.expGained > 0) expHud.showGain(r.exp.expGained, '每日首篇笔记');
          }
        } catch (_) { /* 静默失败 */ }
      }, 600);
    });

    onMounted(async () => {
      document.addEventListener('visibilitychange', onVisibility);
      document.addEventListener('click', onContentLinkClick);
      document.addEventListener('keydown', onPickerKeydown);
      window.addEventListener('resize', syncMobile);
      // ⚠️ 必须**先**拿到 user-data（里面带着服务端那份断点 lastSection），再 loadChapters。
      //    反过来并发的话 loadChapters 选"打开哪一节"时服务端断点还没到位，
      //    会静默打开第一节 —— 换设备进课程页就是这个症状。
      await loadUserData();
      await Promise.all([loadChapters(), loadProgress()]);
    });

    // 在模块之间切换（点选择层里的卡片、或外部跳到 /translation）时，
    // 本组件实例会被 Vue Router **复用**（同一组件、不同路由），onMounted 不会重跑
    // —— 必须自己重新按新模块拉目录。
    // 不加这个 watch 的症状：切过去后目录还显示上一个模块的章节，正文却是空的。
    // 监听的是 module 而不是 path：`?sec=…` 变化也会改 path，那样会被误触发。
    watch(
      () => route.meta.courseModule,
      async (mod, oldMod) => {
        if (mod === oldMod) return;
        sectionId.value = '';
        currentSection.value = null;
        content.value = null;
        query.value = '';
        loading.value = true;
        await loadChapters();
      }
    );

    // 记住当前模块：所有「去课程」入口下次用 courseResume 的 courseEntryPath() 读它，
    // 用户离开再回来仍停在上次那一档（否则他会觉得"切到翻译没保存"）。
    // immediate 保证首次进入也记一笔。存储不可用时会静默降级，不影响渲染。
    watch(courseModule, (m) => rememberModule(m), { immediate: true });

    // 全文搜索：防抖调用 /api/search
    let searchSeq = 0;
    watch(query, (q) => {
      clearTimeout(searchTimer);
      const t = (q || '').trim();
      if (t.length < 1) { fullResults.value = []; searching.value = false; return; }
      const seq = ++searchSeq;
      searching.value = true;
      searchTimer = setTimeout(async () => {
        try {
          const r = await http(`/api/search?q=${encodeURIComponent(t)}&module=${encodeURIComponent(courseModule.value)}`);
          if (seq === searchSeq) fullResults.value = r || [];
        } catch (_) { if (seq === searchSeq) fullResults.value = []; }
        finally { if (seq === searchSeq) searching.value = false; }
      }, 300);
    });

    // 返回：优先回上一页，无历史则回主页
    function goBack() {
      if (window.history && window.history.length > 1) window.history.back();
      else router.push('/home');
    }

    return {
      chapters, openChapters, sectionId, content, currentSection, completed, note,
      // 手机端目录浮层
      isMobile, dirOpen,
      grouped, openGroups, toggleGroup,
      loading, loadingContent, error, sections, prevSection, nextSection, isCompleted,
      toggleChapter, openSection, toggleComplete, doneInChapter,
      grpSections, chapterRatio, isCurrentChapter, chState,
      goBack,
      // 课程模块切换（按钮 + 选择层）
      courseModule, courseModules, currentModule, switchModule,
      pickerOpen, openPicker, closePicker, moduleStat,
      // VIP 课程门控（只做上锁提示；拦截在服务端）
      isModuleLocked, onModuleClick, vipHint,
      // 搜索与收藏
      query, searching, searchResults, isBookmarked,
      pickResult, highlight, toggleBookmark, liveMinutes,
    };
  },
};
</script>