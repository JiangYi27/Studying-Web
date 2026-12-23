<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 新手引导：聚光灯 + 箭头指向气泡
 * - 深色遮罩 + 目标元素挖孔高亮（box-shadow 无限扩散）
 * - 气泡带箭头指向目标，自动选择放置方向并限制在视口内
 * - 点击遮罩任意处进入下一步；Esc / 跳过按钮关闭
 * - 最后一步显示「不再显示引导」勾选框
 */
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  visible: { type: Boolean, default: false },
  steps: { type: Array, default: () => [] },
});
const emit = defineEmits(['finish', 'close']);

const current = ref(0);
const tipEl = ref(null);
const neverShow = ref(false);

const spot = reactive({ show: false, top: 0, left: 0, width: 0, height: 0 });
const tip = reactive({ top: 0, left: 0, opacity: 0, arrowSide: '', arrowOffset: 0 });
const notFound = ref(false);

const isLast = computed(() => current.value >= props.steps.length - 1);
const isFirst = computed(() => current.value === 0);
const step = computed(() => props.steps[current.value] || {});
// 箭头偏移位置键：箭头所在边缘对应的定位样式名
const arrowPosKey = computed(() => ({ top: 'left', bottom: 'left', left: 'top', right: 'top' })[tip.arrowSide] || 'left');

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

function targetEl() {
  // 手机端侧栏/设置入口不渲染，改指底部导航对应 tab，避免退化成居中说明卡
  const sel = (window.innerWidth <= 900 && step.value.mobileSelector)
    ? step.value.mobileSelector
    : step.value.selector;
  if (!sel) return null;
  try { return document.querySelector(sel); } catch (_) { return null; }
}

async function place() {
  await nextTick();
  const el = targetEl();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const r = el ? el.getBoundingClientRect() : null;

  if (!el || !r || !r.width || !r.height) {
    // 目标元素不存在（如全宽页无侧边栏）→ 居中展示说明
    notFound.value = true;
    spot.show = false;
    const tw = tipEl.value ? tipEl.value.offsetWidth : 320;
    const th = tipEl.value ? tipEl.value.offsetHeight : 200;
    tip.left = Math.round((vw - tw) / 2);
    tip.top = Math.round((vh - th) / 2);
    tip.arrowSide = '';
    tip.opacity = 1;
    return;
  }

  notFound.value = false;
  const pad = 8;
  spot.show = true;
  spot.top = r.top - pad;
  spot.left = r.left - pad;
  spot.width = r.width + pad * 2;
  spot.height = r.height + pad * 2;

  // 选择气泡放置方向：优先偏好方向，空间不足时选可用空间最大的一侧
  const gap = 18;
  const pref = step.value.placement || 'bottom';
  const sides = {
    bottom: vh - r.bottom - gap,
    top: r.top - gap,
    right: vw - r.right - gap,
    left: r.left - gap,
  };
  let side = pref;
  if (sides[side] < 190) {
    side = Object.keys(sides).sort((a, b) => sides[b] - sides[a])[0];
  }

  const tw = tipEl.value ? tipEl.value.offsetWidth : 320;
  const th = tipEl.value ? tipEl.value.offsetHeight : 200;
  const cxs = r.left + r.width / 2;
  const cys = r.top + r.height / 2;
  let x = 0;
  let y = 0;
  if (side === 'bottom') { x = cxs - tw / 2; y = r.bottom + gap; }
  else if (side === 'top') { x = cxs - tw / 2; y = r.top - gap - th; }
  else if (side === 'right') { x = r.right + gap; y = cys - th / 2; }
  else { x = r.left - gap - tw; y = cys - th / 2; }

  x = clamp(x, 10, vw - tw - 10);
  y = clamp(y, 10, vh - th - 10);

  // 箭头对准目标中心（受视口钳制影响时仍尽量指向）
  let offset = 0;
  if (side === 'top' || side === 'bottom') offset = clamp(cxs - x, 28, tw - 28);
  else offset = clamp(cys - y, 28, th - 28);

  tip.left = x;
  tip.top = y;
  tip.arrowSide = side;
  tip.arrowOffset = offset;
  tip.opacity = 1;
}

function goTo(i) {
  current.value = Math.max(0, Math.min(i, props.steps.length - 1));
  tip.opacity = 0;
  place();
}

function next() {
  if (isLast.value) finish();
  else goTo(current.value + 1);
}
function prev() {
  if (!isFirst.value) goTo(current.value - 1);
}
function skip() { emit('close'); }
function finish() { emit('finish', { disabled: neverShow.value }); }

function onMaskClick() { next(); }
function onKeydown(e) {
  if (!props.visible) return;
  if (e.key === 'Escape') { e.preventDefault(); skip(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
}

function onScrollOrResize() {
  if (props.visible) place();
}

watch(() => props.visible, (v) => {
  if (v) {
    current.value = 0;
    neverShow.value = false;
    tip.opacity = 0;
    nextTick(() => place());
  } else {
    tip.opacity = 0;
  }
});

onMounted(() => {
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true });
  window.addEventListener('resize', onScrollOrResize);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  document.removeEventListener('scroll', onScrollOrResize, { capture: true });
  window.removeEventListener('resize', onScrollOrResize);
});
</script>

<template>
  <Teleport to="body">
    <Transition name="tour-fade">
      <div v-if="visible" class="tour-mask" @click.self="onMaskClick">
        <!-- 跳过按钮 -->
        <button class="tour-skip" type="button" @click="skip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg> 跳过</button>

        <!-- 聚光灯：挖孔高亮目标 -->
        <div
          class="tour-spot"
          :class="{ 'has-target': spot.show }"
          :style="spot.show ? {
            top: spot.top + 'px',
            left: spot.left + 'px',
            width: spot.width + 'px',
            height: spot.height + 'px',
          } : { display: 'none' }"
        ></div>

        <!-- 说明气泡 -->
        <div
          ref="tipEl"
          class="tour-tip"
          :class="[`arrow-${tip.arrowSide}`, { 'is-centered': notFound }]"
          :style="{ top: tip.top + 'px', left: tip.left + 'px', opacity: tip.opacity }"
        >
          <i v-if="tip.arrowSide" class="tour-arrow" :style="{ [arrowPosKey]: tip.arrowOffset + 'px' }"></i>

          <div class="tour-tip-head">
            <span class="tour-tip-badge">{{ current + 1 }}<em>/{{ steps.length }}</em></span>
            <span class="tour-tip-title">{{ step.title }}</span>
          </div>

          <p class="tour-tip-text">{{ step.text }}</p>

          <div v-if="isLast" class="tour-never">
            <label class="tour-never-label">
              <input type="checkbox" v-model="neverShow" />
              <span class="tour-never-box"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg></span>
              <span class="tour-never-text">不再显示引导</span>
            </label>
            <span class="tour-never-hint">之后可在「设置 → 帮助 → 新手引导」中重新查看</span>
          </div>

          <div class="tour-tip-foot">
            <div class="tour-dots">
              <span
                v-for="(s, i) in steps"
                :key="i"
                class="tour-dot"
                :class="{ on: i === current }"
              ></span>
            </div>
            <div class="tour-actions">
              <button v-if="!isFirst" type="button" class="tour-btn ghost" @click="prev">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 上一步
              </button>
              <button type="button" class="tour-btn primary" @click="next">
                {{ isLast ? '完成' : '下一步' }} <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(isLast ? 'check' : 'arrow-right')"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.tour-mask {
  position: fixed;
  inset: 0;
  z-index: 100000;
  background: rgba(9, 14, 26, 0.55);
}
.tour-skip {
  position: fixed;
  top: 18px;
  right: 18px;
  z-index: 100002;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.10);
  color: #e6ebf5;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  transition: background 0.2s, color 0.2s;
}
.tour-skip:hover { background: rgba(255, 255, 255, 0.2); color: #fff; }

/* 聚光灯：box-shadow 无限扩散形成遮罩挖孔 */
.tour-spot {
  position: fixed;
  z-index: 100001;
  border-radius: 16px;
  box-shadow:
    0 0 0 10000px rgba(9, 14, 26, 0.62),
    0 0 0 2px rgba(255, 255, 255, 0.85),
    0 8px 40px rgba(0, 0, 0, 0.45);
  transition: top 0.28s ease, left 0.28s ease, width 0.28s ease, height 0.28s ease;
  pointer-events: none;
}
.tour-spot::after {
  content: '';
  position: absolute;
  inset: -6px;
  border-radius: 20px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  animation: tour-pulse 1.8s ease-out infinite;
  pointer-events: none;
}
@keyframes tour-pulse {
  0% { transform: scale(0.96); opacity: 0.9; }
  70% { transform: scale(1.05); opacity: 0; }
  100% { transform: scale(1.05); opacity: 0; }
}

/* 说明气泡 */
.tour-tip {
  position: fixed;
  z-index: 100002;
  width: 320px;
  max-width: calc(100vw - 36px);
  padding: 18px 20px 16px;
  border-radius: 18px;
  background: #ffffff;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(0, 0, 0, 0.04);
  transition: opacity 0.25s ease, left 0.28s ease, top 0.28s ease;
  font-family: system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: #1e293b;
}
.tour-tip.is-centered { transition: opacity 0.25s ease; }

/* 箭头：旋转 45° 的小方块，贴合气泡边缘 */
.tour-arrow {
  position: absolute;
  width: 13px;
  height: 13px;
  background: #ffffff;
  transform: rotate(45deg);
}
.tour-tip.arrow-top .tour-arrow { top: -6.5px; }
.tour-tip.arrow-bottom .tour-arrow { bottom: -6.5px; }
.tour-tip.arrow-left .tour-arrow { left: -6.5px; }
.tour-tip.arrow-right .tour-arrow { right: -6.5px; }

.tour-tip-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.tour-tip-badge {
  flex-shrink: 0;
  min-width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 0 6px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--accent, #4338ca), var(--accent-dark, #372fa8));
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}
.tour-tip-badge em { font-style: normal; font-size: 10px; opacity: 0.75; }
.tour-tip-title {
  font-size: 15px;
  font-weight: 700;
  color: #111827;
}
.tour-tip-text {
  margin: 0 0 12px;
  font-size: 13.5px;
  line-height: 1.65;
  color: #4b5563;
}

/* 不再显示勾选 */
.tour-never {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 12px;
  background: rgba(var(--accent-rgb), 0.06);
}
.tour-never-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 13.5px;
  font-weight: 600;
  color: #374151;
  user-select: none;
}
.tour-never-label input { display: none; }
.tour-never-box {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1.5px solid #cbd5e1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #fff;
  transition: all 0.2s;
}.tour-never-box .ui-svg { font-size: 10px; color: #fff; opacity: 0; transform: scale(0.5); transition: all 0.2s; }
.tour-never-label input:checked + .tour-never-box {
  background: var(--accent, #4338ca);
  border-color: var(--accent, #4338ca);
}.tour-never-label input:checked + .tour-never-box .ui-svg { opacity: 1; transform: scale(1); }
.tour-never-hint {
  font-size: 11.5px;
  color: #94a3b8;
  padding-left: 26px;
}

/* 底部：步骤圆点 + 按钮 */
.tour-tip-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.tour-dots { display: flex; gap: 5px; }
.tour-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #d1d5db;
  transition: all 0.25s;
}
.tour-dot.on {
  background: var(--accent, #4338ca);
  width: 18px;
  border-radius: 4px;
}
.tour-actions { display: flex; gap: 8px; }
.tour-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 10px;
  border: none;
  font-size: 13px;
  font-family: inherit;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}
.tour-btn.ghost {
  background: #f1f5f9;
  color: #475569;
}
.tour-btn.ghost:hover { background: #e2e8f0; }
.tour-btn.primary {
  background: linear-gradient(135deg, var(--accent, #4338ca), var(--accent-dark, #372fa8));
  color: #fff;
  box-shadow: 0 4px 14px rgba(var(--accent-rgb), 0.35);
}
.tour-btn.primary:hover { filter: brightness(1.06); transform: translateY(-1px); }

/* 深色模式适配 */

.tour-fade-enter-active, .tour-fade-leave-active { transition: opacity 0.25s ease; }
.tour-fade-enter-from, .tour-fade-leave-to { opacity: 0; }
</style>
