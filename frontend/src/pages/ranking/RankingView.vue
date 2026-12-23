<template>
  <div class="rnk-view">
    <!-- 头部 -->
    <section class="rnk-head">
      <div class="rnk-head-left">
        <div class="rnk-eyebrow"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trophy"/></svg> LEADERBOARD</div>
        <h2 class="rnk-title">全站排行榜</h2>
        <p class="rnk-sub">与其他学习者切磋，坚持学习，稳步向前</p>
      </div>
      <span v-if="updatedAt" class="rnk-updated">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg> 更新于 {{ fmtTime(updatedAt) }}
      </span>
    </section>

    <!-- 工具栏：维度切换 -->
    <div class="rnk-toolbar">
      <nav class="rnk-tabs">
        <button
          v-for="m in METRICS"
          :key="m.key"
          class="rnk-tab"
          :class="{ active: metric === m.key }"
          @click="switchMetric(m.key)"
        >
          <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(m.icon)"/></svg>{{ m.label }}
        </button>
      </nav>
    </div>

    <!-- 前三领奖台 -->
    <section v-if="podium.length" class="rnk-podium">
      <!-- 亚军 左 -->
      <div class="rnk-podium-col rnk-col-2">
        <div class="rnk-podium-user">
          <span class="rnk-podium-avatar silver-av">
            <img :src="podiumOrder[0]?.avatar || defaultAvatar" alt="" />
          </span>
          <span class="rnk-podium-name">{{ podiumOrder[0]?.displayName }}</span>
          <span class="rnk-podium-score silver-score">{{ metricValue(podiumOrder[0]) }}</span>
        </div>
        <div class="rnk-podium-block silver">
          <span class="rnk-podium-place">2</span>
        </div>
      </div>
      <!-- 冠军 中（最高） -->
      <div class="rnk-podium-col rnk-col-1">
        <div class="rnk-podium-user">
          <svg class="ui-svg rnk-podium-crown" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg>
          <span class="rnk-podium-avatar champ">
            <img :src="podiumOrder[1]?.avatar || defaultAvatar" alt="" />
          </span>
          <span class="rnk-podium-name">{{ podiumOrder[1]?.displayName }}</span>
          <span class="rnk-podium-score gold">{{ metricValue(podiumOrder[1]) }}</span>
        </div>
        <div class="rnk-podium-block gold">
          <span class="rnk-podium-place">1</span>
        </div>
      </div>
      <!-- 季军 右 -->
      <div class="rnk-podium-col rnk-col-3">
        <div class="rnk-podium-user">
          <span class="rnk-podium-avatar bronze-av">
            <img :src="podiumOrder[2]?.avatar || defaultAvatar" alt="" />
          </span>
          <span class="rnk-podium-name">{{ podiumOrder[2]?.displayName }}</span>
          <span class="rnk-podium-score bronze-score">{{ metricValue(podiumOrder[2]) }}</span>
        </div>
        <div class="rnk-podium-block bronze">
          <span class="rnk-podium-place">3</span>
        </div>
      </div>
    </section>

    <!-- 排行列表 -->
    <section class="rnk-list-wrap">
      <div class="rnk-list-head">
        <span class="rnk-col rank">名次</span>
        <span class="rnk-col user">学习者</span>
        <span class="rnk-col val">{{ metricLabel }}</span>
        <span class="rnk-col extra">学习数据</span>
      </div>
      <ul v-if="list.length" class="rnk-list">
        <li
          v-for="item in list"
          :key="item.username"
          class="rnk-item"
          :class="{ mine: mine && item.username === mine.username, top: item.rank <= 3 }"
          :id="'rnk-' + item.username"
        >
          <span class="rnk-col rank">
            <b class="rnk-num" :class="'r' + item.rank">{{ item.rank }}</b>
          </span>
          <span class="rnk-col user">
            <TierBadge :level="item.level" :size="48" class="rnk-row-tier" />
            <span class="rnk-avatar-sm">
              <img :src="item.avatar || defaultAvatar" alt="" />
            </span>
            <span class="rnk-uname">
              {{ item.displayName }}
              <em v-if="mine && item.username === mine.username">（我）</em>
            </span>
          </span>
          <span class="rnk-col val"><b>{{ metricValue(item) }}</b></span>
          <span class="rnk-col extra">
            <span class="rnk-extra-chip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg> LV{{ item.level }}</span>
            <span class="rnk-extra-chip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-fire"/></svg> {{ item.streak }}天</span>
            <span class="rnk-extra-chip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock"/></svg> {{ fmtDuration(item.totalStudyTime) }}</span>
            <span class="rnk-extra-chip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book-open"/></svg> {{ item.completedCount }}节</span>
          </span>
        </li>
      </ul>
      <div v-else-if="loading" class="rnk-loading">
        <div class="rnk-spinner"></div>
        <span>正在统计全站数据…</span>
      </div>
      <div v-else class="rnk-empty">
        <div class="rnk-empty-ico"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trophy"/></svg></div>
        <div class="rnk-empty-title">暂无排行数据</div>
        <div class="rnk-empty-desc">还没有学习者上榜，快开始学习拿下第一吧</div>
      </div>
    </section>
  </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import { ref, computed, onMounted } from 'vue';
import http from '@/api/http';
import { useSiteStore } from '@/stores/siteStore';
import { DEFAULT_AVATAR } from '@/stores/userStore';
import TierBadge from '@/hud/TierBadge.vue';
import './ranking.css';

const METRICS = [
  { key: 'exp', label: '经验值', icon: 'star' },
  { key: 'time', label: '学习时长', icon: 'clock' },
  { key: 'streak', label: '连续打卡', icon: 'fire' },
  { key: 'sections', label: '完成小节', icon: 'book-open' },
];

export default {
  name: 'RankingView',
  components: { TierBadge },
  setup() {
    const siteStore = useSiteStore();
    const metric = ref('exp');
    const metricLabel = ref('经验值');
    const list = ref([]);
    const mine = ref(null);
    const updatedAt = ref('');
    const loading = ref(true);

    const podium = computed(() => list.value.slice(0, 3));

    // 领奖台显示顺序（2-1-3）：数组索引 0=亚军 1=冠军 2=季军，模板按列索引取用
    const podiumOrder = computed(() => {
      const places = [2, 1, 3];
      return places
        .map((rank) => {
          const item = podium.value[rank - 1];
          if (!item) return null;
          return { ...item, place: rank };
        })
        .filter(Boolean);
    });

    function metricValue(item) {
      switch (metric.value) {
        case 'time': return fmtDuration(item.totalStudyTime);
        case 'streak': return item.streak + ' 天';
        case 'sections': return item.completedCount + ' 节';
        default: return fmtNumber(item.totalExp) + ' XP';
      }
    }

    function fmtNumber(n) {
      n = Number(n) || 0;
      if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
      if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
      return String(n);
    }

    function fmtDuration(minutes) {
      minutes = Number(minutes) || 0;
      if (minutes <= 0) return '0分钟';
      const h = Math.floor(minutes / 60);
      const m = minutes % 60;
      if (h <= 0) return m + '分钟';
      if (h < 100) return h + '小时' + (m ? m + '分' : '');
      return h + '小时';
    }

    function fmtTime(iso) {
      if (!iso) return '';
      try {
        return new Date(iso).toLocaleString('zh-CN', {
          month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
        });
      } catch (_) { return ''; }
    }

    async function loadRanking() {
      loading.value = true;
      try {
        const data = await http('/api/ranking?metric=' + metric.value + '&limit=100');
        list.value = (data && data.list) || [];
        mine.value = (data && data.mine) || null;
        metricLabel.value = (data && data.metricLabel) || '经验值';
        updatedAt.value = (data && data.updatedAt) || '';
      } catch (e) {
        console.error('ranking load failed', e);
      } finally {
        loading.value = false;
      }
    }

    function switchMetric(key) {
      if (metric.value === key) return;
      metric.value = key;
      loadRanking();
    }

    onMounted(async () => {
      await siteStore.loadSiteConfig();
      await loadRanking();
    });

    return {
      METRICS, metric, metricLabel, list, mine, updatedAt, loading, podium, podiumOrder,
      switchMetric, metricValue, fmtNumber, fmtDuration, fmtTime,
      defaultAvatar: DEFAULT_AVATAR,
    };
  },
};
</script>
