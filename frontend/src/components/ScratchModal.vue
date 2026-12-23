<template>
  <Teleport to="body">
    <div v-if="open" class="scm-veil" @click.self="close">
      <div class="scm-panel" role="dialog" aria-modal="true" aria-label="幸运刮刮乐">
        <button class="scm-close" type="button" aria-label="关闭刮刮乐" @click="close">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
        </button>

        <div class="scm-card">
          <div class="scm-window">
            <div
              v-if="current"
              class="scm-prize"
              :class="['kind-' + current.kind, 'tier-' + current.tier, { pop: prizePop }]"
            >
              <span class="scm-icon"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(current.icon)"/></svg></span>
              <span class="scm-eyebrow">{{ eyebrow }}</span>
              <span class="scm-main">{{ current.label }}</span>
              <span class="scm-sub">{{ current.sub }}</span>
              <span class="scm-bonus">+{{ current.granted }} 经验</span>
            </div>
            <canvas
              v-show="!used && !revealed"
              ref="canvasEl"
              @pointerdown="onDown"
              @pointermove="onMove"
              @pointerup="onUp"
              @pointercancel="onUp"
              @pointerleave="onUp"
            ></canvas>
            <div class="scm-sweep" :class="{ run: sweeping }"></div>
          </div>

          <img class="scm-top" src="/image/guaguale/top.png" alt="" draggable="false" />
          <button
            v-if="!used && !revealed"
            class="scm-reveal"
            :class="{ busy: busy }"
            type="button"
            aria-label="立即刮奖"
            :disabled="busy"
            @click="autoReveal"
          >
            <img src="/image/guaguale/button.png" alt="立即刮奖" draggable="false" />
          </button>
          <div v-if="used" class="scm-used">今日已刮 · 明天再来</div>
        </div>
      </div>
      <div class="scm-confetti" ref="confettiEl" aria-hidden="true"></div>
    </div>
  </Teleport>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 幸运刮刮乐弹窗（主页欢迎区入口）
 * - 抽签 / 每日一次 / 经验发放全部由服务端完成；这里只负责刮开动画和展示
 * - 点击「立即刮奖」或手动刮到六成时才向服务端请求，拿到结果后再揭晓
 * - 按用户要求：不展示概率面板、不展示「怎么刮」提示
 */
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue';
import http from '@/api/http';

const props = defineProps({
  open: { type: Boolean, default: false },
  initial: { type: Object, default: () => ({ used: false, prize: null, full: false }) },
});
const emit = defineEmits(['close', 'drawn']);

const canvasEl = ref(null);
const confettiEl = ref(null);
const current = ref(null);
const busy = ref(false);
const used = ref(false);
const revealed = ref(false);
const prizePop = ref(false);
const sweeping = ref(false);
const failKind = ref('');

const tierName = computed(() => ({ rare: '稀有', epic: '史诗', legend: '传说' }[current.value?.tier] || ''));
const eyebrow = computed(() => {
  if (failKind.value) return '';
  return current.value?.kind === 'title' ? '特殊称号 · ' + tierName.value : '今日签文';
});

const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
const under = new Image();
under.src = '/image/guaguale/under.png';
under.onload = () => { if (props.open && !used.value && !revealed.value) drawSilver(); };

let w = 0, h = 0;
let drawing = false, done = false, autoRunning = false, tick = 0, last = null;
let autoTimer = null, popTimer = null, drawPromise = null, serverCommitted = false;
const timers = new Set();

function later(fn, ms) {
  const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
  timers.add(id);
  return id;
}

function drawSilver() {
  const c = canvasEl.value;
  if (!c || !under.complete || !under.naturalWidth) return;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);
  // under.png 自带半透明闪粉，先垫一层不透明银灰，避免底下的签文提前透出来
  ctx.fillStyle = '#c9c5d1';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(under, 0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const top = failKind.value === 'cap' ? '今日经验已满' : failKind.value ? '没连上，稍后再试' : '刮 开 涂 层';
  const bottom = failKind.value === 'cap' ? '明天再来' : failKind.value ? '点按钮重试' : '领取今日奖励';
  ctx.font = `600 ${14 * dpr}px "PingFang SC","Microsoft YaHei",sans-serif`;
  ctx.fillStyle = '#5d5a72';
  ctx.fillText(top, w / 2, h / 2 - 5 * dpr);
  ctx.font = `${9 * dpr}px "PingFang SC","Microsoft YaHei",sans-serif`;
  ctx.fillStyle = '#858199';
  ctx.fillText(bottom, w / 2, h / 2 + 13 * dpr);
}

function resizeCanvas() {
  const c = canvasEl.value;
  const win = c && c.parentElement;
  if (!win || used.value) return;
  const rect = win.getBoundingClientRect();
  w = Math.max(1, Math.round(rect.width * dpr));
  h = Math.max(1, Math.round(rect.height * dpr));
  c.width = w;
  c.height = h;
  drawSilver();
}

function point(e) {
  const r = canvasEl.value.getBoundingClientRect();
  return { x: (e.clientX - r.left) * dpr, y: (e.clientY - r.top) * dpr };
}

function stamp(x, y) {
  const ctx = canvasEl.value.getContext('2d', { willReadFrequently: true });
  const r = 18 * dpr;
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.6, 'rgba(0,0,0,.95)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function scrap(x, y) {
  const win = canvasEl.value && canvasEl.value.parentElement;
  if (!win) return;
  for (let i = 0; i < 2; i++) {
    const s = document.createElement('i');
    s.className = 'scm-scrap';
    s.style.left = (x / dpr + (Math.random() - 0.5) * 12) + 'px';
    s.style.top = (y / dpr + (Math.random() - 0.5) * 12) + 'px';
    s.style.setProperty('--dx', ((Math.random() - 0.5) * 44) + 'px');
    s.style.setProperty('--dy', (10 + Math.random() * 28) + 'px');
    win.appendChild(s);
    later(() => s.remove(), 650);
  }
}

function scratch(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / (7 * dpr)));
  for (let i = 0; i <= steps; i++) stamp(a.x + dx * i / steps, a.y + dy * i / steps);
  scrap(b.x, b.y);
}

function ratio() {
  const ctx = canvasEl.value.getContext('2d', { willReadFrequently: true });
  const d = ctx.getImageData(0, 0, w, h).data;
  let total = 0, gone = 0;
  for (let i = 3; i < d.length; i += 48) { total++; if (d[i] < 110) gone++; }
  return total ? gone / total : 0;
}

/** 向服务端抽一次；同一弹窗只请求一次，失败允许重试 */
function ensurePrize() {
  if (serverCommitted) return Promise.resolve(true);
  if (drawPromise) return drawPromise;
  busy.value = true;
  drawPromise = http('/api/scratch/draw', { method: 'POST' })
    .then((r) => {
      if (r && r.success && r.prize) {
        serverCommitted = true;
        current.value = r.prize;
        emit('drawn', { prize: r.prize, exp: r.exp, used: true });
        return true;
      }
      if (r && r.code === 'used') {
        serverCommitted = true;
        used.value = true;
        revealed.value = true;
        current.value = r.prize || null;
        emit('drawn', { prize: r.prize, used: true });
        return true;
      }
      failKind.value = r && r.code === 'cap' ? 'cap' : 'net';
      drawSilver();
      return false;
    })
    .catch(() => {
      failKind.value = 'net';
      drawSilver();
      return false;
    })
    .finally(() => {
      busy.value = false;
      drawPromise = null;
    });
  return drawPromise;
}

function burst() {
  const host = confettiEl.value;
  if (!host) return;
  const palettes = {
    legend: ['#ffd166', '#ff8c69', '#f35d8a', '#fff0a8', '#ffb347', '#e85d5d'],
    epic: ['#f6c453', '#ffd98a', '#e5a86f', '#fff1c2', '#b34a72', '#9aa8d8'],
    other: ['#b34a72', '#d98aa7', '#7b3b9e', '#e5a86f', '#86b7a4', '#9aa8d8'],
  };
  const colors = palettes[current.value?.tier] || palettes.other;
  for (let i = 0; i < 44; i++) {
    const s = document.createElement('i');
    s.style.left = (30 + Math.random() * 40) + '%';
    s.style.background = colors[i % colors.length];
    s.style.animationDelay = (Math.random() * 0.35) + 's';
    s.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
    host.appendChild(s);
    later(() => s.remove(), 3200);
  }
}

function reveal() {
  if (done) return;
  done = true;
  revealed.value = true;
  autoRunning = false;
  sweeping.value = false;
  const ctx = canvasEl.value && canvasEl.value.getContext('2d', { willReadFrequently: true });
  if (ctx) ctx.clearRect(0, 0, w, h);
  prizePop.value = false;
  nextTick(() => { prizePop.value = true; popTimer = later(() => { prizePop.value = false; }, 460); });
  burst();
}

async function autoReveal() {
  if (done || autoRunning || busy.value || !canvasEl.value) return;
  const ok = await ensurePrize();
  if (!ok) return;
  autoRunning = true;
  sweeping.value = false;
  nextTick(() => { sweeping.value = true; });
  const rows = [h * 0.22, h * 0.5, h * 0.78];
  let row = 0, x = -16 * dpr;
  const step = Math.max(9, w / 20);
  clearInterval(autoTimer);
  autoTimer = setInterval(() => {
    if (!canvasEl.value) { clearInterval(autoTimer); return; }
    x += step;
    const y = rows[row];
    for (let k = 0; k < 4; k++) stamp(Math.min(x, w), y + (Math.random() - 0.5) * 14 * dpr);
    scrap(Math.min(x, w), y);
    if (x > w * (0.22 + 0.28 * row) && row < rows.length - 1) row++;
    if (x >= w + 16 * dpr) {
      clearInterval(autoTimer);
      const ctx = canvasEl.value.getContext('2d', { willReadFrequently: true });
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(0, 0, w, h);
      later(reveal, 180);
    }
  }, 26);
}

async function onDown(e) {
  if (done || autoRunning || busy.value || !canvasEl.value) return;
  try { canvasEl.value.setPointerCapture(e.pointerId); } catch (_) {}
  const p = point(e);
  const ok = await ensurePrize();
  if (!ok) return;
  drawing = true;
  last = p;
  stamp(p.x, p.y);
  scrap(p.x, p.y);
}
function onMove(e) {
  if (!drawing || done || autoRunning) return;
  const p = point(e);
  scratch(last || p, p);
  last = p;
  if (++tick % 5 === 0 && ratio() >= 0.6) reveal();
}
function onUp(e) {
  if (!drawing) return;
  drawing = false;
  last = null;
  if (!done && !autoRunning && ratio() >= 0.6) reveal();
  try { canvasEl.value.releasePointerCapture(e.pointerId); } catch (_) {}
}

function clearTimers() {
  clearInterval(autoTimer);
  clearTimeout(popTimer);
  timers.forEach(clearTimeout);
  timers.clear();
}

watch(() => props.open, async (v) => {
  clearTimers();
  if (v) {
    const init = props.initial || {};
    serverCommitted = !!init.used;
    used.value = !!init.used;
    revealed.value = !!init.used;
    current.value = init.prize || null;
    failKind.value = !init.used && init.full ? 'cap' : '';
    done = !!init.used;
    drawing = false;
    autoRunning = false;
    tick = 0;
    last = null;
    prizePop.value = false;
    sweeping.value = false;
    if (confettiEl.value) confettiEl.value.replaceChildren();
    await nextTick();
    if (!used.value) {
      resizeCanvas();
      if (failKind.value) drawSilver();
    }
  } else {
    drawing = false;
    autoRunning = false;
  }
});

function close() { emit('close'); }
function onKey(e) { if (e.key === 'Escape' && props.open) close(); }
if (typeof window !== 'undefined') window.addEventListener('keydown', onKey);
onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKey);
  clearTimers();
});
</script>

<style scoped>
.scm-veil{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(40,24,36,.52);padding:16px}
.scm-panel{position:relative;width:min(480px,92vw)}
/* 关闭按钮放在卡片正上方、挂在暗色遮罩上：
   原来贴卡片右上角 top:12/right:12，正好压住 top.png 自带的两枚小图标，
   而且是「白字 + 半透明白底」压浅色卡面，几乎看不见。 */
.scm-close{position:absolute;right:0;top:-44px;z-index:12;width:34px;height:34px;border:1px solid rgba(255,255,255,.62);border-radius:50%;background:rgba(28,16,26,.78);color:#fff;cursor:pointer;font-size:16px;line-height:1;display:grid;place-items:center;box-shadow:0 2px 10px rgba(0,0,0,.28);transition:background .2s}
.scm-close:hover{background:rgba(28,16,26,.94)}
.scm-card{position:relative;width:100%;aspect-ratio:720/540;filter:drop-shadow(0 18px 38px rgba(20,10,20,.35))}
/* 银色刮层必须覆盖 top.png 里的透明刮窗。2026-12-10 换 2 倍图后刮窗整体下移：
   旧图 y=31.85%~73.89%，新图 y=33.06%~75.32%（x 仍是 6.63%~93.37%）。
   沿用旧定位会让刮窗下沿露出 1.25% 的彩色卡底，所以 top/height 按新图挪到 33%~75.6%。
   ⚠️ 再换 top.png 时先量透明区边界，别照抄这组数字。 */
.scm-window{position:absolute;left:6.667%;top:33%;width:86.667%;height:42.6%;overflow:hidden;border-radius:14px}
.scm-prize{position:absolute;inset:0;z-index:0;isolation:isolate;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;padding:4px;overflow:hidden}
.scm-prize.kind-title.tier-rare{background:linear-gradient(130deg,#f6ebff,#e7d8ff 52%,#fdeaff)}
.scm-prize.kind-title.tier-epic{background:linear-gradient(130deg,#fff6d8,#ffe2a1 52%,#fff1d2)}
.scm-prize.kind-title.tier-legend{background:linear-gradient(130deg,#fff0df,#ffceab 45%,#ffe3e3)}
.scm-prize.kind-fortune{background:linear-gradient(130deg,#ffe6f0,#f7dcff 30%,#dff0ff 62%,#fff3d6)}
.scm-prize.pop{transform:scale(1.05);transition:transform .45s cubic-bezier(.2,.9,.3,1.25)}
.scm-prize::before{content:"";position:absolute;inset:-35%;background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.8),transparent 62%);pointer-events:none}
.scm-icon{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:rgba(255,255,255,.72);border:1px solid rgba(166,63,104,.16);color:#a63f68;position:relative;z-index:1;font-size:15px;animation:scmIn .42s cubic-bezier(.2,.9,.3,1.3) both}
.scm-eyebrow{font-size:9px;letter-spacing:.16em;color:#a4889a;position:relative;z-index:1;animation:scmIn .45s .04s cubic-bezier(.2,.9,.3,1.3) both}
.scm-main{font-size:18px;font-weight:700;letter-spacing:.04em;line-height:1.15;color:#762c50;position:relative;z-index:1;animation:scmIn .46s .08s cubic-bezier(.2,.9,.3,1.3) both}
.scm-sub{font-size:10px;line-height:1.4;color:#7b6172;max-width:88%;position:relative;z-index:1;animation:scmIn .46s .12s cubic-bezier(.2,.9,.3,1.3) both}
.scm-bonus{position:relative;z-index:1;margin-top:2px;padding:2px 9px;border-radius:999px;background:rgba(255,255,255,.86);border:1px solid rgba(166,63,104,.18);color:#9d5a78;font-size:10px;font-weight:700;letter-spacing:.04em;animation:scmIn .46s .16s cubic-bezier(.2,.9,.3,1.3) both}
.tier-rare .scm-icon,.tier-rare .scm-main{color:#6d3bb0}
.tier-rare .scm-bonus{color:#6d3bb0;border-color:rgba(109,59,176,.25)}
.tier-epic .scm-icon,.tier-epic .scm-main{color:#a56a12}
.tier-epic .scm-icon{border-color:rgba(190,130,30,.35);box-shadow:0 0 12px rgba(255,190,80,.45)}
.tier-epic .scm-bonus{color:#a56a12;border-color:rgba(165,106,18,.28)}
.tier-legend .scm-icon,.tier-legend .scm-main{color:#b13b2f}
.tier-legend .scm-icon{box-shadow:0 0 16px rgba(255,110,80,.5)}
.tier-legend .scm-bonus{color:#b13b2f;border-color:rgba(177,59,47,.25)}
@keyframes scmIn{from{opacity:0;transform:translateY(6px) scale(.92)}to{opacity:1;transform:none}}
.scm-window canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.scm-top{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;user-select:none;z-index:5}
.scm-sweep{position:absolute;inset:0;z-index:6;pointer-events:none;opacity:0;border-radius:14px;background:linear-gradient(105deg,transparent 30%,rgba(255,255,255,.12) 42%,rgba(255,255,255,.72) 50%,rgba(255,255,255,.12) 58%,transparent 70%);background-size:260% 100%;background-position:130% 0}
.scm-sweep.run{animation:scmSweep .82s cubic-bezier(.35,.05,.2,1) forwards}
@keyframes scmSweep{0%{opacity:0;background-position:130% 0}12%{opacity:1}82%{opacity:1}100%{opacity:0;background-position:-130% 0}}
.scm-scrap{position:absolute;width:3px;height:3px;border-radius:50%;background:linear-gradient(140deg,#fff,#c4b9c8);pointer-events:none;z-index:4;animation:scmScrap .62s cubic-bezier(.15,.6,.3,1) forwards}
@keyframes scmScrap{to{transform:translate(var(--dx),var(--dy)) scale(.4);opacity:0}}
.scm-reveal{position:absolute;left:50%;bottom:3.5%;transform:translateX(-50%);z-index:8;border:0;background:none;padding:0;cursor:pointer;width:31%;transition:transform .2s cubic-bezier(.2,.9,.3,1.2),filter .2s,opacity .35s}
.scm-reveal:hover{transform:translateX(-50%) translateY(-2px) scale(1.04);filter:brightness(1.08) drop-shadow(0 5px 12px rgba(26,88,190,.32))}
.scm-reveal:active{transform:translateX(-50%) scale(.96)}
.scm-reveal.busy{opacity:.65;cursor:progress;filter:grayscale(.4)}
.scm-reveal img{width:100%;height:auto;display:block}
/* 上移到卡片底部留白的中段，别贴着卡片下沿 */
.scm-used{position:absolute;left:50%;bottom:8.5%;transform:translateX(-50%);z-index:8;font-size:11px;font-weight:600;color:#8b5b74;letter-spacing:.06em}
.scm-confetti{position:fixed;inset:0;pointer-events:none;z-index:10000;overflow:hidden}.scm-confetti .ui-svg{position:absolute;top:-20px;width:7px;height:13px;border-radius:2px;animation:scmFall 2.6s ease-in forwards}
@keyframes scmFall{to{transform:translateY(105vh) rotate(720deg);opacity:.1}}
@media (max-width:480px){
  .scm-panel{width:94vw}
  .scm-close{right:0;top:-40px}
}
</style>
