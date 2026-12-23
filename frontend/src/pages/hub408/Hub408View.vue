<template>
  <div class="h408">
    <header class="h-head">
      <div>
        <h1 class="h-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-table-list"/></svg> 408 总目录</h1>
        <p class="h-sub">
          {{ COLUMNS.length }} 个专栏 · {{ total }} 讲 · 按标题 / 描述 / 标签搜（支持拼音首字母）
        </p>
      </div>
      <div class="h-stat"><b>{{ total }}</b><span>讲</span><b>{{ COLUMNS.length }}</b><span>专栏</span></div>
    </header>

    <!-- 吸顶工具条 -->
    <div class="h-bar">
      <div class="h-search">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
        <input
          v-model="q"
          type="search"
          placeholder="搜知识点：补码 / 进程 / ARP / jc"
        />
        <button v-if="q" class="h-clear" type="button" aria-label="清空" @click="q = ''">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
        </button>
        <span v-if="q.trim()" class="h-hit">{{ hitCount }} 条命中</span>
      </div>
      <div class="h-tabs">
        <button type="button" class="h-tab" :class="{ on: col === 'all' }" @click="col = 'all'">
          全部<em>{{ total }}</em>
        </button>
        <button
          v-for="c in COLUMNS"
          :key="c.key"
          type="button"
          class="h-tab"
          :class="{ on: col === c.key }"
          :title="c.name"
          @click="col = c.key"
        >
          {{ c.name }}<em>{{ c.lectures.length }}</em>
        </button>
      </div>
    </div>

    <!-- 继续上次：本地记的，换设备不影响正确性（记不到就不显示） -->
    <div v-if="last && !q.trim()" class="h-resume">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-clock-rotate-left"/></svg>
      上次读到：<a :href="last.href">{{ last.title }}</a>
      <span class="h-when">{{ last.when }}</span>
    </div>

    <!-- 搜索命中：拍平展示 -->
    <div v-if="q.trim()" class="h-hits">
      <div v-if="!hitCount" class="h-empty">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-face-frown"/></svg>
        没找到「{{ q }}」。试试更短的词，或点上面的专栏逐个翻。
      </div>
      <a v-for="l in hits" :key="l.colKey + l.file" class="h-hit-row" :href="l.href" @click="remember(l)">
        <span class="h-hit-col">{{ l.colName }}</span>
        <b>{{ l.title }}</b>
        <span class="h-hit-desc">{{ l.desc }}</span>
      </a>
    </div>

    <!-- 正常：按专栏分组 -->
    <template v-else>
      <section v-for="c in shownColumns" :key="c.key" class="h-sec">
        <div class="h-sec-h">
          <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(c.icon)"/></svg>
          <h2>{{ c.name }}</h2>
          <span class="h-sec-c">{{ c.lectures.length }} 讲</span>
          <a class="h-sec-a" :href="c.route">专栏页 <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg></a>
        </div>
        <p class="h-sec-d">{{ c.intro }}</p>

        <div class="h-grid">
          <a
            v-for="l in c.lectures"
            :key="l.file"
            class="h-card"
            :href="hrefOf(c, l)"
            @click="remember({ ...l, colName: c.name, href: hrefOf(c, l) })"
          >
            <div class="h-card-top">
              <span class="h-no">第 {{ l.no }} 讲</span>
              <span class="h-min">{{ l.min }} 分钟</span>
            </div>
            <div class="h-card-t">{{ l.title }}</div>
            <div class="h-card-d">{{ l.desc }}</div>
            <div class="h-card-tags">
              <span v-for="t in l.tags.slice(0, 3)" :key="t">{{ t }}</span>
            </div>
          </a>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { computed, onMounted, ref } from 'vue';
import { COLUMNS, allLectures, hrefOf } from '@/data/catalog408';

const LS_KEY = 'cstudy:408:last';

const q = ref('');
const col = ref('all');
const last = ref(null);

const total = computed(() => COLUMNS.reduce((a, c) => a + c.lectures.length, 0));

const shownColumns = computed(() =>
  col.value === 'all' ? COLUMNS : COLUMNS.filter((c) => c.key === col.value)
);

/** 搜索：标题 / 描述 / 标签（标签里带拼音首字母，所以 jc 能搜到「进程」） */
const hits = computed(() => {
  const key = q.value.trim().toLowerCase();
  if (!key) return [];
  return allLectures().filter((l) => {
    const hay = [l.title, l.desc, ...(l.tags || [])].join(' ').toLowerCase();
    return hay.includes(key);
  });
});
const hitCount = computed(() => hits.value.length);

function remember(l) {
  try {
    const when = new Date().toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
    localStorage.setItem(LS_KEY, JSON.stringify({ href: l.href, title: l.title, when }));
  } catch (e) {
    /* 隐私模式写不了就算了，不影响跳转 */
  }
}

onMounted(() => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && o.href) last.value = o;
    }
  } catch (e) {
    /* 脏数据忽略 */
  }
});
</script>

<style scoped>
.h408 {
  max-width: 980px;
  margin: 0 auto;
  padding: 6px 0 60px;
}
.h-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.h-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--text, #1f2329);
  display: flex;
  align-items: center;
  gap: 10px;
}.h-title .ui-svg { color: var(--accent, #4338ca); }
.h-sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--text-secondary, #667085);
  line-height: 1.7;
}
.h-stat {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font-size: 12px;
  color: var(--text-secondary, #667085);
  padding: 7px 13px;
  background: var(--bg-secondary, #fff);
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 11px;
}
.h-stat b {
  font-size: 16px;
  font-weight: 800;
  color: var(--accent, #4338ca);
  font-variant-numeric: tabular-nums;
}
.h-stat b + span { margin-right: 6px; }

/* 吸顶工具条：与 /kb 同一套（不透明底 + 上移一个 shell 内边距） */
.h-bar {
  position: sticky;
  top: calc(-1 * var(--shell-pad, 20px));
  z-index: 20;
  padding: 9px 12px 8px;
  margin-bottom: 16px;
  background: var(--bg-secondary, #fff);
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 13px;
  box-shadow: 0 2px 10px rgba(16, 24, 40, 0.04);
}
.h-search { display: flex; align-items: center; gap: 10px; }.h-search > .ui-svg { color: var(--text-secondary, #98a2b3); font-size: 13px; }
.h-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--text, #1f2329);
  font-size: 13.5px;
  font-family: inherit;
}
.h-clear {
  border: 0;
  background: transparent;
  color: var(--text-secondary, #98a2b3);
  cursor: pointer;
  padding: 2px 4px;
}
.h-clear:hover { color: var(--accent, #4338ca); }
.h-hit { font-size: 11.5px; color: var(--text-secondary, #667085); white-space: nowrap; }

.h-tabs {
  display: flex;
  gap: 6px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #f2f4fa;
  overflow-x: auto;
  /* 窄屏胶囊横滚时，右边留白避免最后一枚贴边被切 */
  padding-right: 14px;
  scrollbar-width: none;
}
.h-tabs::-webkit-scrollbar { display: none; }
.h-tab {
  flex: 1 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 5px 11px;
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 999px;
  background: var(--bg-secondary, #fff);
  color: #5b6478;
  font-size: 12.5px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.h-tab em { font-style: normal; font-size: 10.5px; color: #b3b9c4; }
.h-tab:hover { border-color: color-mix(in srgb, var(--accent, #4338ca) 40%, #e6e8ec); color: var(--accent, #4338ca); }
.h-tab.on {
  background: var(--accent, #4338ca);
  border-color: var(--accent, #4338ca);
  color: #fff;
  font-weight: 700;
}
.h-tab.on em { color: rgba(255, 255, 255, 0.82); }

/* 继续上次 */
.h-resume {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  padding: 9px 13px;
  border-radius: 11px;
  background: color-mix(in srgb, var(--accent, #4338ca) 8%, transparent);
  font-size: 12.5px;
  color: var(--text-secondary, #5b6478);
}.h-resume .ui-svg { color: var(--accent, #4338ca); }
.h-resume a { color: var(--accent, #4338ca); font-weight: 700; text-decoration: none; }
.h-resume a:hover { text-decoration: underline; }
.h-when { margin-left: auto; color: #a8b0bd; font-size: 11.5px; }

/* 专栏分组 */
.h-sec { margin-bottom: 26px; }
.h-sec-h {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-bottom: 8px;
  border-bottom: 2px solid var(--border, #eef0f6);
  margin-bottom: 6px;
}.h-sec-h .ui-svg { color: var(--accent, #4338ca); font-size: 14px; }
.h-sec-h h2 { font-size: 16.5px; font-weight: 750; color: var(--text, #1f2329); }
.h-sec-c { font-size: 11.5px; color: #a8b0bd; }
.h-sec-a {
  margin-left: auto;
  font-size: 12px;
  color: var(--accent, #4338ca);
  text-decoration: none;
  white-space: nowrap;
}
.h-sec-a:hover { text-decoration: underline; }
.h-sec-d { font-size: 12.5px; color: var(--text-secondary, #8a90a8); margin-bottom: 10px; }

/* 卡片 */
.h-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 10px;
}
.h-card {
  display: block;
  padding: 13px 15px;
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 13px;
  background: var(--bg-secondary, #fff);
  text-decoration: none;
  transition: border-color 0.15s, transform 0.15s, box-shadow 0.15s;
}
.h-card:hover {
  border-color: color-mix(in srgb, var(--accent, #4338ca) 45%, #e6e8ec);
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(16, 24, 40, 0.07);
}
.h-card-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.h-no {
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--accent, #4338ca);
  background: color-mix(in srgb, var(--accent, #4338ca) 10%, transparent);
  border-radius: 5px;
  padding: 1px 7px;
}
.h-min { font-size: 11px; color: #a8b0bd; font-variant-numeric: tabular-nums; }
.h-card-t { font-size: 14.5px; font-weight: 700; color: var(--text, #1f2329); margin-bottom: 4px; }
.h-card-d { font-size: 12.5px; color: var(--text-secondary, #667085); line-height: 1.65; }
.h-card-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.h-card-tags span {
  /* 10.5 在手机上读英文关键词（linkedlist / CSMA/CD）太吃力，抬到 11.5 */
  font-size: 11.5px;
  color: #7b849f;
  background: #f2f4fa;
  border-radius: 4px;
  padding: 1px 6px;
}

/* 搜索结果 */
.h-hits { display: flex; flex-direction: column; }
.h-hit-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 9px;
  border-bottom: 1px solid #f6f8fc;
  text-decoration: none;
  color: inherit;
}
.h-hit-row:hover { background: color-mix(in srgb, var(--accent, #4338ca) 6%, transparent); }
.h-hit-col {
  flex: 0 0 auto;
  font-size: 10.5px;
  color: #8a90a8;
  background: #f2f4fa;
  border-radius: 4px;
  padding: 1px 6px;
}
.h-hit-row b { font-size: 13.5px; color: var(--text, #1f2329); white-space: nowrap; }
.h-hit-desc {
  font-size: 12px;
  color: var(--text-secondary, #8a90a8);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.h-empty {
  padding: 40px 20px;
  text-align: center;
  color: var(--text-secondary, #8a90a8);
  font-size: 13px;
}.h-empty .ui-svg { display: block; font-size: 24px; margin-bottom: 10px; color: #d5dae6; }

/* 暗色 */

/* 移动端 */
@media (max-width: 860px) {
  .h-grid { grid-template-columns: 1fr; }
  .h-bar { padding: 8px 10px; }
  .h-stat { padding: 6px 10px; }
}
</style>
