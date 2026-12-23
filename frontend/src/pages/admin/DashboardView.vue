<template>
  <div class="dash">
    <!-- 页头：标题 + 更新时间 -->
    <div class="dash-head">
      <div>
        <span class="eyebrow">Overview</span>
        <h1>数据概览</h1>
      </div>
      <div class="dash-head-right">
        <span v-if="updatedAt" class="dash-updated"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg>更新于 {{ updatedAt }}</span>
        <button class="btn btn-secondary btn-sm" @click="load"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate"/></svg>刷新</button>
      </div>
    </div>

    <!-- 统计卡片 -->
    <div class="stat-grid">
      <div
        v-for="card in statCards" :key="card.label" class="stat-card"
        :class="{ clickable: !!card.click }"
        @click="card.click && card.click()"
      >
        <div class="stat-icon" :style="{ background: card.bg, color: card.color }">
          <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(card.icon)"/></svg>
          <span v-if="card.badge" class="stat-icon-badge">{{ card.badge > 99 ? '99+' : card.badge }}</span>
        </div>
        <div class="stat-info">
          <span class="stat-value">{{ card.value }}</span>
          <span class="stat-label">{{ card.label }}</span>
        </div>
        <div class="stat-foot">
          <span v-if="card.sub" class="stat-sub" :class="card.subType || ''">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(card.subIcon || 'arrow-trend-up')"/></svg>{{ card.sub }}
          </span>
          <span v-else class="stat-foot-spacer"></span>
        </div>
      </div>
    </div>

    <!-- 图表第一排：增长曲线 + 学习趋势 -->
    <div class="chart-row">
      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-area"/></svg>用户增长曲线</div>
          <span class="chart-scope">近 30 天 · 累计与新增</span>
        </div>
        <div class="panel-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <div v-else-if="analytics.growth.length" class="line-chart">
            <div class="growth-wrap">
              <!-- Y 轴刻度（HTML 层，避免 SVG preserveAspectRatio 变形文字） -->
              <div class="growth-y">
                <span v-for="(t, i) in yTicks" :key="i">{{ fmtY(t) }}</span>
              </div>
              <div class="growth-main">
                <svg :viewBox="`0 0 ${lw} ${lh}`" preserveAspectRatio="none" class="line-svg">
                  <defs>
                    <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#2563eb" stop-opacity="0.22" />
                      <stop offset="100%" stop-color="#2563eb" stop-opacity="0.02" />
                    </linearGradient>
                  </defs>
                  <!-- 网格线 -->
                  <g v-for="i in 4" :key="'g' + i">
                    <line :x1="0" :y1="pad + (i - 1) * (lh - pad * 2) / 3" :x2="lw" :y2="pad + (i - 1) * (lh - pad * 2) / 3" class="grid-line" />
                  </g>
                  <!-- 新增用户柱 -->
                  <g v-for="(p, i) in growthPoints" :key="'b' + i">
                    <rect
                      :x="p.x - barW / 2" :y="p.barY" :width="barW" :height="lh - pad - p.barY"
                      class="growth-bar" :class="{ hot: p.newUsers > 0 }"
                    >
                      <title>{{ p.date }} 新增 {{ p.newUsers }} 人</title>
                    </rect>
                  </g>
                  <!-- 累计面积 + 折线 -->
                  <path :d="growthArea" fill="url(#growthFill)" />
                  <path :d="growthPath" class="growth-line" />
                  <g v-for="(p, i) in growthPoints" :key="'d' + i">
                    <circle v-if="i % 5 === 0 || i === growthPoints.length - 1" :cx="p.x" :cy="p.y" r="3.2" class="growth-dot">
                      <title>{{ p.date }} 共 {{ p.total }} 人</title>
                    </circle>
                  </g>
                  <!-- 末点高亮 -->
                  <circle
                    v-if="lastPoint"
                    :cx="lastPoint.x" :cy="lastPoint.y" r="5" class="growth-dot-last"
                  >
                    <title>{{ lastPoint.date }} 共 {{ lastPoint.total }} 人</title>
                  </circle>
                </svg>
                <div class="line-labels">
                  <span>{{ growthPoints[0]?.date?.slice(5) }}</span>
                  <span>{{ growthPoints[Math.floor(growthPoints.length / 2)]?.date?.slice(5) }}</span>
                  <span>{{ growthPoints[growthPoints.length - 1]?.date?.slice(5) }}</span>
                </div>
              </div>
            </div>
            <div class="line-legend">
              <span><i class="lg-line"></i>累计用户 <b>{{ lastPoint?.total ?? '—' }}</b></span>
              <span><i class="lg-bar"></i>每日新增</span>
            </div>
          </div>
          <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-area"/></svg><p>暂无数据</p></div>
        </div>
      </div>

      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-column"/></svg>学习时长趋势</div>
          <div class="panel-tools">
            <button
              v-for="d in [7, 14, 30]" :key="d"
              class="range-btn" :class="{ active: trendDays === d }"
              @click="loadTrends(d)"
            >{{ d }}天</button>
          </div>
        </div>
        <div class="panel-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <div v-else-if="trends.length" class="bar-chart">
            <div class="bar-area">
              <div v-for="(t, i) in trends" :key="i" class="bar-col" :title="`${t.date}：${t.studyTime} 分钟 / ${t.activeUsers} 人活跃`">
                <span class="bar-value">{{ t.studyTime || '' }}</span>
                <div class="bar" :style="{ height: barHeight(t.studyTime), '--avg': avgPct + '%' }"></div>
                <span class="bar-label">{{ t.date.slice(5) }}</span>
              </div>
              <!-- 平均值参考线 -->
              <div v-if="trendAvg" class="bar-avg-line" :style="{ bottom: avgPct + '%' }"></div>
            </div>
            <div class="bar-stats" v-if="trends.length">
              <span>均值 <b>{{ trendAvg }}</b> 分钟/天</span>
              <span>峰值 <b>{{ trendPeak }}</b> 分钟</span>
            </div>
          </div>
          <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-column"/></svg><p>暂无学习记录</p></div>
        </div>
      </div>
    </div>

    <!-- 图表第二排：活跃热力 + 时长分布 -->
    <div class="chart-row chart-row--half">
      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-fire"/></svg>活跃时段热力</div>
          <span class="chart-scope">近 90 天 · 周×时</span>
        </div>
        <div class="panel-body heat-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <template v-else>
            <div v-if="heatCells.length" class="heatmap">
              <div class="heat-corner"></div>
              <div class="heat-hours">
                <span v-for="h in [2, 6, 10, 14, 18, 22]" :key="h">{{ String(h).padStart(2, '0') }}</span>
              </div>
              <div class="heat-days">
                <span v-for="(d, i) in ['一', '二', '三', '四', '五', '六', '日']" :key="i">周{{ d }}</span>
              </div>
              <div class="heat-cells">
                <div
                  v-for="c in heatCells" :key="c.wd + '-' + c.hr"
                  class="heat-cell" :style="heatStyle(c)" :title="`周${['一','二','三','四','五','六','日'][c.wd]} ${String(c.hr).padStart(2, '0')}:00 · ${c.cnt} 次学习`"
                ></div>
              </div>
            </div>
            <div v-else class="empty-state" style="padding: 24px 0"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-fire"/></svg><p>暂无活跃数据</p></div>
            <div v-if="heatCells.length" class="heat-legend">
              <span>少</span>
              <span v-for="i in 5" :key="i" class="heat-sample" :style="heatSampleStyle(i)"></span>
              <span>多</span>
            </div>
          </template>
        </div>
      </div>

      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-pie"/></svg>学习时长分布</div>
        </div>
        <div class="panel-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <template v-else>
            <div v-if="donutSegs.length" class="donut-wrap">
              <svg viewBox="0 0 120 120" class="donut">
                <circle v-for="(seg, i) in donutSegs" :key="i"
                  cx="60" cy="60" r="46"
                  :stroke="seg.color" :stroke-dasharray="seg.dash" :stroke-dashoffset="seg.offset"
                  fill="none" stroke-width="14"
                />
                <text x="60" y="57" text-anchor="middle" class="donut-num">{{ totalUsers }}</text>
                <text x="60" y="72" text-anchor="middle" class="donut-label">位用户</text>
              </svg>
              <div class="donut-legend">
                <div v-for="(b, i) in donutSegs" :key="i" class="dl-item">
                  <span class="dl-dot" :style="{ background: b.color }"></span>
                  <span class="dl-name">{{ b.label }}</span>
                  <span class="dl-val">{{ b.count }} 人</span>
                  <span class="dl-pct">{{ b.pct }}%</span>
                  <div class="dl-bar"><div class="dl-bar-fill" :style="{ width: b.pct + '%', background: b.color }"></div></div>
                </div>
              </div>
            </div>
            <div v-else class="empty-state" style="padding: 24px 0"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-pie"/></svg><p>暂无数据</p></div>
          </template>
        </div>
      </div>
    </div>

    <!-- 第三排：章节排行 + 等级分布 + 最近动态 -->
    <div class="chart-row chart-row--mix">
      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-ranking-star"/></svg>章节学习排行 TOP8</div>
          <span class="chart-scope">按累计时长</span>
        </div>
        <div class="panel-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <div v-else-if="analytics.topChapters.length" class="rank-list">
            <div v-for="(c, i) in analytics.topChapters" :key="i" class="rank-item">
              <span class="rank-no" :class="{ top: i < 3 }">{{ i + 1 }}</span>
              <div class="rank-main">
                <div class="rank-line1">
                  <span class="rank-name" :title="prettyChapter(c.chapter)">{{ prettyChapter(c.chapter) }}</span>
                  <span class="rank-time">{{ c.minutes }} 分钟</span>
                </div>
                <div class="progress"><div class="progress-bar" :style="{ width: (c.minutes / maxChapterMinutes) * 100 + '%' }"></div></div>
                <div class="rank-meta">
                  <span>{{ c.users }} 位学员学过</span>
                  <span class="rank-pct">{{ Math.round((c.minutes / maxChapterMinutes) * 100) }}%</span>
                </div>
              </div>
            </div>
          </div>
          <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-ranking-star"/></svg><p>暂无学习数据</p></div>
        </div>
      </div>

      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg>学员等级分布</div>
          <span class="chart-scope">共 {{ levelTotal }} 人</span>
        </div>
        <div class="panel-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <div v-else-if="analytics.levelDist.length" class="level-chart">
            <div v-for="l in analytics.levelDist" :key="l.level" class="level-row" :title="`Lv.${l.level}：${l.cnt} 人（${levelPct(l.cnt)}%）`">
              <span class="level-tag">Lv.{{ l.level }}</span>
              <div class="level-track"><div class="level-fill" :style="{ width: (l.cnt / maxLevelCount) * 100 + '%' }"></div></div>
              <span class="level-count">{{ l.cnt }}</span>
              <span class="level-pct">{{ levelPct(l.cnt) }}%</span>
            </div>
          </div>
          <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg><p>暂无数据</p></div>
        </div>
      </div>

      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg>最近学习动态</div>
          <span class="chart-scope">最新 {{ records.length }} 条</span>
        </div>
        <div class="panel-body recent-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <ul v-else-if="records.length" class="recent-list">
            <li v-for="(r, i) in records" :key="i" class="recent-item">
              <span class="recent-avatar">{{ (r.displayName || r.username || '?').slice(0, 1) }}</span>
              <div class="recent-main">
                <p class="recent-text">
                  <b>{{ r.displayName || r.username }}</b>
                  <span class="recent-act">学习了</span>
                  <span class="recent-sec">{{ r.section }}</span>
                </p>
                <span class="recent-meta">{{ r.date }} · {{ r.time }} 分钟</span>
              </div>
            </li>
          </ul>
          <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg><p>暂无学习动态</p></div>
        </div>
      </div>
    </div>

    <!-- 学员排行 TOP（数据大屏，切换指标） -->
    <div class="panel chart-panel">
      <div class="panel-header">
        <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trophy"/></svg>学员排行 TOP6</div>
        <div class="panel-tools">
          <button
            v-for="m in rankMetrics" :key="m.key"
            class="range-btn" :class="{ active: rankMetric === m.key }"
            @click="loadRanking(m.key)"
          >{{ m.label }}</button>
        </div>
      </div>
      <div class="panel-body">
        <div v-if="loading" class="chart-skeleton skeleton"></div>
        <template v-else>
          <div v-if="rankList.length" class="rank-board">
            <div class="rank-row rank-head">
              <span class="rank-no">#</span>
              <span class="rank-name">学员</span>
              <span class="rank-val">{{ rankMetricLabel }}</span>
            </div>
            <div v-for="(u, i) in rankList" :key="u.rank" class="rank-row">
              <span class="rank-no" :class="{ top: i < 3 }">{{ u.rank }}</span>
              <div class="rank-name">
                <span class="rank-avatar">{{ (u.displayName || u.username || '?').slice(0, 1) }}</span>
                <span class="rank-name-text" :title="u.username">{{ u.displayName || u.username }}</span>
                <span class="rank-level">Lv.{{ u.level }}</span>
              </div>
              <span class="rank-val" :class="{ top: i < 3 }">{{ rankVal(u) }}</span>
            </div>
          </div>
          <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trophy"/></svg><p>暂无排行数据</p></div>
        </template>
      </div>
    </div>

    <!-- 图表第四排：徽章分布 + 知识掌握度图谱 -->
    <div class="chart-row">
      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-medal"/></svg>徽章发放分布</div>
          <span class="chart-scope">共 {{ badgeTotal }} 枚</span>
        </div>
        <div class="panel-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <div v-else-if="badges.length" class="badge-chart">
            <div v-for="b in badges" :key="b.name" class="badge-row" :title="`${b.name}：${b.count} 人获得（${badgeShare(b.count)}%）`">
              <span class="badge-name" :title="b.name"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-award"/></svg>{{ b.name }}</span>
              <div class="badge-track"><div class="badge-fill" :style="{ width: badgePct(b.count) + '%' }"></div></div>
              <span class="badge-count">{{ b.count }}</span>
              <span class="badge-pct">{{ badgeShare(b.count) }}%</span>
            </div>
          </div>
          <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-medal"/></svg><p>暂无徽章数据</p></div>
        </div>
      </div>

      <div class="panel chart-panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-diagram-project"/></svg>知识掌握度图谱</div>
          <span class="chart-scope">{{ siteStore.siteName }} · 掌握 {{ kMapPct }}%</span>
        </div>
        <div class="panel-body">
          <div v-if="loading" class="chart-skeleton skeleton"></div>
          <template v-else>
            <div v-if="kMap.chapters.length" class="kmap">
              <div class="kmap-summary">
                <span class="ks"><svg class="ui-svg" style="color: var(--green)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-circle"/></svg>已完成 {{ kMap.done }}</span>
                <span class="ks"><svg class="ui-svg" style="color: var(--orange)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-person-walking"/></svg>进行中 {{ kMap.doing }}</span>
                <span class="ks"><svg class="ui-svg" style="color: var(--muted)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle"/></svg>未开始 {{ kMap.todo }}</span>
              </div>
              <div class="kmap-list">
                <div v-for="c in kMap.chapters" :key="c.folder" class="kmap-row" :title="`${c.name}：${c.pct}% 完成度（${c.completedSections}/${c.totalSections} 节）`">
                  <span class="kmap-dot" :style="{ background: kmStatusMeta(c.status).dot }"></span>
                  <span class="kmap-name" :title="c.name">{{ c.name }}</span>
                  <div class="kmap-track"><div class="kmap-fill" :style="{ width: c.pct + '%', background: kmStatusMeta(c.status).dot }"></div></div>
                  <span class="kmap-pct">{{ c.pct }}%</span>
                </div>
              </div>
            </div>
            <div v-else class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-diagram-project"/></svg><p>暂无掌握度数据</p></div>
          </template>
        </div>
      </div>
    </div>

    <!-- 反馈信箱弹窗 -->
    <Teleport to="body">
      <div v-if="fbOpen" class="fb-mask" @click.self="fbOpen = false">
        <div class="fb-modal">
          <div class="fb-head">
            <div class="fb-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-mail"/></svg>反馈信箱<span v-if="fbUnread > 0" class="fb-unread-pill">{{ fbUnread }} 条未读</span></div>
            <div class="fb-head-acts">
              <button v-if="fbUnread > 0" class="btn btn-secondary btn-sm" @click="readAll">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check-double"/></svg>全部已读
              </button>
              <button class="fb-close" @click="fbOpen = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
            </div>
          </div>
          <div class="fb-body">
            <div v-if="fbLoading" class="empty-state"><svg class="ui-svg ui-spin" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg><p>加载中…</p></div>
            <div v-else-if="!feedbacks.length" class="empty-state"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-envelope-open"/></svg><p>还没有收到反馈</p></div>
            <ul v-else class="fb-list">
              <li v-for="f in feedbacks" :key="f.id" class="fb-item" :class="{ unread: !f.is_read }">
                <div class="fb-item-head">
                  <span class="fb-item-user"><span class="fb-item-avatar">{{ (f.username || '?').slice(0, 1).toUpperCase() }}</span>{{ f.username }}</span>
                  <span class="fb-item-cat" :data-cat="f.category">{{ f.category }}</span>
                  <span v-if="!f.is_read" class="fb-item-dot" title="未读"></span>
                  <span class="fb-item-time">{{ fmtFbTime(f.created_at) }}</span>
                </div>
                <p class="fb-item-content">{{ f.content }}</p>
                <div class="fb-item-acts">
                  <button v-if="!f.is_read" class="btn btn-secondary btn-sm" @click="readOne(f)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>标记已读</button>
                  <button class="btn btn-danger btn-sm" @click="removeOne(f)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash-can"/></svg>删除</button>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, watch } from 'vue';
import http from './api.js';
import { useSiteStore } from './stores/site.js';

const loading = ref(true);

// 全局站点上下文（P1）。site 是本视图对当前站点的镜像，由 watch(currentSite) 与全局保持同步。
const siteStore = useSiteStore();
const site = ref(siteStore.currentSite);
const updatedAt = ref('');
const stats = reactive({
  totalUsers: 0, activeUsers: 0, totalStudyTime: 0,
  totalBadges: 0, totalExp: 0, newUsersThisWeek: 0, unreadFeedbacks: 0,
  todayMinutes: 0, onlineUsers: 0,
});
const analytics = reactive({ growth: [], heatmap: [], heatMax: 0, durationBuckets: [], topChapters: [], levelDist: [] });
const trends = ref([]);
const trendDays = ref(14);
const records = ref([]);
const ranking = ref([]);
const rankMetric = ref('time');
const badges = ref([]);
const kMap = reactive({ chapters: [], done: 0, doing: 0, todo: 0, total: 0, pct: 0 });
const rankMetrics = [
  { key: 'time', label: '学习时长' },
  { key: 'exp', label: '经验值' },
  { key: 'streak', label: '连续打卡' },
  { key: 'sections', label: '完成小节' },
];
const rankMetricLabel = computed(() => (rankMetrics.find(m => m.key === rankMetric.value) || {}).label || '');
const rankList = computed(() => ranking.value.slice(0, 6));

function rankVal(u) {
  switch (rankMetric.value) {
    case 'time': { const m = u.totalStudyTime || 0; return m >= 60 ? (m / 60).toFixed(1) + ' 小时' : m + ' 分钟'; }
    case 'exp': return fmtNum(u.totalExp || u.exp || 0) + ' 经验';
    case 'streak': return (u.streak || 0) + ' 天';
    case 'sections': return (u.completedCount || 0) + ' 节';
    default: return '';
  }
}

/* ---------- 统计卡片（统一单位与周环比口径）---------- */
const statCards = computed(() => [
  { label: '注册用户', value: fmtNum(stats.totalUsers), icon: 'users', bg: 'var(--teal-light)', color: 'var(--teal)',
    sub: `本周 +${formatInt(stats.newUsersThisWeek)}`, subType: 'good' },
  { label: '活跃用户', value: fmtNum(stats.activeUsers), icon: 'user-check', bg: 'var(--green-light)', color: 'var(--green)' },
  { label: '累计学习时长', value: fmtHours(stats.totalStudyTime), icon: 'hourglass-half', bg: 'var(--orange-light)', color: 'var(--orange-dark)' },
  { label: '累计经验值', value: fmtNum(stats.totalExp), icon: 'bolt', bg: 'var(--yellow-light)', color: '#8f6420' },
  {
    label: '反馈信箱', value: fmtNum(stats.unreadFeedbacks), icon: 'envelope',
    bg: 'rgba(220, 38, 38, 0.08)', color: '#dc2626',
    sub: stats.unreadFeedbacks > 0 ? `${stats.unreadFeedbacks} 条未读` : '全部已读',
    subType: stats.unreadFeedbacks > 0 ? 'bad' : '', subIcon: 'inbox',
    badge: stats.unreadFeedbacks, click: openFeedbacks,
  },
  { label: '获得徽章', value: fmtNum(stats.totalBadges), icon: 'medal', bg: 'rgba(17,24,39,0.05)', color: '#475569' },
  { label: '今日学习', value: fmtHours(stats.todayMinutes), icon: 'clock', bg: 'var(--orange-light)', color: 'var(--orange-dark)' },
  { label: '当前在线', value: fmtNum(stats.onlineUsers), icon: 'wifi', bg: 'rgba(37,99,235,0.08)', color: '#2563eb' },
]);

function formatInt(n) { return (n ?? 0).toLocaleString('en-US'); }
function fmtNum(n) {
  n = n || 0;
  return n >= 100000000 ? (n / 100000000).toFixed(1) + '亿'
    : n >= 10000 ? (n / 10000).toFixed(1) + 'w'
    : n >= 1000 ? (n / 1000).toFixed(1) + 'k'
    : String(n);
}
function fmtHours(min) {
  min = min || 0;
  return min >= 60 ? (min / 60).toFixed(1) + ' 小时' : min + ' 分钟';
}

/* ---------- 增长曲线（SVG）---------- */
const lw = 640, lh = 200, pad = 26;
const barW = 7;

const growthPoints = computed(() => {
  const g = analytics.growth;
  if (!g.length) return [];
  const maxTotal = Math.max(...g.map(p => p.total), 1);
  const maxNew = Math.max(...g.map(p => p.newUsers), 1);
  const stepX = (lw - pad * 2) / Math.max(g.length - 1, 1);
  return g.map((p, i) => ({
    ...p,
    x: pad + i * stepX,
    y: lh - pad - ((p.total - maxTotal * 0.92) / (maxTotal * 0.08 + 1)) * (lh - pad * 2),
    barY: lh - pad - (p.newUsers / maxNew) * (lh - pad * 2) * 0.55,
  }));
});
const lastPoint = computed(() => growthPoints.value[growthPoints.value.length - 1] || null);

/* Y 轴刻度：4 档，与 SVG 网格线对齐 */
const yTicks = computed(() => {
  const g = analytics.growth;
  if (!g.length) return [];
  const max = Math.max(...g.map(p => p.total), 1);
  return [max, max * 2 / 3, max / 3, 0];
});
function fmtY(n) {
  return n >= 100000000 ? (n / 100000000).toFixed(1) + '亿'
    : n >= 10000 ? (n / 10000).toFixed(1) + 'w'
    : n >= 1000 ? (n / 1000).toFixed(1) + 'k'
    : Math.round(n);
}

const growthPath = computed(() =>
  growthPoints.value.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
);
const growthArea = computed(() => {
  const pts = growthPoints.value;
  if (!pts.length) return '';
  return growthPath.value + ` L${pts[pts.length - 1].x.toFixed(1)},${lh - pad} L${pts[0].x.toFixed(1)},${lh - pad} Z`;
});

/* ---------- 学习趋势柱状图 ---------- */
function barHeight(m) {
  const max = Math.max(...trends.value.map(t => t.studyTime), 1);
  return Math.max((m / max) * 100, m > 0 ? 3 : 0) + '%';
}
const trendAvg = computed(() => {
  const arr = trends.value.map(t => t.studyTime);
  if (!arr.length) return 0;
  return Math.round(arr.reduce((s, v) => s + v, 0) / arr.length);
});
const trendPeak = computed(() => {
  const arr = trends.value.map(t => t.studyTime);
  return arr.length ? Math.max(...arr) : 0;
});
const avgPct = computed(() => {
  const max = Math.max(...trends.value.map(t => t.studyTime), 1);
  return Math.max((trendAvg.value / max) * 100, trendAvg.value > 0 ? 6 : 0);
});

/* ---------- 热力图 ---------- */
const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const heatCells = computed(() => {
  return analytics.heatmap.map(c => ({ ...c, wd: (c.wd + 6) % 7 }));
});
function heatColor(cnt) {
  if (!cnt) return 'background:var(--line-soft)';
  const ratio = Math.min(cnt / (analytics.heatMax || 1), 1);
  const alpha = 0.14 + ratio * 0.86;
  return `background:rgba(37,99,235,${alpha.toFixed(2)})`;
}
function heatStyle(c) { return heatColor(c.cnt); }
function heatSampleStyle(i) { return heatColor(Math.round((analytics.heatMax || 1) * i / 5)); }

/* ---------- 时长分布环图 ---------- */
const DONUT_COLORS = ['#2563eb', '#3b82f6', '#b4812a', '#10b981', '#dc2626'];
const totalUsers = computed(() => analytics.durationBuckets.reduce((s, b) => s + b.count, 0));
const donutSegs = computed(() => {
  const total = totalUsers.value || 1;
  const C = 2 * Math.PI * 46;
  let acc = 0;
  return analytics.durationBuckets.map((b, i) => {
    const frac = b.count / total;
    const seg = {
      ...b,
      color: DONUT_COLORS[i % DONUT_COLORS.length],
      pct: Math.round(frac * 100),
      dash: `${(frac * C).toFixed(1)} ${(C - frac * C).toFixed(1)}`,
      offset: (-acc * C).toFixed(1),
    };
    acc += frac;
    return seg;
  });
});

/* ---------- 章节排行 / 等级分布 ---------- */
function prettyChapter(name) {
  return String(name).replace(/^\d+[_-]*/, '').replace(/[_-]/g, ' ') || '未分类';
}
const maxChapterMinutes = computed(() => Math.max(...analytics.topChapters.map(c => c.minutes), 1));
const maxLevelCount = computed(() => Math.max(...analytics.levelDist.map(l => l.cnt), 1));
const levelTotal = computed(() => analytics.levelDist.reduce((s, l) => s + l.cnt, 0));
function levelPct(cnt) {
  if (!levelTotal.value) return 0;
  return Math.round((cnt / levelTotal.value) * 100);
}

/* ---------- 徽章分布 ---------- */
const badgeMax = computed(() => Math.max(...badges.value.map(b => b.count), 1));
const badgeTotal = computed(() => badges.value.reduce((s, b) => s + b.count, 0));
function badgePct(cnt) { return Math.round((cnt / badgeMax.value) * 100); }
function badgeShare(cnt) { return badgeTotal.value ? Math.round((cnt / badgeTotal.value) * 100) : 0; }

/* ---------- 知识掌握度图谱 ---------- */
const kMapPct = computed(() => Math.round(kMap.pct || 0));
const kmScale = computed(() => Math.max(...kMap.chapters.map(c => c.totalSections || 1), 1));
function kmStatusMeta(status) {
  if (status === 'done') return { label: '已完成', cls: 'done', dot: 'var(--green)' };
  if (status === 'doing') return { label: '进行中', cls: 'doing', dot: 'var(--orange)' };
  return { label: '未开始', cls: 'todo', dot: 'var(--muted)' };
}

/* ---------- 反馈信箱 ---------- */
const fbOpen = ref(false);
const fbLoading = ref(false);
const feedbacks = ref([]);
const fbUnread = computed(() => feedbacks.value.filter((f) => !f.is_read).length);

function fmtFbTime(t) {
  if (!t) return '';
  const d = new Date(String(t).replace(' ', 'T'));
  if (isNaN(d)) return String(t).slice(0, 16);
  const now = Date.now();
  const diff = now - d.getTime();
  if (diff < 60_000) return '刚刚';
  if (diff < 3600_000) return Math.floor(diff / 60_000) + ' 分钟前';
  if (diff < 86400_000) return Math.floor(diff / 3600_000) + ' 小时前';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

async function openFeedbacks() {
  fbOpen.value = true;
  fbLoading.value = true;
  try {
    const r = await http('/api/admin/system/feedbacks');
    feedbacks.value = r.feedbacks || [];
    stats.unreadFeedbacks = r.unread || 0;
  } catch (_) {}
  fbLoading.value = false;
}

async function readOne(f) {
  try {
    await http(`/api/admin/system/feedbacks/${f.id}/read`, { method: 'POST' });
    f.is_read = 1;
    stats.unreadFeedbacks = Math.max(0, stats.unreadFeedbacks - 1);
  } catch (_) {}
}

async function readAll() {
  try {
    await http('/api/admin/system/feedbacks/read-all', { method: 'POST' });
    feedbacks.value.forEach((f) => { f.is_read = 1; });
    stats.unreadFeedbacks = 0;
  } catch (_) {}
}

async function removeOne(f) {
  if (!window.confirm(`删除来自 ${f.username} 的这条反馈？`)) return;
  try {
    await http(`/api/admin/system/feedbacks/${f.id}`, { method: 'DELETE' });
    feedbacks.value = feedbacks.value.filter((x) => x.id !== f.id);
    if (!f.is_read) stats.unreadFeedbacks = Math.max(0, stats.unreadFeedbacks - 1);
  } catch (_) {}
}

/* ---------- 加载 ---------- */
async function load() {
  loading.value = true;
  try {
    const [s, a, t, r, rk, bd, km] = await Promise.all([
      http('/api/admin/system/stats'),
      http(`/api/admin/system/stats/analytics?site=${site.value}`),
      http(`/api/admin/system/stats/trends?days=${trendDays.value}`),
      http('/api/admin/system/recent-records'),
      http(`/api/admin/system/ranking?metric=${rankMetric.value}&limit=6`),
      http('/api/admin/system/stats/badges'),
      http(`/api/admin/system/stats/knowledge-map?site=${site.value}`),
    ]);
    Object.assign(stats, s.stats);
    Object.assign(analytics, a.analytics);
    trends.value = t.trends || [];
    records.value = r.records || [];
    ranking.value = rk.ranking || [];
    badges.value = bd.badges || [];
    // 先清空再合并：接口未返回章节时不残留上一次站点的掌握度统计
    Object.assign(kMap, { chapters: [], done: 0, doing: 0, todo: 0, total: 0, pct: 0 }, km || {});
    updatedAt.value = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  } catch (e) { /* 由 api.js 统一处理 401 */ }
  loading.value = false;
}

// 全局站点切换联动：顶栏切换 / 其它入口修改 currentSite 时本视图跟随并重载
watch(() => siteStore.currentSite, (k) => {
  if (k === site.value) return;
  site.value = k;
  load();
});

async function loadRanking(metric) {
  rankMetric.value = metric;
  try {
    const rk = await http(`/api/admin/system/ranking?metric=${metric}&limit=6`);
    ranking.value = rk.ranking || [];
  } catch (e) { /* ignore */ }
}

async function loadTrends(days) {
  trendDays.value = days;
  try {
    const t = await http(`/api/admin/system/stats/trends?days=${days}`);
    trends.value = t.trends || [];
  } catch (e) { /* ignore */ }
}

load();
defineExpose({ load });
</script>

<style scoped>
.dash { display: flex; flex-direction: column; gap: 18px; }

/* ---- 页头 ---- */
.dash-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.dash-head h1 { font-size: 22px; font-weight: 800; letter-spacing: -0.01em; }
.dash-head .eyebrow {
  display: inline-flex; align-items: center; gap: 8px;
  color: var(--teal); font-size: 10px; font-weight: 800;
  text-transform: uppercase; letter-spacing: 0.18em; margin-bottom: 6px;
}
.dash-head .eyebrow::before { content: ''; width: 18px; height: 2px; background: var(--teal); }
.dash-head-right { display: flex; align-items: center; gap: 12px; }
.dash-updated { font-size: 12px; color: var(--muted); display: inline-flex; align-items: center; gap: 6px; }.dash-updated .ui-svg { color: var(--teal); }

/* ---- 统计卡片 ---- */
.stat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.stat-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px 16px 14px;
  background: var(--card);
  border: 1px solid var(--line-soft);
  border-radius: var(--radius);
  box-shadow: var(--shadow-card);
  transition: transform 180ms, box-shadow 180ms;
}
.stat-card:hover { transform: translateY(-2px); box-shadow: 0 8px 22px rgba(17, 24, 39, 0.08); }
.stat-icon {
  width: 40px; height: 40px; border-radius: 10px;
  display: grid; place-items: center; font-size: 16px; flex-shrink: 0;
}
.stat-info { display: flex; flex-direction: column; min-width: 0; }
.stat-value { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.1; }
.stat-label { font-size: 12px; color: var(--muted); margin-top: 3px; }
.stat-foot { position: absolute; top: 10px; right: 12px; }
.stat-sub {
  display: inline-flex; align-items: center; gap: 4px;
  font-size: 10.5px; font-weight: 700;
  color: #047857; background: var(--green-light);
  padding: 2px 7px; border-radius: 99px;
}.stat-sub .ui-svg { font-size: 9px; }
.stat-sub.bad { color: #b91c1c; background: rgba(220, 38, 38, 0.09); }

/* 可点击的统计卡片（反馈信箱） */
.stat-card.clickable { cursor: pointer; transition: transform .15s, box-shadow .15s; }
.stat-card.clickable:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(17, 24, 39, 0.12); }
.stat-icon { position: relative; }
.stat-icon-badge {
  position: absolute; top: -5px; right: -7px;
  min-width: 17px; height: 17px; padding: 0 4px;
  border-radius: 99px; background: #dc2626; color: #fff;
  font-size: 10px; font-weight: 800; line-height: 17px; text-align: center;
  box-shadow: 0 0 0 2px var(--surface, #fff);
}
.stat-sub.good { color: #047857; background: var(--green-light); }
.stat-foot-spacer { display: inline-block; }

/* ---- 图表行 ---- */
.chart-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.chart-row--half { grid-template-columns: 3fr 2fr; }
.chart-row--mix { grid-template-columns: 4fr 3fr 4fr; }
.chart-panel { display: flex; flex-direction: column; }
.chart-scope { font-size: 11px; color: var(--muted); background: var(--bg); border: 1px solid var(--line-soft); padding: 3px 9px; border-radius: 99px; }

.range-btn { padding: 4px 10px; border-radius: 7px; font-size: 11.5px; font-weight: 700; color: var(--muted); background: var(--bg); transition: all 140ms; }
.range-btn:hover { color: var(--teal); }
.range-btn.active { background: var(--teal); color: #fff; }

.chart-skeleton { height: 200px; }

/* ---- 增长曲线（带 Y 轴刻度）---- */
.line-chart { display: flex; flex-direction: column; gap: 8px; }
.growth-wrap { display: grid; grid-template-columns: 34px 1fr; gap: 8px; }
.growth-y {
  display: flex; flex-direction: column; justify-content: space-between;
  font-size: 10px; color: var(--muted); text-align: right; align-self: stretch;
  padding-top: 0; padding-bottom: 18px;
}
.growth-main { min-width: 0; }
.line-svg { width: 100%; height: 200px; display: block; }
.grid-line { stroke: var(--line-soft); stroke-width: 1; }
.growth-line { fill: none; stroke: var(--teal); stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; }
.growth-dot { fill: #fff; stroke: var(--teal); stroke-width: 2; }
.growth-dot-last { fill: var(--teal); stroke: #fff; stroke-width: 2; }
.growth-bar { fill: rgba(148, 163, 184, 0.4); }
.growth-bar.hot { fill: rgba(37, 99, 235, 0.45); }
.line-labels { display: flex; justify-content: space-between; font-size: 10.5px; color: var(--muted); padding: 0 2px; margin-top: 6px; }
.line-legend { display: flex; gap: 18px; font-size: 11px; color: var(--muted); }
.line-legend span { display: inline-flex; align-items: center; gap: 6px; }
.line-legend b { color: var(--ink); font-weight: 700; }
.lg-line { width: 16px; height: 2.5px; border-radius: 2px; background: var(--teal); display: inline-block; }
.lg-bar { width: 9px; height: 9px; border-radius: 2px; background: rgba(37, 99, 235, 0.45); display: inline-block; }

/* ---- 趋势柱状图（网格 + 平均线）---- */
.bar-chart { overflow-x: auto; }
.bar-area {
  position: relative;
  display: flex;
  align-items: flex-end;
  gap: 6px;
  height: 210px;
  min-width: 100%;
  padding-top: 8px;
  background-image:
    repeating-linear-gradient(to top, var(--line-soft) 0 1px, transparent 1px 25%);
}
.bar-col { flex: 1; min-width: 22px; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 4px; }
.bar { width: 100%; max-width: 26px; border-radius: 5px 5px 2px 2px; background: var(--teal); transition: height 400ms ease; min-height: 0; }
.bar-col:hover .bar { background: var(--orange); }
.bar-avg-line {
  position: absolute;
  left: 0; right: 0;
  border-top: 1.5px dashed var(--orange);
  opacity: .7;
  pointer-events: none;
}
.bar-value { font-size: 9.5px; color: var(--muted); font-weight: 700; min-height: 12px; }
.bar-label { font-size: 9.5px; color: var(--muted); white-space: nowrap; }
.bar-stats { display: flex; gap: 16px; padding-top: 8px; font-size: 11px; color: var(--muted); justify-content: flex-end; }
.bar-stats b { color: var(--teal); font-weight: 700; }

/* ---- 热力图 ---- */
.heat-body { display: flex; flex-direction: column; gap: 12px; }
.heatmap { display: grid; grid-template-columns: auto auto 1fr; grid-template-rows: auto 1fr; gap: 6px 8px; font-size: 10px; color: var(--muted); }
.heat-hours { grid-column: 3; display: flex; justify-content: space-between; }
.heat-days { grid-row: 2; grid-column: 1; display: grid; grid-template-rows: repeat(7, 1fr); align-items: center; white-space: nowrap; }
.heat-cells { grid-row: 2; grid-column: 3; display: grid; grid-template-columns: repeat(24, 1fr); grid-template-rows: repeat(7, 1fr); gap: 3px; }
.heat-cell { border-radius: 3px; min-height: 15px; transition: transform 120ms; }
.heat-cell:hover { transform: scale(1.35); outline: 1.5px solid var(--teal); }
.heat-legend { display: flex; align-items: center; gap: 5px; font-size: 10.5px; color: var(--muted); justify-content: flex-end; }
.heat-sample { width: 12px; height: 12px; border-radius: 3px; display: inline-block; }

/* ---- 环图 ---- */
.donut-wrap { display: flex; gap: 22px; padding: 6px 2px; }
.donut { width: 148px; height: 148px; flex-shrink: 0; transform: rotate(-90deg); }
.donut circle { transition: stroke-dasharray 500ms ease; }
.donut-num { font-size: 22px; font-weight: 800; fill: var(--ink); transform: rotate(90deg); transform-origin: 60px 60px; }
.donut-label { font-size: 8.5px; fill: var(--muted); transform: rotate(90deg); transform-origin: 60px 60px; }
.donut-legend { flex: 1; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dl-item { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; font-size: 12px; }
.dl-dot { width: 9px; height: 9px; border-radius: 3px; flex-shrink: 0; }
.dl-name { color: var(--ink); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.dl-val { margin-left: auto; color: var(--muted); white-space: nowrap; }
.dl-pct { font-weight: 800; color: var(--teal); width: 34px; text-align: right; flex-shrink: 0; }
.dl-bar { width: 100%; height: 4px; border-radius: 99px; background: var(--line-soft); overflow: hidden; margin-bottom: 2px; }
.dl-bar-fill { height: 100%; border-radius: 99px; transition: width 500ms ease; }

/* ---- 章节排行 ---- */
.rank-list { display: flex; flex-direction: column; gap: 13px; }
.rank-item { display: flex; gap: 12px; align-items: flex-start; }
.rank-no { width: 22px; height: 22px; border-radius: 7px; display: grid; place-items: center; font-size: 11.5px; font-weight: 800; background: var(--bg); color: var(--muted); flex-shrink: 0; margin-top: 1px; }
.rank-no.top { background: var(--teal-light); color: var(--teal-dark); }
.rank-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.rank-line1 { display: flex; justify-content: space-between; gap: 10px; }
.rank-name { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rank-time { font-size: 12px; color: var(--teal); font-weight: 700; flex-shrink: 0; }
.rank-meta { display: flex; align-items: center; justify-content: space-between; font-size: 10.5px; color: var(--muted); }
.rank-pct { font-weight: 800; color: var(--orange-dark); }

/* ---- 等级分布 ---- */
.level-chart { display: flex; flex-direction: column; gap: 11px; }
.level-row { display: flex; align-items: center; gap: 10px; }
.level-tag { width: 40px; font-size: 11px; font-weight: 800; color: var(--teal-dark); background: var(--teal-light); border-radius: 6px; padding: 3px 0; text-align: center; flex-shrink: 0; }
.level-track { flex: 1; height: 14px; background: var(--line-soft); border-radius: 99px; overflow: hidden; }
.level-fill { height: 100%; border-radius: 99px; background: var(--teal); transition: width 500ms ease; }
.level-count { width: 30px; text-align: right; font-size: 12px; font-weight: 700; }
.level-pct { width: 38px; text-align: right; font-size: 11px; font-weight: 700; color: var(--muted); }

/* ---- 最近动态 ---- */
.recent-body { max-height: 360px; overflow-y: auto; }
.recent-list { list-style: none; display: flex; flex-direction: column; }
.recent-item { display: flex; gap: 11px; padding: 10px 2px; border-bottom: 1px solid var(--line-soft); }
.recent-item:last-child { border-bottom: none; }
.recent-avatar { width: 32px; height: 32px; border-radius: 8px; display: grid; place-items: center; font-size: 13px; font-weight: 800; color: var(--teal-dark); background: var(--teal-light); flex-shrink: 0; }
.recent-main { flex: 1; min-width: 0; }
.recent-text { font-size: 12.5px; margin: 0 0 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.recent-text b { font-weight: 700; }
.recent-act { color: var(--muted); margin: 0 2px; }
.recent-sec { color: var(--teal); font-weight: 600; }
.recent-meta { font-size: 10.5px; color: var(--muted); }

/* ---- 学员排行 ---- */
.rank-board { display: flex; flex-direction: column; gap: 6px; }
.rank-row {
  display: grid; grid-template-columns: 30px 1fr auto;
  align-items: center; gap: 12px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--bg);
  border: 1px solid var(--line-soft);
  transition: background 140ms, transform 140ms;
}
.rank-row:hover { background: var(--teal-light); transform: translateX(2px); }
.rank-row.rank-head { background: transparent; border: none; padding: 2px 10px 4px; }
.rank-head .rank-no, .rank-head .rank-name, .rank-head .rank-val {
  font-size: 10.5px; color: var(--muted); font-weight: 700; text-transform: uppercase;
}
.rank-row .rank-name { display: flex; align-items: center; gap: 10px; min-width: 0; }
.rank-name .rank-avatar {
  width: 30px; height: 30px; border-radius: 8px; flex-shrink: 0;
  display: grid; place-items: center; font-size: 13px; font-weight: 800;
  color: var(--teal-dark); background: var(--teal-light);
}
.rank-name-text { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rank-level { font-size: 10px; font-weight: 700; color: var(--muted); background: var(--line-soft); border-radius: 99px; padding: 1px 7px; }
.rank-val { font-size: 13px; font-weight: 800; color: var(--teal); white-space: nowrap; }
.rank-val.top { color: var(--orange-dark); }
.rank-row .rank-no.top { background: var(--gold, #f59e0b); color: #fff; }

/* ---- 徽章分布 ---- */
.badge-chart { display: flex; flex-direction: column; gap: 10px; }
.badge-row { display: flex; align-items: center; gap: 10px; }
.badge-name {
  width: 108px; flex-shrink: 0;
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; font-weight: 700; color: var(--ink);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}.badge-name .ui-svg { color: #f59e0b; }
.badge-track { flex: 1; height: 12px; background: var(--line-soft); border-radius: 99px; overflow: hidden; }
.badge-fill {
  height: 100%; border-radius: 99px;
  background: linear-gradient(90deg, #fbbf24, #f59e0b);
  transition: width 500ms ease;
}
.badge-count { width: 28px; text-align: right; font-size: 12px; font-weight: 700; }
.badge-pct { width: 36px; text-align: right; font-size: 11px; font-weight: 700; color: var(--muted); }

/* ---- 知识掌握度图谱 ---- */
.kmap { display: flex; flex-direction: column; gap: 12px; }
.kmap-summary { display: flex; gap: 16px; font-size: 11.5px; color: var(--muted); }
.kmap-summary .ks { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; }
.kmap-list { display: flex; flex-direction: column; gap: 7px; max-height: 260px; overflow-y: auto; }
.kmap-row { display: flex; align-items: center; gap: 9px; }
.kmap-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.kmap-name {
  width: 96px; flex-shrink: 0; font-size: 11.5px; font-weight: 700;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.kmap-track { flex: 1; height: 10px; background: var(--line-soft); border-radius: 99px; overflow: hidden; }
.kmap-fill { height: 100%; border-radius: 99px; transition: width 500ms ease; }
.kmap-pct { width: 34px; text-align: right; font-size: 11px; font-weight: 800; color: var(--teal); }

/* ---- 反馈信箱弹窗 ---- */
.fb-mask {
  position: fixed; inset: 0; z-index: 2000;
  display: flex; align-items: center; justify-content: center;
  background: rgba(15, 17, 21, 0.45); padding: 24px;
}
.fb-modal {
  width: 100%; max-width: 560px; max-height: min(80vh, 640px);
  display: flex; flex-direction: column;
  background: var(--surface, #fff); border-radius: 16px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.22);
}
.fb-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 16px 20px; border-bottom: 1px solid var(--border);
}
.fb-title {
  display: inline-flex; align-items: center; gap: 9px;
  font-size: 15px; font-weight: 800;
}.fb-title .ui-svg { color: #dc2626; }
.fb-unread-pill {
  padding: 2px 9px; border-radius: 99px; font-size: 11px; font-weight: 700;
  background: rgba(220, 38, 38, 0.1); color: #dc2626;
}
.fb-head-acts { display: flex; align-items: center; gap: 10px; }
.fb-close {
  width: 30px; height: 30px; border: none; border-radius: 8px;
  background: transparent; color: var(--muted); cursor: pointer; font-size: 15px;
}
.fb-close:hover { background: var(--hover-bg, #f2f4f7); color: var(--text); }
.fb-body { overflow-y: auto; padding: 16px 20px; }
.fb-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.fb-item {
  border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px;
  background: var(--surface);
}
.fb-item.unread { border-color: rgba(220, 38, 38, 0.35); background: rgba(220, 38, 38, 0.025); }
.fb-item-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fb-item-user {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12.5px; font-weight: 700;
}
.fb-item-avatar {
  width: 20px; height: 20px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--teal-light, #e0f2f1); color: var(--teal, #0f766e);
  font-size: 10px; font-weight: 800;
}
.fb-item-cat {
  font-size: 10.5px; font-weight: 700; padding: 1px 8px; border-radius: 99px;
  background: #eff6ff; color: #2563eb;
}
.fb-item-cat[data-cat='问题反馈'] { background: #fef2f2; color: #dc2626; }
.fb-item-cat[data-cat='内容纠错'] { background: #fffbeb; color: #d97706; }
.fb-item-cat[data-cat='其他'] { background: #f3f4f6; color: #6b7280; }
.fb-item-dot { width: 7px; height: 7px; border-radius: 50%; background: #dc2626; }
.fb-item-time { margin-left: auto; font-size: 11px; color: var(--muted); }
.fb-item-content {
  margin: 8px 0 10px; font-size: 13px; line-height: 1.65;
  white-space: pre-wrap; word-break: break-word;
}
.fb-item-acts { display: flex; gap: 8px; }

/* ---- 响应式 ---- */
@media (max-width: 1200px) {
  .stat-grid { grid-template-columns: repeat(3, 1fr); }
  .chart-row--mix { grid-template-columns: 1fr 1fr; }
  .chart-row--mix .chart-panel:last-child { grid-column: 1 / -1; }
}
@media (max-width: 768px) {
  .stat-grid { grid-template-columns: 1fr 1fr; }
  .chart-row, .chart-row--half, .chart-row--mix { grid-template-columns: 1fr; }
  .donut-wrap { flex-direction: column; }
}
</style>