<template>
  <span
    class="rank-badge"
    :class="[sizeClass, { 'is-two': info.level === 10 }]"
    :title="`Lv.${info.level} · ${info.name}`"
    :data-lv="info.level"
  >
    <img :src="imgSrc" :alt="`Lv${info.level} ${info.name}`" draggable="false" />
    <span class="rank-num" :class="[`lv${info.level}`, { two: info.level === 10 }]"><i>{{ info.level }}</i></span>
  </span>
</template>

<script setup>
/**
 * 十级等级徽章（2026-11-24 重写）
 *
 * 旧实现是组件内手绘 SVG（十段琉璃），已整体废弃。
 * 现在严格按 public/image/badges/badge-system.html：
 *   · 1024×1024 透明 PNG 作环体，不裁圆、不 overflow:hidden（四方位菱形节点会露在圆外）
 *   · 数字由本组件叠加在中心圆，10 级各有自己的材质
 *   · 三档尺寸 48 / 96 / 160，48px 是及格线，不再提供更小的徽章
 */
import { computed } from 'vue';
import { levelInfo, badgeUrl } from './levels.js';

const props = defineProps({
  level: { type: Number, default: 1 },
  size: { type: Number, default: 96 },
  // 兼容旧调用方；图片徽章不依赖动画，保留参数但不再使用
  animated: { type: Boolean, default: true },
});

const info = computed(() => levelInfo(props.level));
const imgSrc = computed(() => badgeUrl(info.value.level));
const sizeClass = computed(() => (props.size >= 140 ? 'lg' : props.size >= 80 ? '' : 'sm'));
</script>

<style scoped>
.rank-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 96px;
  height: 96px;
  line-height: 1;
  vertical-align: middle;
}
.rank-badge img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  user-select: none;
  /* ⚠️ 不能加 border-radius:50% / overflow:hidden —— 会切掉四个菱形尖角 */
}

/* 数字：铺满容器、双向居中，压在中心圆内 */
.rank-num {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  font-size: 21px;          /* ≈ 徽章宽度的 22% */
  font-weight: 800;
  letter-spacing: -.02em;
  color: #3b3428;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 0 rgba(255, 255, 255, .92), 0 2px 4px rgba(80, 62, 34, .16);
  pointer-events: none;
}
.rank-num.two { font-size: 16px; letter-spacing: -.045em; }
.rank-num i { font-style: normal; line-height: 1; display: inline-block; }

/* 逐级数字材质：与 badge-system.html 的 .num-1 ~ .num-10 逐条一致 */
.rank-num.lv1 i { color: #5A4839; text-shadow: 0 1px 0 rgba(255,255,255,.78); }
.rank-num.lv2 i { color: #43454A; text-shadow: 0 1px 0 rgba(255,255,255,.88), 0 2px 3px rgba(58,60,66,.15); }
.rank-num.lv3 i { color: #4A4F56; text-shadow: 0 1px 0 #fff, 0 3px 6px rgba(70,78,90,.2); }
.rank-num.lv4 i {
  background: linear-gradient(180deg, #B47C31 0%, #74491A 44%, #C89A50 100%);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent; color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.86)) drop-shadow(0 2px 3px rgba(85,58,18,.2));
}
.rank-num.lv5 i {
  background: linear-gradient(180deg, #1F6B3F 0%, #0B3820 48%, #3C8B5D 100%);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent; color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.9)) drop-shadow(0 2px 4px rgba(8,42,26,.22));
}
.rank-num.lv6 i {
  background: linear-gradient(180deg, #7C97AC 0%, #4A5D6E 46%, #93AEC1 100%);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent; color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.9)) drop-shadow(0 2px 4px rgba(42,60,76,.2));
}
.rank-num.lv7 i {
  background: linear-gradient(180deg, #3A54A8 0%, #141D55 46%, #4C68BC 100%);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent; color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.88)) drop-shadow(0 2px 4px rgba(18,28,68,.24));
}
.rank-num.lv8 i {
  background: linear-gradient(180deg, #3D3559 0%, #1D1929 46%, #605390 100%);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent; color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.84)) drop-shadow(0 0 5px rgba(118,98,172,.3));
}
.rank-num.lv9 i {
  background: linear-gradient(180deg, #8C7046 0%, #59432A 44%, #B3945F 100%);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent; color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.94)) drop-shadow(0 2px 3px rgba(88,68,38,.2));
}
.rank-num.lv10 i {
  background: linear-gradient(180deg, #6B4894 0%, #382251 40%, #8A5FB4 76%, #A87FD0 100%);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent; color: transparent;
  text-shadow: none;
  filter: drop-shadow(0 1px 0 rgba(255,255,255,.94)) drop-shadow(0 0 7px rgba(148,108,198,.42));
}

/* 三档尺寸（HTML 规格：48 / 96 / 160） */
.rank-badge.sm { width: 48px; height: 48px; }
.rank-badge.sm .rank-num { font-size: 14px; }
.rank-badge.sm .rank-num.two { font-size: 11px; }
.rank-badge.lg { width: 160px; height: 160px; }
.rank-badge.lg .rank-num { font-size: 35px; }
.rank-badge.lg .rank-num.two { font-size: 30px; }
</style>
