<template>
  <div class="ds-view">
    <div class="ds-head">
      <div>
        <h1 class="ds-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-diagram-project"/></svg> 数据结构学习</h1>
        <p class="ds-sub">顺序存储与链式存储 · 共 {{ total }} 讲 · 交互式学习页面（C 语言站点的第二个栏目）</p>
      </div>
    </div>

    <div v-for="g in groups" :key="g.name || 'all'" class="ds-grp">
      <div v-if="g.name" class="ds-grp-h">{{ g.name }}<em>{{ g.items.length }}</em></div>
      <div class="ds-grid">
      <a
        v-for="c in g.items"
        :key="c.file"
        class="ds-card"
        :href="c.href"
        target="_blank"
        rel="noopener"
      >
        <div class="ds-icon"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(c.icon)"/></svg></div>
        <div class="ds-main">
          <div class="ds-name"><span class="ds-no">第 {{ c.no }} 讲</span>{{ c.name }}</div>
          <div class="ds-desc">{{ c.desc }}</div>
        </div>
        <span class="ds-open"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-up-right-from-square"/></svg></span>
      </a>
      </div>
    </div>

    <p class="ds-tip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg> 点击卡片在新标签页打开对应学习页面。</p>
  </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import { columnOf, hrefOf, groupedLectures } from '@/data/catalog408';

export default {
  name: 'DsView',
  setup() {
    // ⛔ 讲次清单唯一事实源：@/408-catalog（加一讲只改那里，别再往这页写数组）
    const col = columnOf('ds');
    const docs = col.lectures.map((l) => ({ ...l, name: l.title, href: hrefOf(col, l) }));
    // 分组：清单里写了 group 就按组显示，没写就平铺（组名为空时不渲染标题）
    const groups = groupedLectures(col).map((g) => ({
      ...g,
      items: g.items.map((l) => ({ ...l, name: l.title, href: hrefOf(col, l) })),
    }));
    const total = col.lectures.length;
    return { docs, total, groups };
  },
};
</script>

<style scoped>
.ds-view {
  max-width: 920px;
  margin: 0 auto;
  padding: 12px 0 40px;
}
.ds-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 18px;
}
.ds-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--text, #1f2329);
  display: flex;
  align-items: center;
  gap: 10px;
}.ds-title .ui-svg { color: var(--accent, #4338ca); }
.ds-sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--text-secondary, #667085);
}

/* 分组标题：清单里的 group（没写就不出现）。细线右延，避免像一张新卡片 */
.ds-grp { margin-bottom: 4px; }
.ds-grp-h {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 18px 0 9px;
  padding-left: 2px;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.09em;
  color: #8a8fb0;
}
.ds-grp:first-of-type .ds-grp-h { margin-top: 4px; }
.ds-grp-h em {
  font-style: normal;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0;
  color: #8b7cf6;
  background: rgba(139, 124, 246, 0.1);
  border-radius: 999px;
  padding: 0 7px;
}
.ds-grp-h::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, rgba(180, 190, 230, 0.5), transparent);
}

.ds-grid {
  display: grid;
  /* auto-fit + 320：宽屏两列。原来 260 会挤成 3 列，描述被截成"…"，分组后更难读 */
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 14px;
}
.ds-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: var(--surface, #fff);
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 14px;
  text-decoration: none;
  transition: border-color 0.15s, box-shadow 0.2s, transform 0.2s;
}
.ds-card:hover {
  border-color: color-mix(in srgb, var(--accent, #4338ca) 45%, transparent);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--accent, #4338ca) 14%, transparent);
  transform: translateY(-2px);
}
.ds-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--accent, #4338ca) 16%, transparent),
    color-mix(in srgb, var(--accent, #4338ca) 5%, transparent)
  );
  flex-shrink: 0;
}.ds-icon > .ui-svg { font-size: 19px; color: var(--accent, #4338ca); }
.ds-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 5px; }
.ds-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text, #1f2329);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 第 N 讲：对齐页面里 hero 的编号口径（对外不再出现 Day0x） */
.ds-no {
  display: inline-block;
  margin-right: 7px;
  padding: 1px 7px;
  border-radius: 7px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: var(--accent, #4338ca);
  background: color-mix(in srgb, var(--accent, #4338ca) 12%, transparent);
  vertical-align: 1px;
}
.ds-desc {
  font-size: 12px;
  color: var(--muted, #98a2b3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ds-open {
  color: var(--muted, #98a2b3);
  font-size: 13px;
  flex-shrink: 0;
  opacity: 0.6;
  transition: opacity 0.15s, color 0.15s;
}
.ds-card:hover .ds-open { opacity: 1; color: var(--accent, #4338ca); }

.ds-tip {
  margin-top: 18px;
  font-size: 12.5px;
  color: var(--muted, #98a2b3);
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>