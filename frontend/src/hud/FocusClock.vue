<template>
  <!-- 专注时钟全屏遮罩：时钟 / 倒计时 两种模式 -->
  <Teleport to="body">
    <div v-if="show" class="focus-overlay" :class="{ show }">
      <button class="focus-home-btn" title="返回主页" @click="goHome">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-home"/></svg>
      </button>

      <!-- ===== 模式一：翻页时钟 ===== -->
      <div v-show="mode === 'clock'" class="focus-clock-mode">
        <div class="focus-clock-wrap">
          <div class="focus-flip-clock">
            <!-- 数字静态层不使用响应式插值，改由 JS 手动更新，避免 Vue 即时重渲染破坏翻页时序 -->
            <span class="focus-flip-group">
              <span class="focus-digit" data-d="–"><div class="focus-half top"><span class="focus-num">–</span></div><div class="focus-half bottom"><span class="focus-num">–</span></div></span>
              <span class="focus-digit" data-d="–"><div class="focus-half top"><span class="focus-num">–</span></div><div class="focus-half bottom"><span class="focus-num">–</span></div></span>
            </span>
            <span class="focus-colon"></span>
            <span class="focus-flip-group">
              <span class="focus-digit" data-d="–"><div class="focus-half top"><span class="focus-num">–</span></div><div class="focus-half bottom"><span class="focus-num">–</span></div></span>
              <span class="focus-digit" data-d="–"><div class="focus-half top"><span class="focus-num">–</span></div><div class="focus-half bottom"><span class="focus-num">–</span></div></span>
            </span>
            <span class="focus-colon"></span>
            <span class="focus-flip-group">
              <span class="focus-digit" data-d="–"><div class="focus-half top"><span class="focus-num">–</span></div><div class="focus-half bottom"><span class="focus-num">–</span></div></span>
              <span class="focus-digit" data-d="–"><div class="focus-half top"><span class="focus-num">–</span></div><div class="focus-half bottom"><span class="focus-num">–</span></div></span>
            </span>
          </div>
        </div>

        <div class="focus-quote">"<em>{{ quoteTerm }}</em>"{{ quoteRest }}</div>

        <div class="focus-actions">
          <button class="focus-action" :class="{ 'is-active': fullscreen }" @click="toggleFullscreen">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(fullscreen ? 'compress' : 'expand')"/></svg>
            <span>{{ fullscreen ? '退出全屏' : '全屏专注' }}</span>
          </button>
          <button class="focus-action" @click="openTimer">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-hourglass-half"/></svg>
            <span>倒计时</span>
          </button>
        </div>
      </div>

      <!-- ===== 模式二：倒计时专注页 ===== -->
      <div v-show="mode === 'timer'" class="focus-timer-mode">
        <button class="focus-back-btn" title="返回时钟" @click="backToClock">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回时钟
        </button>

        <div class="timer-head">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-hourglass-half"/></svg>
          <span>专注倒计时</span>
        </div>

        <div class="timer-display" :class="{ 'is-done': completed }">
          <span class="tt">{{ cdMin }}</span><span class="t-colon">:</span><span class="tt">{{ cdSec }}</span>
        </div>
        <div class="timer-state" :class="{ done: completed }">
          {{ completed ? '时间到，干得漂亮！' : (running ? '专注进行中…' : (started ? '已暂停' : '准备开始')) }}
        </div>

        <div class="timer-set">
          <button class="t-btn t-btn-icon" :disabled="running || completed" @click="adjust(-1)">−</button>
          <div class="t-input-wrap">
            <input
              type="number"
              class="t-input"
              v-model.number="minutesInput"
              min="1"
              max="60"
              :disabled="running || completed"
              @change="syncFromInput"
            />
            <span class="t-unit">分钟</span>
          </div>
          <button class="t-btn t-btn-icon" :disabled="running || completed" @click="adjust(1)">+</button>
        </div>

        <div class="timer-actions">
          <button v-if="!completed" class="t-btn t-btn-primary" @click="toggleTimer">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(running ? 'pause' : (started ? 'play' : 'play'))"/></svg>
            {{ running ? '暂停' : (started ? '继续' : '开始') }}
          </button>
          <button class="t-btn t-btn-ghost" @click="resetTimer">重置</button>
        </div>

        <div class="timer-tip"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg> Esc 退出 · 专注结束自动计时</div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';

const router = useRouter();

const quotes = [
  { text: '专注当下，成就未来', highlight: '专注' },
  { text: '每一次专注都是成长的积累', highlight: '专注' },
  { text: '静下心来，世界会为你让路', highlight: '静心' },
  { text: '坚持的力量，源于每一刻的专注', highlight: '坚持' },
  { text: '心无旁骛，方能致远', highlight: '心无旁骛' },
  { text: '专注是通往卓越的唯一路径', highlight: '专注' },
  { text: '把时间投入在重要的事情上', highlight: '时间' },
  { text: '深度工作，创造价值', highlight: '深度' },
];

const show = ref(false);
const running = ref(false);
const started = ref(false);
const fullscreen = ref(false);
const completed = ref(false); // 倒计时是否已结束（显示完成态）
const mode = ref('clock'); // 'clock' 翻页时钟 | 'timer' 倒计时专注页
const minutesInput = ref(25);
const countdownSeconds = ref(25 * 60);

// 上一帧数字，用于翻页动画判定（数字静态层由 JS 手动更新，避免响应式即时重渲染破坏翻页时序）
let prevClock = ['–', '–', '–', '–', '–', '–'];

// 本次开屏随机金句
const quote = ref(quotes[0]);
const quoteTerm = ref('');
const quoteRest = ref('');

let clockTimer = null;
let timerInterval = null;

const cdMin = computed(() => String(Math.floor(countdownSeconds.value / 60)).padStart(2, '0'));
const cdSec = computed(() => String(countdownSeconds.value % 60).padStart(2, '0'));

// ===== 翻页时钟 =====
function tick() {
  const now = new Date();
  const digits = [
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('').split('');

  const els = document.querySelectorAll('.focus-overlay .focus-digit');
  // 找出变化的数字位并生成翻页动画（上半先翻下，下半再翻上来露出新值）
  digits.forEach((d, i) => {
    const el = els[i];
    if (el && d !== prevClock[i]) {
      flipDigit(el, prevClock[i], d);
    }
  });

  prevClock = digits;
}

/** 生成单次的 FlipClock 双翻页动画层 */
function flipDigit(digitEl, oldVal, newVal) {
  const flapTop = document.createElement('div');
  flapTop.className = 'focus-flap top flipping-top';
  flapTop.innerHTML = '<span class="focus-num">' + oldVal + '</span>';
  digitEl.appendChild(flapTop);

  const flapBottom = document.createElement('div');
  flapBottom.className = 'focus-flap bottom flipping-bottom';
  flapBottom.innerHTML = '<span class="focus-num">' + newVal + '</span>';
  digitEl.appendChild(flapBottom);

  // 上半静态格立即更新为新值（翻页层覆盖它，翻走后露出新值）
  const halfTop = digitEl.querySelector('.focus-half.top .focus-num');
  if (halfTop) halfTop.textContent = newVal;

  setTimeout(() => {
    const halfBottom = digitEl.querySelector('.focus-half.bottom .focus-num');
    if (halfBottom) halfBottom.textContent = newVal;
    if (flapTop.parentNode) flapTop.parentNode.removeChild(flapTop);
    if (flapBottom.parentNode) flapBottom.parentNode.removeChild(flapBottom);
  }, 600);
}

function startClock() { tick(); clockTimer = setInterval(tick, 1000); }
function stopClock() { if (clockTimer) { clearInterval(clockTimer); clockTimer = null; } }

// ===== 倒计时 =====
function syncFromInput() {
  let v = parseInt(minutesInput.value, 10) || 25;
  v = Math.min(Math.max(v, 1), 60);
  minutesInput.value = v;
  if (!running.value && !timerInterval) {
    countdownSeconds.value = v * 60;
  }
}
function adjust(delta) {
  let v = parseInt(minutesInput.value, 10) || 25;
  v = Math.min(Math.max(v + delta, 1), 60);
  minutesInput.value = v;
  countdownSeconds.value = v * 60;
}
function toggleTimer() {
  if (!running.value) {
    syncFromInput();
    if (countdownSeconds.value <= 0) return;
    running.value = true;
    started.value = true;
    timerInterval = setInterval(() => {
      countdownSeconds.value--;
      if (countdownSeconds.value <= 0) {
        clearInterval(timerInterval); timerInterval = null;
        running.value = false;
        completed.value = true;
        playSound();
      }
    }, 1000);
  } else {
    // 暂停
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    running.value = false;
  }
}
function resetTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  running.value = false;
  started.value = false;
  completed.value = false;
  let v = parseInt(minutesInput.value, 10) || 25;
  v = Math.min(Math.max(v, 1), 60);
  minutesInput.value = v;
  countdownSeconds.value = v * 60;
}
function playSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1100].forEach((freq, i) => {
      setTimeout(() => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.frequency.value = freq; o.type = 'sine'; g.gain.value = 0.3;
        o.start(); o.stop(ctx.currentTime + 0.3);
      }, i * 400);
    });
  } catch (_) { /* ignore */ }
}
// 进入倒计时专注页：停掉时钟翻页，切到倒计时模式
function openTimer() {
  stopClock();
  mode.value = 'timer';
}
// 返回翻页时钟：重启时钟翻页
function backToClock() {
  mode.value = 'clock';
  startClock();
}
function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      fullscreen.value = true;
    } else {
      document.exitFullscreen();
      fullscreen.value = false;
    }
  } catch (_) { /* ignore */ }
}
function goHome() {
  close(); // 先收起专注遮罩，再跳转，避免全屏黑幕盖住主页像"没反应"
  router.push('/home');
}

function open() {
  const q = quotes[Math.floor(Math.random() * quotes.length)];
  quote.value = q;
  quoteTerm.value = q.highlight;
  const idx = q.text.indexOf(q.highlight);
  quoteRest.value = q.text.slice(idx + q.highlight.length);
  show.value = true;
  mode.value = 'clock';
  document.body.style.overflow = 'hidden';
  // 等待 overlay 挂载后再初始化静态数字，并通过从占位符翻到真实时间产生开场翻页动画
  nextTick(() => {
    document.querySelectorAll('.focus-overlay .focus-flap').forEach((el) => el.remove());
    prevClock = ['–', '–', '–', '–', '–', '–'];
    document.querySelectorAll('.focus-overlay .focus-digit').forEach((el) => {
      el.setAttribute('data-d', '–');
      el.querySelectorAll('.focus-num').forEach((n) => (n.textContent = '–'));
    });
    startClock();
  });
}
function close() {
  show.value = false;
  stopClock();
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  running.value = false;
  document.body.style.overflow = '';
}

function onKey(e) {
  if (e.key === 'Escape' && show.value) close();
}
function onFullscreenChange() {
  fullscreen.value = !!document.fullscreenElement;
}

defineExpose({ open, close });

onMounted(() => {
  document.addEventListener('keydown', onKey);
  document.addEventListener('fullscreenchange', onFullscreenChange);
});
onBeforeUnmount(() => {
  stopClock();
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  document.removeEventListener('keydown', onKey);
  document.removeEventListener('fullscreenchange', onFullscreenChange);
  document.body.style.overflow = '';
});
</script>