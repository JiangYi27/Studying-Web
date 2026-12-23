<template>
  <div class="bdg-view" v-if="loaded">
    <!-- 页头：标题 + 收藏统计 -->
    <div class="bdg-head">
      <div class="bdg-head-left">
        <span class="bdg-eyebrow">Achievements</span>
        <h1 class="bdg-h1">我的成就</h1>
        <p class="bdg-head-desc">一枚一枚，收下认真学过的证据</p>
      </div>
      <div class="bdg-head-right">
        <div class="bdg-stat">
          <div class="bdg-stat-top">
            <span class="bdg-stat-label"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-medal"/></svg> 徽章收藏</span>
            <span class="bdg-stat-pct">{{ pct }}%</span>
          </div>
          <div class="bdg-stat-num">{{ unlockedCount }}<small>/ {{ totalCount }} 枚</small></div>
          <div class="bdg-stat-track">
            <i v-for="s in statSegments" :key="s.key" :style="{ width: s.width + '%', background: s.color }"></i>
          </div>
          <div class="bdg-stat-foot">
            <span>还差 <b>{{ totalCount - unlockedCount }}</b> 枚集齐</span>
            <span v-if="lastUnlocked">最近 · {{ lastUnlocked.dateText }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 最近解锁 -->
    <section v-if="recentUnlocked.length" class="bdg-panel">
      <div class="bdg-panel-head">
        <h3 class="bdg-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg> 最近解锁</h3>
        <span class="bdg-scope">共 {{ unlockedCount }} 枚收藏</span>
      </div>
      <div class="bdg-recent">
        <button
          v-for="r in recentUnlocked"
          :key="r.id"
          class="bdg-recent-item"
          @click="openDetail(r)"
        >
          <span class="bdg-recent-ico" :class="'ra-' + r.rarity">
            <img :src="r.image" :alt="r.name" loading="lazy" />
          </span>
          <span class="bdg-recent-main">
            <span class="bdg-recent-name">{{ r.name }}</span>
            <span class="bdg-recent-date">{{ r.dateText }}</span>
          </span>
          <span v-if="r.isNew" class="bdg-new">NEW</span>
        </button>
      </div>
    </section>

    <!-- 下一枚近在咫尺 -->
    <section v-if="topProgress.length" class="bdg-panel">
      <div class="bdg-panel-head">
        <h3 class="bdg-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bullseye"/></svg> 下一枚近在咫尺</h3>
        <span class="bdg-scope">继续学习 马上到手</span>
      </div>
      <div class="bdg-next">
        <button
          v-for="t in topProgress"
          :key="t.id"
          class="bdg-next-card"
          @click="openDetail(t)"
        >
          <span class="bdg-next-ico" :class="'ra-' + t.rarity">
            <img :src="t.image" :alt="t.name" loading="lazy" />
          </span>
          <span class="bdg-next-main">
            <span class="bdg-next-l1">
              <span class="bdg-next-name">{{ t.name }}</span>
              <span class="bdg-next-pct" :class="'ra-text-' + t.rarity">{{ t.pct }}%</span>
            </span>
            <span class="bdg-prog-track"><span class="bdg-prog-fill" :class="'ra-fill-' + t.rarity" :style="{ width: t.pct + '%' }"></span></span>
            <span class="bdg-next-hint">还差 {{ t.target - t.current }} 步（{{ t.current }} / {{ t.target }}）</span>
          </span>
        </button>
      </div>
    </section>

    <!-- 稀有度筛选（唯一分类维度） -->
    <div class="bdg-toolbar">
      <nav class="bdg-filters" aria-label="按稀有度筛选徽章">
        <button
          v-for="r in rarityFilters"
          :key="r.key"
          class="bdg-filter"
          :class="['ra-' + r.key, activeRarity === r.key ? 'active' : '']"
          :aria-pressed="activeRarity === r.key"
          @click="toggleRarity(r.key)"
        >
          <i class="bdg-filter-dot"></i>
          <span>{{ r.label }}</span>
          <b>{{ r.key === 'all' ? allStats.unlocked + '/' + allStats.total : rarityStats[r.key].unlocked + '/' + rarityStats[r.key].total }}</b>
        </button>
      </nav>
      <span class="bdg-toolbar-note">按稀有度浏览 · 共 {{ totalCount }} 枚</span>
    </div>

    <!-- 徽章墙：按稀有度分区陈列 -->
    <template v-if="rarityGroups.length">
      <section v-for="g in rarityGroups" :key="g.key" class="bdg-section">
        <div class="bdg-sec-head">
          <h3 class="bdg-sec-title" :class="'ra-text-' + g.key">
            <i class="bdg-sec-dot"></i>{{ g.label }}
            <span class="bdg-sec-sub">已点亮 {{ g.unlocked }} / {{ g.defs.length }}</span>
          </h3>
          <span class="bdg-sec-line"></span>
        </div>
        <div class="bdg-grid" :class="'sec-' + g.key">
          <button
            v-for="def in g.defs"
            :key="def.id"
            class="bdg-card"
            :class="['ra-' + def.rarity, unlockedSet.has(def.id) ? 'is-unlocked' : 'is-locked']"
            @click="openDetail(def)"
          >
            <span v-if="isNewBadge(def.id)" class="bdg-new">NEW</span>
            <span class="bdg-medal" :class="'ra-' + def.rarity">
              <img :src="def.image" :alt="def.name" loading="lazy" />
              <svg class="ui-svg bdg-lock" v-if="!unlockedSet.has(def.id)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-lock"/></svg>
              <svg class="ui-svg bdg-check" v-else aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>
            </span>
            <span class="bdg-tick" :class="'ra-text-' + def.rarity">{{ RARITY_LABELS[def.rarity] }}</span>
            <span class="bdg-name">{{ def.name }}</span>
            <span class="bdg-desc">{{ def.desc }}</span>
            <span v-if="unlockedSet.has(def.id)" class="bdg-date">{{ badgeDate(def.id) || '已解锁' }}</span>
            <div v-else-if="badgeProgress(def)" class="bdg-prog">
              <div class="bdg-prog-track"><div class="bdg-prog-fill" :class="'ra-fill-' + def.rarity" :style="{ width: progPct(def) + '%' }"></div></div>
              <span class="bdg-prog-text">{{ badgeProgress(def).current }} / {{ badgeProgress(def).target }}</span>
            </div>
            <span v-else class="bdg-date bdg-date-locked"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-hourglass-half"/></svg> 继续探索解锁</span>
          </button>
        </div>
      </section>
    </template>
    <div v-else class="bdg-empty">
      <div class="bdg-empty-ico"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-medal"/></svg></div>
      <div class="bdg-empty-title">暂无徽章</div>
      <div class="bdg-empty-desc">当前稀有度下还没有徽章，去看看其他稀有度吧</div>
      <button class="bdg-clear" @click="resetFilter">查看全部徽章</button>
    </div>

    <!-- 详情弹窗：Teleport 到 body，脱离 shell 的 backdrop-filter 包含块 -->
    <Teleport to="body">
      <div v-if="detail" class="bdg-modal-mask" @click.self="closeDetail">
        <div class="bdg-modal" :class="'ra-' + detail.rarity">
          <button class="bdg-modal-close" @click="closeDetail" aria-label="关闭"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
          <div class="bdg-stage" :class="['ra-' + detail.rarity, unlockedSet.has(detail.id) ? 'unlocked' : 'locked']">
            <span class="bdg-stage-ring r1"></span>
            <span class="bdg-stage-ico">
              <img :src="detail.image" :alt="detail.name" />
              <i v-if="!unlockedSet.has(detail.id)" class="bdg-stage-lock"><i class="lock"></i></i>
            </span>
          </div>
          <div class="bdg-modal-body">
            <div class="bdg-modal-name">{{ detail.name }}</div>
            <div class="bdg-modal-desc">{{ detail.desc }}</div>
            <div class="bdg-modal-meta">
              <span class="bdg-meta-tag" :class="'ra-text-' + detail.rarity">{{ RARITY_LABELS[detail.rarity] }}</span>
              <span class="bdg-meta-tag" v-if="unlockedSet.has(detail.id)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-circle"/></svg> {{ badgeDate(detail.id) || '已解锁' }}</span>
              <span class="bdg-meta-tag" v-else>尚未解锁</span>
            </div>
            <div v-if="!unlockedSet.has(detail.id) && badgeProgress(detail)" class="bdg-modal-prog">
              <div class="bdg-prog-track"><div class="bdg-prog-fill" :class="'ra-fill-' + detail.rarity" :style="{ width: progPct(detail) + '%' }"></div></div>
              <span class="bdg-prog-text">当前 {{ badgeProgress(detail).current }} / {{ badgeProgress(detail).target }} · 还差 {{ badgeProgress(detail).target - badgeProgress(detail).current }}</span>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>

  <div v-else class="bdg-loading">
    <div class="placeholder">加载成就中…</div>
  </div>
</template>

<script>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import http from '@/api/http';
import { useSiteStore } from '@/stores/siteStore';
import { buildBadgeDefs, getBadgeProgress, RARITY_LABELS, RARITY_COLORS } from '@/data/badgeDefs';
import { ACHIEVEMENT_MEDALS, BADGE_NAME_FIX } from '@/data/achievementImages';
import './badges.css';

// 稀有度分区陈列顺序（从高到低）——也是页面唯一的分类维度
const RARITY_SECTIONS = [
  { key: 'legendary', label: '传说', icon: 'crown' },
  { key: 'epic', label: '史诗', icon: 'gem' },
  { key: 'rare', label: '稀有', icon: 'medal' },
  { key: 'uncommon', label: '优秀', icon: 'award' },
  { key: 'common', label: '普通', icon: 'certificate' },
];

export default {
  name: 'BadgesView',
  setup() {
    const siteStore = useSiteStore();
    const loaded = ref(false);
    const userData = ref({});
    const defs = ref([]);
    const chapters = ref([]);
    const activeRarity = ref('all');
    const detail = ref(null);
    const medalMap = ref({ ...ACHIEVEMENT_MEDALS });

    // 已解锁徽章 id -> 解锁日期（来自 user-data.badges）
    const badgeDateMap = ref({});

    // 只有配了真实徽章图片的条目才上墙；稀有度以图片清单为准
    const medalDefs = computed(() => defs.value
      .filter((d) => !!medalMap.value[d.id])
      .map((d) => {
        const m = medalMap.value[d.id];
        return {
          ...d,
          rarity: m.rarity || d.rarity,
          name: BADGE_NAME_FIX[d.id] || d.name,
          image: '/image/achievement/' + m.file,
        };
      }));

    // ---- 计算 ctx：章节 + 完成状态（判定条件仍用完整 defs，口径不变）----
    const ctx = computed(() => {
      const sections = (defs.value.length ? chapters.value : []).flatMap((ch) => ch.sections || []);
      const doneSet = new Set();
      const map = userData.value.completedSections || {};
      Object.keys(map).forEach((k) => { if (map[k]) doneSet.add(k); });
      const prog = userData.value.progress || {};
      Object.keys(prog).forEach((k) => { if (prog[k]) doneSet.add(k); });
      const sectionIdSet = new Set(sections.map((s) => s.id));
      return {
        userData: userData.value,
        chapters: chapters.value,
        doneSet,
        accent: siteStore.themeColor,
        totalSections: sections.length,
        completedCount: [...doneSet].filter((id) => sectionIdSet.has(id)).length,
        notesCount: countNotes(userData.value.notes),
        qStats: userData.value.quizStats || {},
        taskDone: countTasksDone(userData.value.tasks, siteStore.siteKey),
        vocabMastered: countVocabMastered(userData.value.vocab),
      };
    });

    // 已解锁判定：云端记录过就恒为已解锁，未记录过的按当前条件实时判定
    const unlockedSet = computed(() => {
      const set = new Set();
      for (const d of medalDefs.value) {
        const stored = Object.prototype.hasOwnProperty.call(badgeDateMap.value, d.id);
        let met = false;
        try { met = !!d.condition(ctx.value); } catch (_) { /* 单条异常不影响整页 */ }
        if (stored || met) set.add(d.id);
      }
      return set;
    });

    const totalCount = computed(() => medalDefs.value.length);
    const unlockedCount = computed(() => unlockedSet.value.size);
    const pct = computed(() => (totalCount.value ? Math.round((unlockedCount.value / totalCount.value) * 100) : 0));
    const allStats = computed(() => ({ unlocked: unlockedCount.value, total: totalCount.value }));

    // 统计卡：按稀有度把已解锁部分拆成五段彩色进度
    const statSegments = computed(() => RARITY_SECTIONS.map((r) => ({
      key: r.key,
      color: RARITY_COLORS[r.key],
      width: totalCount.value ? (rarityStats.value[r.key].unlocked / totalCount.value) * 100 : 0,
    })).filter((s) => s.width > 0));

    const rarities = RARITY_SECTIONS.map((r) => ({ key: r.key, label: r.label }));
    const rarityFilters = [{ key: 'all', label: '全部' }].concat(rarities);
    const rarityStats = computed(() => {
      const stats = {};
      rarities.forEach((r) => { stats[r.key] = { unlocked: 0, total: 0 }; });
      for (const d of medalDefs.value) {
        const k = d.rarity || 'common';
        if (!stats[k]) stats[k] = { unlocked: 0, total: 0 };
        stats[k].total += 1;
        if (unlockedSet.value.has(d.id)) stats[k].unlocked += 1;
      }
      return stats;
    });

    const filteredDefs = computed(() => activeRarity.value === 'all'
      ? medalDefs.value
      : medalDefs.value.filter((d) => d.rarity === activeRarity.value));

    // 组内：已解锁在前（新的在前），未解锁按进度降序
    const rarityGroups = computed(() => {
      const ts = (id) => {
        const d = badgeDateMap.value[id];
        if (!d) return 0;
        try { return new Date(d).getTime() || 0; } catch (_) { return 0; }
      };
      const pctOf = (d) => {
        const p = getBadgeProgress(d, ctx.value);
        return p && p.target > 0 ? p.current / p.target : 0;
      };
      return RARITY_SECTIONS.map((s) => {
        const list = filteredDefs.value.filter((d) => d.rarity === s.key);
        const sorted = list.slice().sort((a, b) => {
          const ua = unlockedSet.value.has(a.id) ? 1 : 0;
          const ub = unlockedSet.value.has(b.id) ? 1 : 0;
          if (ua !== ub) return ub - ua;
          if (ua) return ts(b.id) - ts(a.id);
          return pctOf(b) - pctOf(a);
        });
        return { ...s, defs: sorted, unlocked: sorted.filter((d) => unlockedSet.value.has(d.id)).length };
      }).filter((g) => g.defs.length);
    });

    const recentUnlocked = computed(() => {
      const arr = [];
      for (const d of medalDefs.value) {
        if (!unlockedSet.value.has(d.id)) continue;
        const date = badgeDateMap.value[d.id];
        let ts = 0;
        try { ts = date ? new Date(date).getTime() || 0 : 0; } catch (_) { ts = 0; }
        arr.push({ ...d, ts, isNew: ts ? Date.now() - ts < 7 * 86400000 : false, dateText: date ? badgeDate(d.id) || '已解锁' : '已解锁' });
      }
      arr.sort((a, b) => b.ts - a.ts);
      return arr.slice(0, 6);
    });
    const lastUnlocked = computed(() => recentUnlocked.value[0] || null);

    const topProgress = computed(() => {
      const arr = [];
      for (const d of medalDefs.value) {
        if (unlockedSet.value.has(d.id)) continue;
        const p = getBadgeProgress(d, ctx.value);
        if (!p || p.target <= 0) continue;
        const p2 = Math.min(100, Math.round((p.current / p.target) * 100));
        if (p2 <= 0) continue;
        arr.push({ ...d, current: p.current, target: p.target, pct: p2 });
      }
      arr.sort((a, b) => b.pct - a.pct || b.current / b.target - a.current / a.target);
      return arr.slice(0, 3);
    });

    function toggleRarity(key) { activeRarity.value = key; }
    function resetFilter() { activeRarity.value = 'all'; }

    function openDetail(def) { detail.value = def; }
    function closeDetail() { detail.value = null; }

    function onKeydown(e) { if (e.key === 'Escape') closeDetail(); }
    watch(detail, (v) => {
      const sc = document.querySelector('.shell-content');
      if (v) {
        document.addEventListener('keydown', onKeydown);
        if (sc) sc.style.setProperty('overflow', 'hidden');
      } else {
        document.removeEventListener('keydown', onKeydown);
        if (sc) sc.style.removeProperty('overflow');
      }
    });
    onBeforeUnmount(() => {
      document.removeEventListener('keydown', onKeydown);
      const sc = document.querySelector('.shell-content');
      if (sc) sc.style.removeProperty('overflow');
    });

    function badgeProgress(def) { return getBadgeProgress(def, ctx.value); }
    function progPct(def) {
      const p = getBadgeProgress(def, ctx.value);
      return p && p.target > 0 ? Math.min(100, Math.round((p.current / p.target) * 100)) : 0;
    }
    function badgeDate(id) {
      const d = badgeDateMap.value[id];
      if (!d) return '';
      try { return new Date(d).toLocaleDateString('zh-CN'); } catch (_) { return ''; }
    }
    function isNewBadge(id) {
      const d = badgeDateMap.value[id];
      if (!d) return false;
      try { return Date.now() - new Date(d).getTime() < 7 * 86400000; } catch (_) { return false; }
    }

    function countNotes(notes) {
      if (!notes) return 0;
      return Object.values(notes).filter((n) => {
        if (!n) return false;
        const text = typeof n === 'string' ? n : (n.content || '');
        return String(text).trim().length > 0;
      }).length;
    }

    function countTasksDone(tasks, site) {
      if (Array.isArray(tasks)) {
        const done = tasks.filter((t) => t && t.completed).length;
        if (done > 0 || tasks.length) return done;
      }
      try {
        const raw = localStorage.getItem(`c_task_list_${site || 'grammar'}`);
        if (!raw) return 0;
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list.filter((t) => t && t.completed).length : 0;
      } catch (_) { return 0; }
    }

    function countVocabFrom(kvObj) {
      if (!kvObj || typeof kvObj !== 'object') return 0;
      let n = 0;
      for (const idx in kvObj) {
        if (!idx.endsWith('_progress')) continue;
        const p = kvObj[idx];
        if (!p || typeof p !== 'object') continue;
        Object.keys(p).forEach((w) => { if (p[w] && (p[w].level || 0) >= 5) n += 1; });
      }
      return n;
    }
    function countVocabMastered(vocabData) {
      const cloud = countVocabFrom(vocabData && vocabData.kv);
      let local = 0;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith('vocab7_') || !k.endsWith('_progress')) continue;
          const p = JSON.parse(localStorage.getItem(k) || '{}') || {};
          Object.keys(p).forEach((w) => { if (p[w] && (p[w].level || 0) >= 5) local += 1; });
        }
      } catch (_) { /* 本地缓存不可用时只用云端数据 */ }
      return Math.max(cloud, local);
    }

    onMounted(async () => {
      await siteStore.loadSiteConfig();
      defs.value = buildBadgeDefs(siteStore.siteKey || 'grammar');
      // 运行时读一次清单：以后只加图片也能自动上墙，内置映射作为离线兜底
      fetch('/image/achievement/_manifest.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((list) => {
          if (!Array.isArray(list) || !list.length) return;
          const map = {};
          list.forEach((m) => { if (m && m.id && m.file) map[m.id] = m; });
          if (Object.keys(map).length) medalMap.value = map;
        })
        .catch(() => { /* 清单读取失败时沿用内置映射 */ });
      try {
        const [chs, data] = await Promise.all([http('/api/chapters'), http('/api/user-data')]);
        chapters.value = chs || [];
        userData.value = data || {};
        const map = {};
        ((data && data.badges) || []).forEach((b) => { if (b && b.id) map[b.id] = b.date; });
        badgeDateMap.value = map;
        persistNewlyEarned((data && data.badges) || []);
      } catch (e) {
        console.error('badges load failed', e);
      } finally {
        loaded.value = true;
      }
    });

    // 已达成但云端未记录的徽章写回 user-data.badges（解锁即收藏）
    function persistNewlyEarned(existingArr) {
      const existing = new Set((existingArr || []).map((b) => b && b.id));
      const now = new Date().toISOString();
      const added = [];
      for (const d of medalDefs.value) {
        if (existing.has(d.id)) continue;
        let met = false;
        try { met = !!d.condition(ctx.value); } catch (_) { /* 单条异常跳过 */ }
        if (met) added.push({ id: d.id, date: now });
      }
      if (!added.length) return;
      for (const b of added) badgeDateMap.value[b.id] = b.date;
      const next = [...(existingArr || []), ...added];
      http('/api/user-data', { method: 'POST', body: { badges: next } }).catch(() => { /* 离线时下次进入再补录 */ });
    }

    return {
      loaded, RARITY_LABELS, RARITY_COLORS,
      totalCount, unlockedCount, unlockedSet, pct, allStats, statSegments,
      activeRarity, rarities, rarityFilters, rarityStats, rarityGroups,
      recentUnlocked, lastUnlocked, topProgress, isNewBadge,
      toggleRarity, resetFilter, detail, openDetail, closeDetail,
      badgeProgress, progPct, badgeDate,
    };
  },
};
</script>
