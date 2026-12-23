<template>
  <div class="dash-view">
    <!-- ===== 页头 ===== -->
    <div class="da-head">
      <div class="da-head-left">
        <span class="da-eyebrow">Analytics</span>
        <h1 class="da-h1">学习记录</h1>
      </div>
      <div class="da-head-right">
        <span v-if="updatedAt" class="da-updated"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg>更新于 {{ updatedAt }}</span>
        <button class="da-refresh" :disabled="loading" @click="load">
          <svg class="ui-svg" :class="{ spin: loading }" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg>刷新
        </button>
      </div>
    </div>

    <!-- ===== 统计卡 ===== -->
    <section class="da-stats">
      <div class="da-stat">
        <div class="da-stat-icon c-blue"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-line"/></svg></div>
        <div class="da-stat-body">
          <span class="da-stat-num">{{ fmtCompact(weekSum) }}</span>
          <span class="da-stat-lbl">本周学习时长</span>
        </div>
        <span class="da-stat-sub" :class="weekDelta.cls">{{ weekDelta.txt }}</span>
      </div>
      <div class="da-stat">
        <div class="da-stat-icon c-orange"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg></div>
        <div class="da-stat-body">
          <span class="da-stat-num">{{ fmtCompact(avgDaily) }}</span>
          <span class="da-stat-lbl">日均时长</span>
        </div>
        <span class="da-stat-sub flat">峰值 {{ peakMinutes }} 分钟</span>
      </div>
      <div class="da-stat">
        <div class="da-stat-icon c-red"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-fire"/></svg></div>
        <div class="da-stat-body">
          <span class="da-stat-num">{{ streak }} 天</span>
          <span class="da-stat-lbl">连续打卡</span>
        </div>
        <span class="da-stat-sub flat">累计 {{ totalDays }} 天</span>
      </div>
      <div class="da-stat">
        <div class="da-stat-icon c-accent"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg></div>
        <div class="da-stat-body">
          <span class="da-stat-num">{{ reviewList.length }}</span>
          <span class="da-stat-lbl">待复习</span>
        </div>
        <span class="da-stat-sub flat">{{ reviewList.length ? '最久 ' + reviewList[0].daysDiff + ' 天前' : '暂无' }}</span>
      </div>
    </section>

    <!-- ===== 学习时长趋势 + 章节时长分布 ===== -->
    <section class="da-grid-main">
      <!-- 趋势图 -->
      <div class="da-panel">
        <div class="da-panel-head">
          <h3 class="da-title"><svg class="ui-svg t-blue" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-area"/></svg> 学习时长趋势</h3>
          <div class="da-seg">
            <button v-for="r in chartRanges" :key="r.key" class="da-seg-btn" :class="{ active: chartRange === r.key }" @click="chartRange = r.key">{{ r.label }}</button>
          </div>
        </div>
        <div v-if="loading" class="da-skeleton"></div>
        <template v-else>
          <div class="da-trend-wrap">
            <div class="da-trend-y">
              <span v-for="(t, i) in yTicks" :key="i" :style="{ top: t.topPct + '%' }">{{ t.label }}</span>
            </div>
            <div class="da-trend-main">
              <div class="da-trend-canvas" @mousemove="onTrendMove" @mouseleave="hoverIdx = -1">
                <svg :viewBox="`0 0 ${LW} ${LH}`" preserveAspectRatio="none" class="da-trend-svg">
                  <defs>
                    <linearGradient id="daAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" style="stop-color: var(--accent); stop-opacity: 0.25;" />
                      <stop offset="100%" style="stop-color: var(--accent); stop-opacity: 0.02;" />
                    </linearGradient>
                  </defs>
                  <g>
                    <line v-for="(t, i) in yTicks" :key="'g' + i" class="da-grid-line"
                      :x1="PAD" :y1="t.y" :x2="LW - PAD" :y2="t.y" />
                  </g>
                  <template v-if="!trendEmpty">
                    <path v-if="trendArea" :d="trendArea" fill="url(#daAreaFill)" />
                    <path v-if="trendPath" :d="trendPath" class="da-trend-line" />
                    <line v-if="trendAvg > 0" class="da-avg-line" :x1="PAD" :y1="avgY" :x2="LW - PAD" :y2="avgY" />
                    <line v-if="hoverIdx >= 0 && trendPts[hoverIdx]" class="da-hover-line"
                      :x1="trendPts[hoverIdx].x" :y1="PAD" :x2="trendPts[hoverIdx].x" :y2="LH - PAD" />
                    <circle v-if="hoverIdx >= 0 && trendPts[hoverIdx]" :cx="trendPts[hoverIdx].x" :cy="trendPts[hoverIdx].y" r="4.5" class="da-dot-hover" />
                    <circle v-if="trendPts.length" :cx="trendPts[trendPts.length - 1].x" :cy="trendPts[trendPts.length - 1].y" r="5" class="da-dot-last" />
                  </template>
                  <line v-else class="da-base-dash" :x1="PAD" :y1="LH - PAD" :x2="LW - PAD" :y2="LH - PAD" />
                </svg>
                <div v-if="trendEmpty" class="da-trend-empty">暂无学习记录</div>
                <div v-if="!trendEmpty && trendAvg > 0" class="da-avg-label" :style="{ top: avgTopPct + '%' }">均值 {{ fmtCompact(trendAvg) }}</div>
                <div v-if="!trendEmpty && hoverIdx >= 0 && trendPts[hoverIdx]" class="da-trend-tip"
                  :style="{ left: trendPts[hoverIdx].x / LW * 100 + '%', top: trendPts[hoverIdx].y / LH * 100 + '%' }">
                  <b>{{ trendPts[hoverIdx].label }}</b>
                  <span>{{ trendPts[hoverIdx].minutes }} 分钟</span>
                </div>
              </div>
              <div class="da-trend-x">
                <span v-for="(l, i) in xLabels" :key="i" :style="{ left: l.leftPct + '%' }">{{ l.label }}</span>
              </div>
            </div>
          </div>
          <div class="da-trend-legend">
            <span v-if="!trendEmpty"><i class="lg-solid"></i>每日时长</span>
            <span v-if="!trendEmpty && trendAvg > 0"><i class="lg-dash"></i>均值 {{ fmtCompact(trendAvg) }}</span>
            <span class="lg-peak">{{ trendEmpty ? '暂无学习记录' : '峰值 ' + fmtCompact(trendPeak) }}</span>
          </div>
        </template>
      </div>

      <!-- 章节时长分布环图 -->
      <div class="da-panel">
        <div class="da-panel-head">
          <h3 class="da-title"><svg class="ui-svg t-purple" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-pie"/></svg> 章节时长分布</h3>
          <span class="da-scope">累计</span>
        </div>
        <div v-if="loading" class="da-skeleton"></div>
        <div v-else-if="donutSegs.length" class="da-donut-wrap" @mouseleave="hoverSeg = -1">
          <svg viewBox="0 0 120 120" class="da-donut">
            <circle cx="60" cy="60" r="46" class="da-donut-track" />
            <circle v-for="(s, i) in donutSegs" :key="i" cx="60" cy="60" r="46"
              class="da-donut-seg" :class="['seg-' + (i + 1), { dim: hoverSeg > -1 && hoverSeg !== i }]"
              :stroke-dasharray="s.dash" :stroke-dashoffset="s.offset" />
            <text x="60" y="56" text-anchor="middle" class="da-donut-num">{{ donutTotalTxt }}</text>
            <text x="60" y="71" text-anchor="middle" class="da-donut-label">累计学习</text>
          </svg>
          <div class="da-donut-legend">
            <div v-for="(s, i) in donutSegs" :key="i" class="da-dl-item"
              :class="{ dim: hoverSeg > -1 && hoverSeg !== i }"
              @mouseenter="hoverSeg = i">
              <span class="da-dl-dot" :class="'seg-' + (i + 1)"></span>
              <span class="da-dl-name" :title="s.title">{{ s.title }}</span>
              <span class="da-dl-val">{{ fmtCompact(s.minutes) }}</span>
              <span class="da-dl-pct" :class="'seg-' + (i + 1)">{{ s.pct }}%</span>
              <div class="da-dl-track"><div class="da-dl-fill" :class="'seg-' + (i + 1)" :style="{ width: s.pct + '%' }"></div></div>
            </div>
          </div>
        </div>
        <div v-else class="da-empty"><svg class="ui-svg da-empty-ico c-purple" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-pie"/></svg><p>还没有章节学习时长</p></div>
      </div>
    </section>

    <!-- ===== 学习热力图 + 章节排行 ===== -->
    <section class="da-grid-main">
      <div class="da-panel">
        <div class="da-panel-head">
          <h3 class="da-title"><svg class="ui-svg t-orange" aria-hidden="true"><use href="/icons/nav-icons.svg#i-calendar-days"/></svg> 学习热力图</h3>
          <span class="da-scope">近 13 周</span>
        </div>
        <div v-if="loading" class="da-skeleton"></div>
        <template v-else>
          <div class="da-heat">
            <div class="da-heat-months">
              <span v-for="m in heatMonths" :key="m.col" :style="{ gridColumnStart: m.col }">{{ m.label }}</span>
            </div>
            <div class="da-heat-week">
              <span v-for="(w, i) in HEAT_WEEK_LABELS" :key="i">{{ w }}</span>
            </div>
            <div class="da-heat-grid">
              <div v-for="(c, i) in heatCells" :key="i"
                class="da-heat-cell" :class="'lv-' + c.level"
                :title="c.key + (c.minutes ? ' · 学习 ' + c.minutes + ' 分钟' : '')"></div>
            </div>
          </div>
          <div class="da-heat-legend">
            <span>少</span>
            <span class="da-hs lv-0"></span><span class="da-hs lv-1"></span><span class="da-hs lv-2"></span><span class="da-hs lv-3"></span><span class="da-hs lv-4"></span>
            <span>多</span>
          </div>
        </template>
      </div>

      <div class="da-panel">
        <div class="da-panel-head">
          <h3 class="da-title"><svg class="ui-svg t-gold" aria-hidden="true"><use href="/icons/nav-icons.svg#i-ranking-star"/></svg> 章节时长 TOP5</h3>
          <router-link class="da-go-link" :to="courseEntry">去学习 <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></router-link>
        </div>
        <div v-if="loading" class="da-skeleton"></div>
        <div v-else-if="chapterRank.length" class="da-rank">
          <div v-for="(r, i) in chapterRank" :key="r.id" class="da-rank-item">
            <span class="da-rank-no" :class="{ top: i < 3 }">{{ i + 1 }}</span>
            <div class="da-rank-main">
              <div class="da-rank-l1">
                <span class="da-rank-name" :title="r.title">{{ r.title }}</span>
                <span class="da-rank-time">{{ r.minutes }} 分钟</span>
              </div>
              <div class="da-rank-track"><div class="da-rank-fill" :style="{ width: (r.minutes / rankMax) * 100 + '%' }"></div></div>
              <div class="da-rank-meta">
                <span>完成 {{ r.done }}/{{ r.total }} 节</span>
                <span class="da-rank-pct">{{ r.pct }}%</span>
              </div>
            </div>
          </div>
        </div>
        <div v-else class="da-empty"><svg class="ui-svg da-empty-ico c-gold" aria-hidden="true"><use href="/icons/nav-icons.svg#i-ranking-star"/></svg><p>暂无章节学习数据</p></div>
      </div>
    </section>

    <!-- ===== 学习活动（待复习 + 书签 + 笔记） ===== -->
    <section class="da-grid-3">
      <div class="da-panel">
        <h3 class="da-title"><svg class="ui-svg t-green" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg> 待复习</h3>
        <ul v-if="reviewList.length" class="da-mini-list">
          <li v-for="r in reviewList.slice(0, 6)" :key="r.sectionId" class="da-mini-item link" @click="goSection(r.sectionId)">
            <div class="da-mini-main">
              <div class="da-mini-title">{{ r.secTitle }}</div>
              <div class="da-mini-sub">{{ r.chTitle }}</div>
            </div>
            <span class="da-review-days" :class="{ hot: r.daysDiff >= 30 }">{{ r.daysDiff }} 天前</span>
          </li>
        </ul>
        <div v-else class="da-empty"><svg class="ui-svg da-empty-ico c-green" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg><p>暂无待复习内容</p></div>
      </div>

      <div class="da-panel">
        <div class="da-panel-head">
          <h3 class="da-title"><svg class="ui-svg t-cyan" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bookmark"/></svg> 我的书签</h3>
          <span class="da-chip">{{ bookmarkList.length }}</span>
        </div>
        <ul v-if="bookmarkList.length" class="da-mini-list">
          <li v-for="b in bookmarkList" :key="b.sectionId" class="da-mini-item link">
            <div class="da-mini-main" @click="goSection(b.sectionId)">
              <div class="da-mini-title">{{ b.secTitle }}</div>
              <div class="da-mini-sub">{{ b.chTitle }} · {{ timeAgo(b.date) }}</div>
            </div>
            <button class="da-remove-btn" @click.prevent="removeBookmark(b.sectionId)" title="移除"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
          </li>
        </ul>
        <div v-else class="da-empty"><svg class="ui-svg da-empty-ico c-cyan" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bookmark"/></svg><p>暂无书签</p></div>
      </div>

      <div class="da-panel">
        <h3 class="da-title"><svg class="ui-svg t-rose" aria-hidden="true"><use href="/icons/nav-icons.svg#i-note-sticky"/></svg> 最近笔记</h3>
        <ul v-if="notesList.length" class="da-mini-list">
          <li v-for="n in notesList.slice(0, 6)" :key="n.sectionId" class="da-mini-item link" @click="goSection(n.sectionId)">
            <div class="da-mini-main">
              <div class="da-mini-title">{{ n.secTitle }}</div>
              <div class="da-mini-sub">{{ n.chTitle }} · {{ timeAgo(n.updatedAt) }}</div>
            </div>
            <div class="da-mini-excerpt">{{ n.excerpt }}</div>
          </li>
        </ul>
        <div v-else class="da-empty"><svg class="ui-svg da-empty-ico c-rose" aria-hidden="true"><use href="/icons/nav-icons.svg#i-note-sticky"/></svg><p>还没有笔记</p></div>
      </div>
    </section>

    <!-- ===== 学习记录表 ===== -->
    <section class="da-panel da-table-panel">
      <h3 class="da-title"><svg class="ui-svg t-slate" aria-hidden="true"><use href="/icons/nav-icons.svg#i-table-list"/></svg> 学习记录明细</h3>
      <div class="da-toolbar">
        <div class="da-search">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
          <input v-model="keyword" type="text" placeholder="搜索章节或小节…" />
        </div>
        <div class="da-seg">
          <button v-for="f in statusFilters" :key="f.key" class="da-seg-btn" :class="{ active: status === f.key }" @click="status = f.key; page = 1">{{ f.label }}</button>
        </div>
      </div>
      <table class="da-table">
        <thead>
          <tr>
            <th v-for="col in tableCols" :key="col.key" class="sortable" :class="sortIndicator(col.key)" @click="toggleSort(col.key)">
              {{ col.label }}
              <i class="da-sort-arrow"></i>
            </th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in pagedRows" :key="row.sectionId">
            <td class="da-td-ch" data-label="章">{{ row.chTitle }}</td>
            <td class="da-td-sec" data-label="小节"><a class="da-link" @click.prevent="goSection(row.sectionId)">{{ row.secTitle }}</a></td>
            <td class="da-td-date" data-label="日期">{{ row.date ? formatDate(row.date) : '-' }}</td>
            <td class="da-td-time" data-label="时长">{{ row.studyTime ? formatStudyTime(row.studyTime) : '-' }}</td>
            <td data-label="状态"><span class="da-badge-status" :class="row.done ? 'done' : 'todo'">{{ row.done ? '已完成' : '未学习' }}</span></td>
            <td class="da-td-go"><button class="da-go-btn" @click="goSection(row.sectionId)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-up-right-from-square"/></svg></button></td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filteredRows.length && !loading" class="da-table-empty">没有匹配的学习记录</div>
      <div v-if="totalPages > 1" class="da-pagination">
        <button class="da-pg-btn" :disabled="page === 1" @click="page--"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-left"/></svg></button>
        <span class="da-pg-info">{{ page }} / {{ totalPages }}</span>
        <button class="da-pg-btn" :disabled="page === totalPages" @click="page++"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></button>
      </div>
    </section>
  </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import http from '@/api/http';
import { reportSaveFailed, reportSaveOk } from '@/network/saveHealth';
import { useSiteStore } from '@/stores/siteStore';
import { pathForSection } from '@/data/courseModules';
import { useCourseEntry, adoptServerResume } from '@/lib/courseResume';
import './dashboard.css';

const PAGE_SIZE = 15;
const REVIEW_INTERVAL = 3;
const WEEK_DAYS = ['日', '一', '二', '三', '四', '五', '六'];
const HEAT_WEEK_LABELS = ['一', '', '三', '', '五', '', '日'];
const HEAT_WEEKS = 13;

// 趋势图 SVG 画布
const LW = 640, LH = 200, PAD = 30;

function getLocalDateKey(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function formatStudyTime(m) {
  m = m || 0;
  const h = Math.floor(m / 60), r = m % 60;
  if (h && r) return `${h}小时${r}分`;
  if (h) return `${h}小时`;
  return `${r}分钟`;
}
function fmtCompact(m) {
  m = m || 0;
  const h = Math.floor(m / 60), r = m % 60;
  if (h && r) return `${h}h ${r}m`;
  if (h) return `${h}h`;
  return `${r}m`;
}

export default {
  name: 'DashboardView',
  setup() {
    const siteStore = useSiteStore();
    const router = useRouter();
    // 「去学习」落到**上次在读的模块 + 那一节**（与侧边栏/首页同一套规则，见 courseResume）：
    // 写死 /course 会让切到翻译的用户从这里点进来又回到语法，像"选择没保存"。
    const courseEntry = useCourseEntry();
    const chapters = ref([]);
    const userData = ref({});
    const loading = ref(true);
    const updatedAt = ref('');
    const keyword = ref('');
    const status = ref('all');
    const page = ref(1);

    // 排序
    const tableCols = [
      { key: 'chTitle', label: '章节' },
      { key: 'secTitle', label: '小节' },
      { key: 'date', label: '完成日期' },
      { key: 'studyTime', label: '时长' },
    ];
    const sortKey = ref(null);
    const sortDir = ref('asc');
    function toggleSort(key) {
      if (sortKey.value === key) sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
      else { sortKey.value = key; sortDir.value = 'asc'; }
    }
    function sortIndicator(key) {
      if (sortKey.value !== key) return '';
      return sortDir.value === 'asc' ? 'sort-asc' : 'sort-desc';
    }

    const allSections = computed(() => {
      const out = [];
      for (const ch of chapters.value) {
        for (const s of ch.sections) {
          out.push({
            ...s, chTitle: ch.title, done: doneSet.value.has(s.id),
            date: (userData.value.completedDates && userData.value.completedDates[s.id]) || '',
            studyTime: (userData.value.sectionStudyTime && userData.value.sectionStudyTime[s.id]) || 0,
          });
        }
      }
      return out;
    });
    const doneSet = computed(() => {
      const set = new Set();
      const map = userData.value.completedSections || {};
      Object.keys(map).forEach((k) => { if (map[k]) set.add(k); });
      const prog = userData.value.progress || {};
      Object.keys(prog).forEach((k) => { if (prog[k]) set.add(k); });
      return set;
    });

    const streak = computed(() => userData.value.streak || 0);
    const totalDays = computed(() => userData.value.totalDays || 0);
    const totalStudyTime = computed(() => userData.value.totalStudyTime || 0);
    const avgDaily = computed(() => {
      const d = userData.value.totalDays || 0;
      return d > 0 ? Math.round(totalStudyTime.value / d) : 0;
    });

    // 统计卡：本周 / 上周时长
    function sumMinutes(offsetDays, n) {
      const rec = userData.value.studyRecords || {};
      let s = 0;
      for (let i = 0; i < n; i++) {
        s += rec[getLocalDateKey(new Date(Date.now() - (offsetDays + i) * 86400000))] || 0;
      }
      return s;
    }
    const weekSum = computed(() => sumMinutes(0, 7));
    const lastWeekSum = computed(() => sumMinutes(7, 7));
    const weekDelta = computed(() => {
      if (!weekSum.value && !lastWeekSum.value) return { txt: '暂无数据', cls: 'flat' };
      if (!lastWeekSum.value) return { txt: '本周首次', cls: 'up' };
      const d = Math.round(((weekSum.value - lastWeekSum.value) / lastWeekSum.value) * 100);
      if (d === 0) return { txt: '与上周持平', cls: 'flat' };
      return { txt: (d > 0 ? '↑ ' : '↓ ') + Math.abs(d) + '% 较上周', cls: d > 0 ? 'up' : 'down' };
    });
    const peakMinutes = computed(() => Math.max(0, ...Object.values(userData.value.studyRecords || {})));

    // ---------- 趋势图（SVG 面积图） ----------
    const chartRanges = [
      { key: 'week', label: '周' },
      { key: 'month', label: '月' },
      { key: 'all', label: '全部' },
    ];
    const chartRange = ref('week');
    const chartDays = computed(() => (chartRange.value === 'month' ? 30 : chartRange.value === 'all' ? 90 : 7));
    const chartData = computed(() => {
      const rec = userData.value.studyRecords || {};
      const n = chartDays.value, arr = [];
      for (let i = n - 1; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = getLocalDateKey(d);
        arr.push({
          key, minutes: rec[key] || 0,
          label: chartRange.value === 'week' ? '周' + WEEK_DAYS[d.getDay()] : `${d.getMonth() + 1}/${d.getDate()}`,
        });
      }
      return arr;
    });
    // —— nice 刻度：步长取 1/2/5×10ⁿ，轴顶向上取整，避免 [1,1,0,0] 这类重叠刻度 ——
    function niceTicks(maxV) {
      if (maxV <= 0) return { top: 10, ticks: [0, 5, 10] };
      const raw = maxV / 3;
      const mag = Math.pow(10, Math.floor(Math.log10(raw)));
      const step = (raw / mag <= 1 ? 1 : raw / mag <= 2 ? 2 : 5) * mag;
      const top = Math.ceil(maxV / step) * step;
      const ticks = [];
      for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v * 10) / 10);
      return { top, ticks };
    }
    const yScale = computed(() => niceTicks(Math.max(...chartData.value.map((x) => x.minutes), 0)));
    const yTicks = computed(() => {
      const { top, ticks } = yScale.value;
      return ticks.map((v) => ({
        label: v === 0 ? '0' : fmtCompact(v),
        y: LH - PAD - (v / top) * (LH - PAD * 2),
        topPct: ((LH - PAD - (v / top) * (LH - PAD * 2)) / LH) * 100,
      }));
    });
    const trendEmpty = computed(() => chartData.value.every((x) => !x.minutes));
    const trendPts = computed(() => {
      const arr = chartData.value;
      if (!arr.length) return [];
      const step = (LW - PAD * 2) / Math.max(arr.length - 1, 1);
      const top = yScale.value.top || 10;
      return arr.map((p, i) => ({
        ...p,
        x: PAD + i * step,
        y: LH - PAD - (p.minutes / top) * (LH - PAD * 2),
      }));
    });
    // Catmull-Rom 平滑曲线（转三次贝塞尔），视觉柔和不硬拐
    function smoothPath(pts) {
      if (pts.length < 2) return '';
      let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
        const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
        d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
      }
      return d;
    }
    const trendPath = computed(() => smoothPath(trendPts.value));
    const trendArea = computed(() => {
      const pts = trendPts.value;
      if (!pts.length) return '';
      return trendPath.value + ` L${pts[pts.length - 1].x.toFixed(1)},${LH - PAD} L${pts[0].x.toFixed(1)},${LH - PAD} Z`;
    });
    const xLabels = computed(() => {
      const arr = trendPts.value;
      if (!arr.length) return [];
      // 周视图 7 格全标；月/全部等距取 5 个（含首末），按真实数据点百分比定位
      const n = arr.length;
      const idxs = n <= 7 ? arr.map((_, i) => i)
        : [0, Math.round((n - 1) * 0.25), Math.round((n - 1) / 2), Math.round((n - 1) * 0.75), n - 1];
      return idxs.map((i) => ({ label: arr[i].label, leftPct: (arr[i].x / LW) * 100 }));
    });
    const trendAvg = computed(() => {
      const arr = chartData.value.map((x) => x.minutes);
      return arr.length ? Math.round(arr.reduce((s, v) => s + v, 0) / arr.length) : 0;
    });
    const trendPeak = computed(() => (chartData.value.length ? Math.max(...chartData.value.map((x) => x.minutes)) : 0));
    const avgY = computed(() => LH - PAD - (trendAvg.value / (yScale.value.top || 10)) * (LH - PAD * 2));
    const avgTopPct = computed(() => (avgY.value / LH) * 100);
    // hover：按鼠标 x 找最近数据点
    const hoverIdx = ref(-1);
    function onTrendMove(e) {
      const pts = trendPts.value;
      if (!pts.length) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * LW;
      const step = (LW - PAD * 2) / Math.max(pts.length - 1, 1);
      hoverIdx.value = Math.max(0, Math.min(pts.length - 1, Math.round((x - PAD) / step)));
    }

    // ---------- 章节时长分布（环图） ----------
    const chapterMinutes = computed(() => {
      const map = userData.value.sectionStudyTime || {};
      const agg = new Map();
      for (const s of allSections.value) {
        const m = map[s.id] || 0;
        if (m > 0) agg.set(s.chTitle, (agg.get(s.chTitle) || 0) + m);
      }
      return [...agg.entries()].map(([title, minutes]) => ({ title, minutes })).sort((a, b) => b.minutes - a.minutes);
    });
    const hoverSeg = ref(-1);
    const donutSegs = computed(() => {
      const arr = chapterMinutes.value;
      if (!arr.length) return [];
      const segs = arr.slice(0, 3).map((x) => ({ ...x }));
      const rest = arr.slice(3);
      if (rest.length) segs.push({ title: `其他 ${rest.length} 章`, minutes: rest.reduce((s, x) => s + x.minutes, 0) });
      const total = segs.reduce((s, x) => s + x.minutes, 0) || 1;
      // pct 用最大余数法：保证各段之和恰为 100
      const raw = segs.map((s) => (s.minutes / total) * 100);
      const pcts = raw.map((p) => Math.floor(p));
      let deficit = 100 - pcts.reduce((a, b) => a + b, 0);
      const order = raw.map((p, i) => i).sort((a, b) => (raw[b] - Math.floor(raw[b])) - (raw[a] - Math.floor(raw[a])));
      for (let k = 0; k < deficit; k++) pcts[order[k % order.length]] += 1;
      const C = 2 * Math.PI * 46;
      const GAP = 2.2; // 段间缝隙
      let acc = 0;
      return segs.map((s, i) => {
        const frac = s.minutes / total;
        const len = Math.max(frac * C - GAP, 1.2);
        const seg = { ...s, pct: pcts[i], dash: `${len.toFixed(1)} ${(C - len).toFixed(1)}`, offset: (-acc * C).toFixed(1) };
        acc += frac;
        return seg;
      });
    });
    const donutTotal = computed(() => chapterMinutes.value.reduce((s, x) => s + x.minutes, 0));
    const donutTotalTxt = computed(() => (donutTotal.value >= 60 ? (donutTotal.value / 60).toFixed(1) + 'h' : donutTotal.value + 'm'));

    // ---------- 热力图（近 13 周，周一为行首） ----------
    const heatCells = computed(() => {
      const rec = userData.value.studyRecords || {};
      const today = new Date();
      const dow = (today.getDay() + 6) % 7;
      const thisMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow);
      const cells = [];
      for (let w = HEAT_WEEKS - 1; w >= 0; w--) {
        for (let d = 0; d < 7; d++) {
          const date = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - w * 7 + d);
          const key = getLocalDateKey(date);
          const minutes = rec[key] || 0;
          const level = !minutes ? 0 : minutes <= 20 ? 1 : minutes <= 45 ? 2 : minutes <= 90 ? 3 : 4;
          cells.push({ key, minutes, level, month: date.getMonth() });
        }
      }
      return cells;
    });
    const heatMonths = computed(() => {
      const out = [];
      let prev = -1;
      for (let w = 0; w < HEAT_WEEKS; w++) {
        const c = heatCells.value[w * 7];
        if (c && c.month !== prev) {
          out.push({ col: w + 1, label: (c.month + 1) + '月' });
          prev = c.month;
        }
      }
      return out;
    });

    // ---------- 章节时长排行 ----------
    const chapterRank = computed(() => {
      const map = userData.value.sectionStudyTime || {};
      return chapters.value
        .map((ch) => {
          const minutes = ch.sections.reduce((s, x) => s + (map[x.id] || 0), 0);
          const done = ch.sections.filter((s) => doneSet.value.has(s.id)).length;
          return { id: ch.id, title: ch.title, minutes, done, total: ch.sections.length, pct: ch.sections.length ? Math.round((done / ch.sections.length) * 100) : 0 };
        })
        .filter((x) => x.minutes > 0)
        .sort((a, b) => b.minutes - a.minutes)
        .slice(0, 5);
    });
    const rankMax = computed(() => Math.max(1, ...chapterRank.value.map((x) => x.minutes)));

    // ---------- 笔记 ----------
    const notesList = computed(() => {
      const notes = userData.value.notes || {};
      const rows = Object.keys(notes).map((id) => {
        const n = notes[id];
        // 兼容老格式：早期笔记可能是纯字符串，或 content 为空的残留（切小节时回填触发空保存）。
        // 空 / 纯空白都不算笔记 —— 与小程序 countNotes 同一判据。
        const raw = typeof n === 'string' ? n : ((n && n.content) || '');
        const text = String(raw).trim();
        if (!text) return null;
        const sec = allSections.value.find((s) => s.id === id);
        return {
          sectionId: id,
          chTitle: sec ? sec.chTitle : '—',
          secTitle: sec ? sec.secTitle : id,
          updatedAt: (n && n.updatedAt) || '',
          excerpt: text.replace(/\s+/g, ' ').slice(0, 40),
        };
      }).filter(Boolean);
      return rows.sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
    });

    // ---------- 书签 ----------
    const bookmarkList = computed(() =>
      (Array.isArray(userData.value.bookmarks) ? userData.value.bookmarks : []).filter((b) => b && b.sectionId),
    );
    async function removeBookmark(sectionId) {
      const arr = bookmarkList.value.filter((b) => b.sectionId !== sectionId);
      userData.value.bookmarks = arr;
      // 只提交书签字段：原来是 body: userData.value，把挂载期的旧 badges / wrongbook / tasks
      // 一并写回，会抹掉小程序端的新数据。
      try {
        await http('/api/user-data', { method: 'POST', body: { bookmarks: arr } });
        reportSaveOk('dashboard:bookmarks');
      } catch (e) {
        reportSaveFailed('dashboard:bookmarks', '收藏', () => http('/api/user-data', { method: 'POST', body: { bookmarks: arr } }), e);
      }
    }

    // ---------- 待复习 ----------
    const completedDates = computed(() => userData.value.completedDates || {});
    const reviewList = computed(() => {
      const now = Date.now();
      const rows = [];
      Object.keys(completedDates.value).forEach((id) => {
        const dstr = completedDates.value[id];
        if (!dstr) return;
        const daysDiff = Math.floor((now - new Date(dstr).getTime()) / 86400000);
        if (daysDiff >= REVIEW_INTERVAL) {
          const sec = allSections.value.find((s) => s.id === id);
          if (sec) rows.push({ sectionId: id, chTitle: sec.chTitle, secTitle: sec.secTitle, daysDiff });
        }
      });
      return rows.sort((a, b) => b.daysDiff - a.daysDiff);
    });

    // ---------- 记录表 ----------
    const filteredRows = computed(() => {
      const kw = keyword.value.trim().toLowerCase();
      let r = allSections.value;
      if (kw) r = r.filter((x) => x.chTitle.toLowerCase().includes(kw) || x.secTitle.toLowerCase().includes(kw));
      if (status.value === 'done') r = r.filter((x) => x.done);
      if (status.value === 'todo') r = r.filter((x) => !x.done);
      if (sortKey.value) {
        const k = sortKey.value, dir = sortDir.value === 'asc' ? 1 : -1;
        r = r.slice().sort((a, b) => {
          let av = a[k], bv = b[k];
          if (k === 'studyTime') { av = av || 0; bv = bv || 0; return (av - bv) * dir; }
          if (k === 'date') {
            if (!av) return dir; if (!bv) return -dir;
            return (new Date(av) - new Date(bv)) * dir;
          }
          av = String(av || ''); bv = String(bv || '');
          return av < bv ? -dir : av > bv ? dir : 0;
        });
      }
      return r;
    });
    const totalPages = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / PAGE_SIZE)));
    const safePage = computed(() => Math.min(page.value, totalPages.value));
    const pagedRows = computed(() => {
      const start = (safePage.value - 1) * PAGE_SIZE;
      return filteredRows.value.slice(start, start + PAGE_SIZE);
    });
    const statusFilters = [
      { key: 'all', label: '全部' },
      { key: 'done', label: '已完成' },
      { key: 'todo', label: '未学习' },
    ];

    function goSection(id) {
      if (!id) return;
      // 不能写死 /course：收藏可能是翻译章节的，落到语法模块会查不到那一节，
      // 只能静默打开第一节（看起来像"点了没反应"）。按所属模块选路由。
      router.push(pathForSection(id, chapters.value));
    }
    function formatDate(iso) {
      if (!iso) return '-';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    function timeAgo(iso) {
      if (!iso) return '';
      const diff = Date.now() - new Date(iso).getTime();
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return '刚刚';
      if (mins < 60) return `${mins} 分钟前`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours} 小时前`;
      const days = Math.floor(hours / 24);
      if (days < 30) return `${days} 天前`;
      return new Date(iso).toLocaleDateString('zh-CN');
    }

    async function load() {
      loading.value = true;
      try {
        const [chs, data] = await Promise.all([http('/api/chapters'), http('/api/user-data')]);
        chapters.value = chs.map((c) => ({
          ...c,
          sections: (c.sections || []).map((s) => ({ ...s, secTitle: s.title, sectionId: s.id })),
        }));
        userData.value = data || {};
        // 服务端那份「上次读到哪一节」→ 采纳进 courseResume（「去学习」按钮读它）
        adoptServerResume(userData.value.lastSection);
        updatedAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false });
      } catch (e) {
        console.error('dashboard load failed', e);
      } finally {
        loading.value = false;
      }
    }

    onMounted(async () => {
      if (!siteStore.loaded) await siteStore.loadSiteConfig();
      await load();
    });

    return {
      LW, LH, PAD,
      courseEntry,
      loading, updatedAt, load,
      notesList, reviewList, bookmarkList,
      streak, totalDays, avgDaily,
      weekSum, weekDelta, peakMinutes,
      chartRanges, chartRange, chartDays,
      yTicks, trendPts, trendPath, trendArea, xLabels, trendAvg, trendPeak, avgY, avgTopPct,
      trendEmpty, hoverIdx, onTrendMove,
      donutSegs, donutTotal, donutTotalTxt, hoverSeg,
      HEAT_WEEK_LABELS, heatCells, heatMonths,
      chapterRank, rankMax,
      keyword, status, statusFilters, page, totalPages, pagedRows, filteredRows,
      tableCols, sortIndicator, toggleSort,
      goSection, formatDate, formatStudyTime, fmtCompact, timeAgo, removeBookmark,
    };
  },
};
</script>
