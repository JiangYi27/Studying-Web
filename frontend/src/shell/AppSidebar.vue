<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { useSiteStore } from '@/stores/siteStore';
import { useUserStore } from '@/stores/userStore';
import { COURSE_MODULES } from '@/data/courseModules';
import { useCourseEntry } from '@/lib/courseResume';

const props = defineProps({ collapsed: { type: Boolean, default: false } });

const route = useRoute();
const siteStore = useSiteStore();
const userStore = useUserStore();

const isAdmin = computed(() => userStore.role === '管理员');

// 需要收纳为「可折叠子菜单」的分组：原分组名（特征表里的 group）→ 折叠入口显示名
// 「专升本刷题」子项多、占满侧边栏，收进单一「专升本专项」入口，默认收起、展开显示缩进子项
const COLLAPSIBLE_GROUPS = { '专升本刷题': '专升本专项' };
const collapsedGroups = ref(new Set(Object.keys(COLLAPSIBLE_GROUPS)));
const isCollapsible = (g) => g in COLLAPSIBLE_GROUPS;
const groupDisplayName = (g) => COLLAPSIBLE_GROUPS[g] || g;
const isExpanded = (g) => !collapsedGroups.value.has(g);
function toggleGroup(g) {
  const next = new Set(collapsedGroups.value);
  if (next.has(g)) next.delete(g); else next.add(g);
  collapsedGroups.value = next;
}

// 主菜单：隐藏 settings（底部固定）与 library（移入管理员专区，资料库仅管理员可用）
// 一分钟单词（wordflash）不进侧栏 —— 2026-12-01 用户要求：它的入口放在首页欢迎区，
// 和「继续学习」并排，比混在二十多个条目里显眼，也省一格位置。
// ⚠️ 只在前端过滤，config/features.js 与站点 features 里的注册保留：
//    后台「功能管理」还要能开关它，路由也还认这个 key。
const mainFeatures = computed(() =>
  siteStore.features.filter(
    (item) => item.key !== 'settings' && item.key !== 'library' && item.key !== 'wordflash'
  )
);

// 按功能分组展示，组内按 order 排序；分组顺序优先取站点级 featureGroupOrder，
// 未配置时回退默认顺序；其余未列出的分组追加在后
const DEFAULT_GROUP_ORDER = ['C 语言刷题', '学习知识', '专升本刷题', '日常工具', '成就与系统'];
const byGroup = computed(() => {
  const map = new Map();
  for (const f of mainFeatures.value) {
    const g = f.group || '其他';
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(f);
  }
  const siteOrder = siteStore.groupOrder || [];
  const order = siteOrder.length ? siteOrder : DEFAULT_GROUP_ORDER;
  const groups = order.filter((g) => map.has(g)).concat(
    Object.keys(map).filter((g) => !order.includes(g)).sort()
  );
  return groups.map((g) => ({
    group: g,
    items: map.get(g).slice().sort((a, b) => (a.order || 0) - (b.order || 0)),
  }));
});

// 将 MPA 页面路径转为 SPA 路由路径
function pageToRoute(p) {
  return p.replace(/\.html$/, '') || '/home';
}
// 「课程学习」是**一个入口挂多个模块**（语法 / 翻译，见 @/courseModules）：
// 进 /translation 时也要把「课程学习」点亮，否则侧边栏整个没有选中项。
const COURSE_ROUTE_PATHS = COURSE_MODULES.map((m) => m.path);
function isActive(f) {
  const p = pageToRoute(f.page);
  if (route.path === p) return true;
  return COURSE_ROUTE_PATHS.includes(p) && COURSE_ROUTE_PATHS.includes(route.path);
}
// 「课程学习」入口指向**上次在读的模块 + 那一节**（useCourseEntry ← courseResume），
// 而不是写死 /course —— 否则离开课程页再点入口永远回到语法、第一章第一节，
// 用户会觉得"切到翻译没保存 / 读到哪都白读"（2026-10-07 报的两个 bug）。其余功能项照旧。
// bfcache（返回）导致 href 陈旧的问题在这个 composable 里统一处理。
const courseEntry = useCourseEntry();
function itemTarget(f) {
  return f.key === 'course' ? courseEntry.value : pageToRoute(f.page);
}

// ===== 静态试卷：同标签打开 + hover 预取（2026-12-04）=====
// 试卷是独立 HTML（choice 283KB，gzip 后 105KB；首屏建 82 张卡 / 1867 个 DOM）。
// 新标签要另起渲染进程、没有过渡，点击到可交互实测 600ms+，用户觉得"卡"。
// 这里在 hover / 键盘 focus 时用同域 GET 预热连接与 HTTP 缓存，点击时网络等待近乎为零；
// ⚠️ 只预热、不落盘：带用户名的 HTML 仍由 server.js 每次签发（Cache-Control: private）。
// 失败时从集合里删掉，下一次 hover 还能重试 —— 不留静默吞错的空 catch。
const prefetchedPages = new Set();
function prefetch(page) {
  if (!page || prefetchedPages.has(page)) return;
  prefetchedPages.add(page);
  fetch(page, { credentials: 'same-origin' }).catch(() => {
    prefetchedPages.delete(page);
  });
}

// ===== 选中项滑块（2026-11-29）=====
// 不再给每个 active 项单独换底色：整条 nav 里放一枚绝对定位的小卡片，
// 量出当前 active 项的位置后滑过去，切换页面时看起来是"同一块高亮在移动"。
// 用 offsetTop/offsetLeft（相对 .side-nav 内容盒），侧栏滚动时滑块跟着内容走。
const navEl = ref(null);
const sliderReady = ref(false);
const sliderStyle = ref({ transform: 'translateY(0px)', height: '0px', left: '0px', width: '0px', opacity: 0 });
function syncSlider() {
  const root = navEl.value;
  if (!root) return;
  const active = root.querySelector('.nav-item.active');
  if (!active) { sliderStyle.value = { ...sliderStyle.value, opacity: 0 }; return; }
  sliderStyle.value = {
    transform: `translateY(${active.offsetTop}px)`,
    height: `${active.offsetHeight}px`,
    left: `${active.offsetLeft}px`,
    width: `${active.offsetWidth}px`,
    opacity: 1,
  };
}
watch(
  [() => route.fullPath, () => props.collapsed, collapsedGroups, byGroup, () => userStore.role],
  () => nextTick(syncSlider)
);
let navObserver;
onMounted(() => {
  nextTick(() => {
    syncSlider();
    // 首帧不要从左上角飞进来：测量完成后才打开 transition
    requestAnimationFrame(() => { sliderReady.value = true; });
  });
  if (typeof ResizeObserver !== 'undefined' && navEl.value) {
    navObserver = new ResizeObserver(syncSlider);
    navObserver.observe(navEl.value);
  }
});
onBeforeUnmount(() => { if (navObserver) navObserver.disconnect(); });
</script>

<template>
  <nav ref="navEl" class="side-nav" :class="{ collapsed }">
    <span class="nav-slider" :class="{ ready: sliderReady }" :style="sliderStyle" aria-hidden="true"></span>
    <template v-for="sec in byGroup" :key="sec.group">
      <!-- 可折叠分组：收进单一「专升本专项」入口，展开显示缩进子项 -->
      <template v-if="isCollapsible(sec.group)">
        <button
          class="nav-group-toggle"
          :class="{ open: isExpanded(sec.group) }"
          :title="groupDisplayName(sec.group)"
          @click="toggleGroup(sec.group)"
        >
          <span class="ico-tile grp"><svg class="nav-ico" aria-hidden="true"><use href="/icons/nav-icons.svg#i-cap"></use></svg></span>
          <span class="toggle-label">{{ groupDisplayName(sec.group) }}</span>
          <em v-if="sec.items.length" class="toggle-count">{{ sec.items.length }}</em>
          <svg class="nav-ico toggle-chevron" aria-hidden="true"><use :href="'/icons/nav-icons.svg#i-' + (isExpanded(sec.group) ? 'chevron-down' : 'chevron-right')"/></svg>
        </button>
        <Transition name="submenu">
          <div v-if="isExpanded(sec.group)" class="nav-submenu">
            <router-link
              v-for="f in sec.items"
              :key="f.key"
              class="nav-item nav-sub"
              :class="{ active: isActive(f) }"
              :to="itemTarget(f)"
              :title="f.label"
            >
              <span class="ico-tile"><svg class="nav-ico" aria-hidden="true"><use :href="'/icons/nav-icons.svg#i-' + f.key"></use></svg></span>
              <span>{{ f.label }}</span>
            </router-link>
          </div>
        </Transition>
      </template>

      <!-- 普通分组：标题 + 平铺子项；external 项是静态试卷，同标签打开（2026-12-04：新标签进程 + 283KB HTML 解析让点击发卡） -->
      <template v-else>
        <div class="nav-group-label"><span>{{ sec.group }}</span></div>
        <template v-for="f in sec.items" :key="f.key">
          <a
            v-if="f.external"
            class="nav-item"
            :href="f.page"
            :title="f.label + '（在同一页打开）'"
            @mouseenter="prefetch(f.page)"
            @focus="prefetch(f.page)"
          >
            <span class="ico-tile"><svg class="nav-ico" aria-hidden="true"><use :href="'/icons/nav-icons.svg#i-' + f.key"></use></svg></span>
            <span>{{ f.label }}</span>
          </a>
          <router-link
            v-else
            class="nav-item"
            :class="{ active: isActive(f) }"
            :to="itemTarget(f)"
            :title="f.label"
          >
            <span class="ico-tile"><svg class="nav-ico" aria-hidden="true"><use :href="'/icons/nav-icons.svg#i-' + f.key"></use></svg></span>
            <span>{{ f.label }}</span>
          </router-link>
        </template>
      </template>
    </template>

    <!-- 管理员专区：只剩反馈信箱
         数据结构原先也在这里，2026-10-17 起改为 C 语言站点的站点级功能（features 里的 `ds`）：
         它属于「C语言」这个站点，不该在语法站的侧边栏里出现。 -->
    <template v-if="isAdmin">
      <div class="nav-group-label"><span>管理专区</span></div>
      <router-link
        class="nav-item admin-item"
        :class="{ active: route.path === '/mailbox' }"
        to="/mailbox"
        title="反馈信箱"
      >
        <span class="ico-tile"><svg class="nav-ico" aria-hidden="true"><use href="/icons/nav-icons.svg#i-inbox"></use></svg></span>
        <span>反馈信箱</span>
        <em v-if="userStore.unreadFeedbacks > 0" class="nav-badge">{{ userStore.unreadFeedbacks > 99 ? '99+' : userStore.unreadFeedbacks }}</em>
      </router-link>
    </template>

    <!-- 底部：设置（管理员另加后台入口） -->
    <div class="nav-footer">
      <a
        v-if="isAdmin"
        href="/admin"
        class="nav-item"
        title="管理后台"
      ><span class="ico-tile"><svg class="nav-ico" aria-hidden="true"><use href="/icons/nav-icons.svg#i-tools"></use></svg></span><span>管理后台</span></a>
      <router-link
        class="nav-item"
        :class="{ active: route.path === '/settings' }"
        to="/settings"
        title="设置"
      ><span class="ico-tile"><svg class="nav-ico" aria-hidden="true"><use href="/icons/nav-icons.svg#i-settings"></use></svg></span><span>设置</span></router-link>
    </div>
  </nav>
</template>

<style scoped>
.side-nav {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px 10px;
  height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
}
/* 选中滑块：底下一枚小卡片滑到当前项，不再靠每项各自换底色 */
.nav-slider {
  position: absolute;
  top: 0;
  left: 0;
  height: 0;
  z-index: 0;
  pointer-events: none;
  opacity: 0;
  border-radius: var(--radius-md, 14px);
  background: var(--hover-bg-strong, rgba(120, 130, 200, 0.12));
  box-shadow: 0 6px 16px -12px rgba(20, 40, 80, 0.45);
}
.nav-slider.ready {
  transition: transform 0.32s cubic-bezier(0.22, 0.8, 0.28, 1),
              height 0.32s cubic-bezier(0.22, 0.8, 0.28, 1),
              left 0.32s cubic-bezier(0.22, 0.8, 0.28, 1),
              width 0.32s cubic-bezier(0.22, 0.8, 0.28, 1),
              opacity 0.2s ease;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border-radius: var(--radius-md, 14px);
  color: var(--text-secondary, #283241);
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 500;
  transition: all var(--transition-fast, 0.15s);
  cursor: pointer;
  white-space: nowrap;
  position: relative;
  z-index: 1;
  overflow: visible;
}
.nav-item:hover {
  background: var(--hover-bg);
  color: var(--accent);
}
.nav-item.active {
  background: transparent;   /* 底色交给 .nav-slider，滑过去才看得见动画 */
  color: var(--accent);
  font-weight: 600;
}
.nav-item i {
  width: 20px;
  text-align: center;
  font-size: 0.95rem;
  flex-shrink: 0;
}
/* 自制 SVG 图标（2026-12-10）：底托 + 线性图标，替换原来的 Font Awesome 单字图标。
   stroke-width 写在这里，sprite 里的 symbol 不带该属性，便于整套统一调线宽。 */
.ico-tile {
  width: 28px; height: 28px; flex: 0 0 28px;
  display: flex; align-items: center; justify-content: center;
  border-radius: 9px;
  background: linear-gradient(160deg, rgba(255,255,255,.95), rgba(226,242,235,.7));
  border: 1px solid color-mix(in srgb, var(--accent, #4338ca) 20%, transparent);
  transition: background .15s ease, border-color .15s ease;
}
.nav-ico {
  display: block; width: 17px; height: 17px; flex: none;
  stroke-width: 1.9; color: currentColor;
}
.ico-tile.grp { background: rgba(255,255,255,.55); }
.nav-item:hover .ico-tile, .nav-item.active .ico-tile {
  border-color: color-mix(in srgb, var(--accent, #4338ca) 42%, transparent);
  background: color-mix(in srgb, var(--accent, #4338ca) 10%, #fff);
}
/* 管理员专区 */
.nav-group-label {
  /* 2026-12-13 收紧：原来 14+10+4 共 28px 的分隔留白，视觉上像整块空行。
     现在 8+6+2 = 16px，虚线还在，分组仍清楚，但不再撑出一大条缝。 */
  margin: 8px 14px 2px;
  padding-top: 6px;
  border-top: 1px dashed var(--glass-border);
  font-size: 0.68rem;
  letter-spacing: 0.12em;
  color: var(--muted);
  white-space: nowrap;
}
.admin-item i { color: #e05252; }
.admin-item.active i,
.admin-item:hover i { color: #d43c3c; }

/* ===== 可折叠分组（专升本专项）：与普通 nav-item 对齐 ===== */
.nav-group-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  box-sizing: border-box;
  margin-top: 4px;
  padding: 8px 14px;
  border: none;
  border-radius: var(--radius-md, 14px);
  background: transparent;
  color: var(--text-secondary, #283241);
  font-family: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  transition: all var(--transition-fast, 0.15s);
}
.nav-group-toggle:hover {
  background: var(--hover-bg);
  color: var(--accent);
}
.nav-group-toggle.open {
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  color: var(--accent);
}
.nav-group-toggle .toggle-ico {
  width: 20px;
  text-align: center;
  font-size: 0.95rem;
  flex-shrink: 0;
}
.nav-group-toggle .toggle-label { flex: 1; }
.nav-group-toggle .toggle-count {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin-right: 0;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 14%, transparent);
  color: var(--accent);
  font-size: 0.68rem;
  font-style: normal;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}
.nav-group-toggle .toggle-chevron {
  width: 14px;
  height: 14px;
  font-size: 0.72rem;
  color: var(--text-muted, #94a8b8);
  flex-shrink: 0;
  transition: transform var(--transition-fast, 0.15s);
}
.nav-group-toggle.open .toggle-chevron { color: var(--accent); }
.nav-submenu {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 2px 0 2px 14px;
  padding-left: 10px;
  border-left: 1px solid color-mix(in srgb, var(--accent) 26%, transparent);
}
.nav-item.nav-sub {
  padding: 8px 14px;
  font-size: 0.84rem;
  color: var(--text-secondary, #283241);
}
.nav-item.nav-sub i { font-size: 0.82rem; }
.nav-item.nav-sub .ico-tile { width: 24px; height: 24px; flex-basis: 24px; border-radius: 7px; }
.nav-item.nav-sub .nav-ico { width: 15px; height: 15px; }

/* 子菜单展开过渡 */
.submenu-enter-active, .submenu-leave-active { transition: all 0.18s ease; }
.submenu-enter-from, .submenu-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.collapsed .nav-group-toggle {
  justify-content: center;
  padding: 10px;
}
.collapsed .nav-group-toggle .toggle-label,
.collapsed .nav-group-toggle .toggle-count,
.collapsed .nav-group-toggle .toggle-chevron { display: none; }
.collapsed .nav-group-toggle .toggle-ico { margin: 0; }
.collapsed .nav-submenu { margin-left: 0; padding-left: 0; border-left: none; }
.nav-badge {
  margin-left: auto;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: #e04848;
  color: #fff;
  font-size: 0.68rem;
  font-style: normal;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}
.nav-footer {
  margin-top: auto;
  border-top: 1px solid var(--glass-border);
  padding-top: 6px;
}
/* 收起后只藏文字标签；图标底托 .ico-tile 也是 span，必须排除——否则收起后图标全部消失（2026-12-15 修） */
.collapsed .nav-item span:not(.ico-tile) { display: none; }
.collapsed .nav-item { justify-content: center; padding: 10px; }
.collapsed .nav-item i { margin: 0; }
.collapsed .nav-item .ico-tile { margin: 0 auto; }
.collapsed .nav-footer { border-top: none; }
.collapsed .nav-group-label { text-align: center; margin: 6px 0 2px; }
.collapsed .nav-group-label span { display: none; }
.collapsed .nav-badge {
  position: absolute;
  top: 4px;
  right: 6px;
  margin-left: 0;
  min-width: 15px;
  height: 15px;
  line-height: 15px;
  font-size: 0.6rem;
}
</style>
