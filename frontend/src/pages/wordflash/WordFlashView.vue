<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 一分钟单词 —— 「词缀串词」短片式记忆
 *
 * 为什么这么设计（2026-12-01，用户实测反馈）：
 *   用户看了一段视频，一分钟记住 doglike/catlike/… 六个词，几天不忘。
 *   拆解后发现起作用的是三件事：一个共同后缀、每个词一个画面、跟着节奏走一遍。
 *   所以这里不是「卡片翻页」，而是**一条 48 秒的时间轴**：
 *     片头（后缀亮起）→ 每词 6 秒（拆解 + 中文 + 画面）→ 片尾（整族回看）。
 *
 * ⛔ 时钟只用 rAF 累加，不要用 setTimeout 串场次：
 *    暂停、跳词、倍速一旦参与，setTimeout 链就会和画面脱节（踩过）。
 *    CSS 动画只负责「入场」，时间轴由 elapsed 决定当前该演到哪一幕。
 */
import { ref, computed, watch, onBeforeUnmount, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { FAMILIES, PER_WORD, INTRO, OUTRO, totalSeconds, splitCn } from './wordflash-data.js';
import { DUR, GAP, INTRO_TAIL, TAIL } from './wordflash-audio.js';
import './wordflash.css';

const router = useRouter();

/* 列表页的返回（2026-12-02 小江）：以前只有播放页有返回，从首页点进来后列表页没有任何退路，
   手机上只能靠浏览器返回键。
   ⚠️ 不用 `history.length > 1` 判据：直接从收藏/分享打开本页时，length 也 ≥ 2（浏览器算上了
      空白页），back() 会退到 about:blank。改用 Vue Router 写在 history.state 里的 position：
      站内第一次导航 position=0，从别的页进来则 >0 —— 只有真的有上一页才 back。 */
function goBack() {
  const st = window.history.state;
  if (st && typeof st.position === 'number' && st.position > 0) router.back();
  else router.push('/home');
}

const families = FAMILIES;

const playing = ref(false);
const fam = ref(null);
const elapsed = ref(0);
const isPaused = ref(false);
const soundOn = ref(true);
const tok = ref(0);            // 改变即强制重建当前幕，用于「重播这一词 / 拖进度」
const seenMap = ref(readSeen());

/* ===== 时间轴：按配音的实际长度排 =====
 * 以前是固定「片头 4.5s + 每词 6s + 片尾 7s」，有配音之后不行了：
 * 有的词念 6.2 秒、有的念 7 秒，固定时长要么把话切断，要么让画面干等。
 * 现在每段占屏 = 该段 mp3 的实际时长 + 一点呼吸，用累积起点定位当前在第几幕。
 *
 * ⛔ 音频缺失时（未部署/网络断）退回固定节奏，绝不能因为没声音就演不出来。
 */
const segDur = computed(() => {
  const f = fam.value;
  if (!f) return [INTRO, OUTRO];
  const d = DUR[f.id];
  if (!d || !Array.isArray(d.words) || d.words.length !== f.words.length) {
    return [INTRO, ...f.words.map(() => PER_WORD), OUTRO];
  }
  return [d.intro + INTRO_TAIL, ...d.words.map((x) => x + GAP), d.outro + TAIL];
});
/** starts[0]=0，starts[1]=第一词开始，…，starts[n+1]=片尾开始，starts[n+2]=结束 */
const starts = computed(() => {
  const out = [0];
  for (const d of segDur.value) out.push(out[out.length - 1] + d);
  return out;
});

const total = computed(() => Math.round(starts.value[starts.value.length - 1] * 10) / 10);
const phase = computed(() => {
  if (!fam.value) return 'idle';
  const s = starts.value;
  if (elapsed.value < s[1]) return 'intro';
  if (elapsed.value < s[s.length - 2]) return 'word';
  return 'outro';
});
const wordIndex = computed(() => {
  if (phase.value !== 'word' || !fam.value) return -1;
  const s = starts.value;
  for (let i = fam.value.words.length; i >= 1; i--) {
    if (elapsed.value >= s[i]) return i - 1;
  }
  return 0;
});
const cur = computed(() => (fam.value && wordIndex.value >= 0 ? fam.value.words[wordIndex.value] : null));
const cnParts = computed(() => (cur.value ? splitCn(cur.value.cn) : []));
const progress = computed(() => (total.value ? Math.min(1, elapsed.value / total.value) : 0));

// 词形拆解：后缀族高亮尾巴，前缀族高亮开头（hi = 词缀部分，lo = 词根部分）
const isPrefix = (affix) => String(affix).endsWith('-');
function termParts(word, root, affix) {
  const w = String(word);
  const r = String(root);
  if (isPrefix(affix)) {
    // ⛔ 不能用 w.length - r.length 算前缀长度：
    //    underdeveloped(14) - develop(7) = 7 → 切出 "underde"，
    //    词根部分变成 "veloped"，整个词显示成 velopedunderde（踩过）。
    //    必须定位词根在词里的实际位置。
    const i = w.indexOf(r);
    if (i > 0) return { hi: w.slice(0, i), lo: w.slice(i) };
    return { hi: '', lo: w };
  }
  const hi = w.slice(r.length);                     // -like / -free / -less
  return { hi, lo: w.slice(0, r.length) };
}
const term = computed(() => {
  if (!cur.value) return [];
  const { hi, lo } = termParts(cur.value.w, cur.value.root, fam.value.affix);
  // 前缀族（out- / under- / tele-）高亮段在前，后缀族（-like / -free）在后。
  // 直接拼 lo+hi 会把 underdeveloped 显示成 developedunder。
  return isPrefix(fam.value.affix)
    ? [{ t: hi, hi: true }, { t: lo, hi: false }]
    : [{ t: lo, hi: false }, { t: hi, hi: true }];
});

// 片尾网格列数：按词数选最不「缺角」的排法（8 词 4 列、6 词 3 列、5 词 5 列）
const recapCols = computed(() => {
  const n = fam.value ? fam.value.words.length : 4;
  if (n <= 5) return n;
  if (n === 6) return 3;
  return 4;
});

function fmt(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
/** 列表卡片上的时长：有配音就按旁白实际长度算，别报一个跟播放对不上的数字 */
function famSeconds(f) {
  const d = DUR[f.id];
  if (!d || !Array.isArray(d.words) || d.words.length !== f.words.length) return Math.round(totalSeconds(f));
  const words = d.words.reduce((a, b) => a + b + GAP, 0);
  return Math.round(d.intro + INTRO_TAIL + words + d.outro + TAIL);
}

// ===== 时钟 =====
let raf = 0;
let lastTs = 0;
function tick(ts) {
  if (!playing.value || isPaused.value) return;
  if (!lastTs) lastTs = ts;
  const dt = (ts - lastTs) / 1000;
  lastTs = ts;
  const next = elapsed.value + dt;
  if (next >= total.value) {
    elapsed.value = total.value;
    finish();
    return;
  }
  elapsed.value = next;
  raf = requestAnimationFrame(tick);
}
function startLoop() {
  lastTs = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}
function stopLoop() {
  cancelAnimationFrame(raf);
  raf = 0;
  lastTs = 0;
}

// ===== 配音（服务端预生成 mp3，按时间轴播放）=====
/* 为什么不用浏览器 speechSynthesis 当主力（2026-12-01）：
 *   · 音色取决于设备，有些机器根本没有中文语音包 → 一句话都不出；
 *   · 中文音色念 -like / -proof 这类夹生词口音重，而单词发音是这个功能的命。
 *   所以配音用神经语音在服务端预生成（英文段美音、中文段中文女声，字节级拼接），
 *   前端只负责「到哪一幕就放哪一段」。
 * ⛔ 必须留回退：mp3 没部署上 / 网络断，仍要能听见内容，不能整片静音。 */
const AUDIO_BASE = '/audio/wordflash/';
const pool = new Map();       // `${族id}:${段key}` -> HTMLAudioElement
const broken = new Set();     // 加载失败的族 → 整族改用浏览器朗读

function segKeyOf() {
  if (!fam.value) return '';
  if (phase.value === 'intro') return 'intro';
  if (phase.value === 'outro') return 'outro';
  return 'w' + wordIndex.value;
}
function urlOf(key) {
  const file = key === 'intro' || key === 'outro' ? `${key}.mp3` : `${key.slice(1)}.mp3`;
  return `${AUDIO_BASE}${fam.value.id}/${file}`;
}
function elFor(key) {
  if (!fam.value || broken.has(fam.value.id)) return null;
  const k = `${fam.value.id}:${key}`;
  let a = pool.get(k);
  if (!a) {
    try { a = new Audio(); } catch (_) { return null; }
    a.preload = 'auto';
    a.src = urlOf(key);
    // 少一个文件就整族降级：半配音（有的词有人念、有的词没声）比没配音更出戏
    a.addEventListener('error', () => { broken.add(fam.value.id); stopAudio(); });
    pool.set(k, a);
  }
  return a;
}
function nextSegKey() {
  if (!fam.value) return '';
  const n = fam.value.words.length;
  if (phase.value === 'intro') return 'w0';
  if (phase.value === 'word') return wordIndex.value + 1 < n ? `w${wordIndex.value + 1}` : 'outro';
  return '';
}
function stopAudio() {
  pool.forEach((a) => { try { a.pause(); } catch (_) { /* noop */ } });
}
/** 当前在第几段：0=片头，1..n=第 n 个词，n+1=片尾 */
function segIndex() {
  if (!fam.value) return 0;
  if (phase.value === 'intro') return 0;
  if (phase.value === 'outro') return fam.value.words.length + 1;
  return wordIndex.value + 1;
}
let lastSig = '';            // 当前已开播的「族:段:重建号」，用来吃掉重复的播放请求
function playSeg(force = false) {
  if (!playing.value || isPaused.value || !soundOn.value || !fam.value) { stopAudio(); return; }
  const key = segKeyOf();
  const sig = `${fam.value.id}:${key}:${tok.value}`;
  if (!force && sig === lastSig) return;   // 同一段不重头播（否则片头会读两遍）
  lastSig = sig;
  stopAudio();
  const a = elFor(key);
  if (!a) { speakFallback(); return; }      // 整族都没有 mp3 → 浏览器朗读顶上
  // ⛔ 不能一律 currentTime = 0：暂停后继续 / 静音后开声，画面已经从段中间往后走了，
  //    声音从头开始就会和画面对不上（踩过：继续播放时片头旁白重念一遍）。
  const off = Math.max(0, elapsed.value - starts.value[segIndex()]);
  try { a.currentTime = off; } catch (_) { /* 元数据还没到，忽略 */ }
  const p = a.play();
  if (p && p.catch) p.catch(() => { /* 自动播放被拦：不打断画面 */ });
  const nx = nextSegKey();
  if (nx) elFor(nx);                        // 预热下一段，切词时不空白
}

// ===== 回退朗读（浏览器自带语音）=====
function speak(text) {
  if (!soundOn.value || !text || typeof window === 'undefined') return;
  const synth = window.speechSynthesis;
  if (!synth) return;
  try {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = 1.02;
    synth.speak(u);
  } catch (_) { /* 不支持就静音，不打断播放 */ }
}
function speakFallback() {
  if (!fam.value) return;
  if (phase.value === 'word' && cur.value) {
    const w = cur.value;
    speak(`${w.w.replace(/-/g, ' ')}。${String(w.cn).replace('；', '，')}。${w.hook}。`);
  } else if (phase.value === 'intro') {
    speak(`后缀 ${fam.value.affix.replace(/-/g, '')}，${fam.value.affixCn}。这一组 ${fam.value.words.length} 个词。`);
  } else if (phase.value === 'outro') {
    speak(`这一族 ${fam.value.words.length} 个词，全部拿下。`);
  }
}
function stopSpeak() {
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (_) { /* noop */ }
}
function toggleSound() {
  soundOn.value = !soundOn.value;
  if (!soundOn.value) { stopAudio(); stopSpeak(); }
  else playSeg(true);
}

// ===== 播放控制 =====
function playFamily(f) {
  fam.value = f;
  playing.value = true;
  elapsed.value = 0;
  isPaused.value = false;
  broken.delete(f.id);
  stopAudio();
  pool.clear();                 // 换族就丢掉上一族的音频元素，别攒内存
  lastSig = '';
  tok.value++;
  document.documentElement.classList.add('wf-lock');
  // 让手机返回键先回到列表，而不是直接退出整个模块
  try { history.pushState({ wordflash: f.id }, ''); } catch (_) { /* 无所谓 */ }
  // 片头旁白从第 0 秒就进；这里必须在点击的同步栈里发 play()，
  // 移动端（尤其 iOS）对「手势链之外」的首次播放会直接拒绝。
  playSeg(true);
  nextTick(() => startLoop());
}
function togglePlay() {
  if (isPaused.value) {
    isPaused.value = false;
    startLoop();
    playSeg(true);              // 从当前段开头接上，画面与旁白重新对齐
  } else {
    isPaused.value = true;
    stopLoop();
    stopAudio();
    stopSpeak();
  }
}
function goWord(delta) {
  const n = fam.value.words.length;
  let seg;
  if (phase.value === 'intro') seg = 1;                                  // 片头「下一个」→ 第一词
  else if (phase.value === 'outro') seg = delta > 0 ? n + 1 : n;         // 片尾「上一个」→ 最后一词
  else seg = Math.max(1, Math.min(n, wordIndex.value + 1 + delta));
  seekToSeg(seg);
}
function seekToSeg(seg) {
  const s = starts.value;
  seekTo(s[Math.max(0, Math.min(s.length - 1, seg))]);
}
function seekTo(sec) {
  elapsed.value = Math.max(0, Math.min(total.value, sec));
  tok.value++;
  if (!isPaused.value) startLoop();
  playSeg();
}
function onSeekClick(e) {
  const box = e.currentTarget.getBoundingClientRect();
  const sec = ((e.clientX - box.left) / box.width) * total.value;
  // 吸附到最近的段起点：片头 / 第 n 词 / 片尾，不落在句子中间
  const s = starts.value;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < s.length - 1; i++) {
    const d = Math.abs(sec - s[i]);
    if (d < bestD) { bestD = d; best = i; }
  }
  seekToSeg(best);
}
function replay() {
  seekTo(0);
  isPaused.value = false;
  startLoop();
}
function finish() {
  stopLoop();
  isPaused.value = false;
  markSeen(fam.value.id);
  stopAudio();
  stopSpeak();
}
function close() {
  if (history.state && history.state.wordflash) {
    history.back();
    return;      // 交给 popstate 收尾，保证历史栈一致
  }
  leaveStage();
}
function leaveStage() {
  playing.value = false;
  isPaused.value = false;
  fam.value = null;
  elapsed.value = 0;
  stopLoop();
  stopAudio();
  stopSpeak();
  pool.clear();
  document.documentElement.classList.remove('wf-lock');
}

function onPop() {
  if (playing.value) leaveStage();
}

// 段落一变就换音轨（暂停/静音时 playSeg 自己会拦住）
watch([segKeyOf, soundOn], () => playSeg());

// ===== 已看记录 =====
const SEEN_KEY = 'cstudy:wordflash:seen';
function readSeen() {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (_) { return {}; }
}
function markSeen(id) {
  if (!id || seenMap.value[id]) return;
  seenMap.value = { ...seenMap.value, [id]: Date.now() };
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(seenMap.value)); } catch (_) { /* 无痕模式忽略 */ }
}

function randomFamily() {
  const pool = families.filter((f) => f.id !== (fam.value && fam.value.id));
  playFamily(pool[Math.floor(Math.random() * pool.length)] || families[0]);
}

// 卡片配色
function tintVars(f) {
  return { '--tint-a': f.tint[0], '--tint-b': f.tint[1] };
}
function stageStyle() {
  return fam.value ? tintVars(fam.value) : {};
}

onBeforeUnmount(() => {
  window.removeEventListener('popstate', onPop);
  stopLoop();
  stopSpeak();
  document.documentElement.classList.remove('wf-lock');
});
window.addEventListener('popstate', onPop);
</script>

<template>
  <div class="wf-page">
    <!-- ============ 列表 ============ -->
    <template v-if="!playing">
      <button class="wf-back-list" @click="goBack">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg><span>返回</span>
      </button>

      <header class="wf-head">
        <div class="wf-head-main">
          <h1>一分钟单词</h1>
          <p>一个词缀串起一串词。<b>不是背 60 个孤立的词，是记住 10 条规律。</b></p>
        </div>
        <button class="wf-random" @click="randomFamily">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-shuffle"/></svg><span>随便来一族</span>
        </button>
      </header>

      <div class="wf-grid">
        <button
          v-for="f in families"
          :key="f.id"
          class="wf-card"
          :class="{ seen: seenMap[f.id] }"
          :style="tintVars(f)"
          @click="playFamily(f)"
        >
          <span class="wf-card-top">
            <b class="wf-card-affix">{{ f.affix }}</b>
            <span class="wf-card-flag" v-if="seenMap[f.id]"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg></span>
          </span>
          <span class="wf-card-cn">{{ f.affixCn }}</span>
          <span class="wf-card-words">{{ f.words.slice(0, 4).map((w) => w.w).join(' · ') }}</span>
          <span class="wf-card-foot">
            <span>{{ f.words.length }} 词 · {{ famSeconds(f) }} 秒</span>
            <span class="wf-card-play"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-play"/></svg></span>
          </span>
        </button>
      </div>

      <p class="wf-footnote">
        每个词都有三层：<b>拆得开</b>（词根 + 词缀）、<b>说得通</b>（字面义 → 常用义）、<b>想得起</b>（一句能看见的画面）。
        看完一族的结尾，闭上眼回想一遍，比再读十遍有用。
      </p>
    </template>

    <!-- ============ 播放 ============ -->
    <Teleport v-else to="body">
    <div
      class="wf-stage"
      :class="{ 'is-paused': isPaused }"
      :style="stageStyle()"
    >
      <div class="wf-bg" aria-hidden="true">
        <span class="wf-blob wf-b1"></span>
        <span class="wf-blob wf-b2"></span>
        <span class="wf-grain"></span>
      </div>

      <header class="wf-bar">
        <button class="wf-back" @click="close">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg><span>返回</span>
        </button>
        <div class="wf-bar-title">
          <b>{{ fam.affix }}</b><span>{{ fam.affixCn }}</span>
        </div>
        <div class="wf-time">{{ fmt(elapsed) }} / {{ fmt(total) }}</div>
      </header>

      <div class="wf-screen">
        <!-- 换幕/换词时扫一道光过去，模拟剪辑的转场；key 变就重播 -->
        <span class="wf-wipe" :key="'sweep' + phase + wordIndex + '-' + tok" aria-hidden="true"></span>

        <!-- 片头 -->
        <section v-if="phase === 'intro'" :key="'intro' + tok" class="wf-intro">
          <div class="wf-affix-big">{{ fam.affix }}</div>
          <div class="wf-affix-cn">{{ fam.affixCn }}</div>
          <div class="wf-formula">{{ fam.formula }}</div>
          <p class="wf-note">{{ fam.note }}</p>
        </section>

        <!-- 一个词 -->
        <section v-else-if="phase === 'word' && cur" :key="'w' + wordIndex + '-' + tok" class="wf-word">
          <span class="wf-step">{{ wordIndex + 1 }} / {{ fam.words.length }}</span>
          <svg class="ui-svg wf-ico" aria-hidden="true"><use :href="iconHref(cur.icon)"/></svg>

          <div class="wf-term" :style="{ '--len': cur.w.length }">
            <span v-for="(p, pi) in term" :key="pi" :class="p.hi ? 'wf-term-hi' : 'wf-term-lo'">{{ p.t }}</span>
          </div>

          <div class="wf-break">
            <!-- 前缀族读作 under + develop，后缀族读作 dog + like；顺序反过来会让人读着别扭 -->
            <template v-if="isPrefix(fam.affix)">
              <span class="wf-break-a">{{ fam.affix }}<em>{{ splitCn(fam.affixCn)[0] }}</em></span>
              <span class="wf-break-plus">+</span>
              <span class="wf-break-b">{{ cur.root }}<em>{{ cur.rootCn }}</em></span>
            </template>
            <template v-else>
              <span class="wf-break-a">{{ cur.root }}<em>{{ cur.rootCn }}</em></span>
              <span class="wf-break-plus">+</span>
              <span class="wf-break-b">{{ fam.affix }}<em>{{ splitCn(fam.affixCn)[0] }}</em></span>
            </template>
          </div>

          <div class="wf-cn">
            <span class="wf-cn-lit">{{ cnParts[0] }}</span>
            <span v-if="cnParts[1]" class="wf-cn-real">{{ cnParts[1] }}</span>
          </div>

          <div class="wf-hook">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-quote-left"/></svg>
            <span>{{ cur.hook }}</span>
          </div>
        </section>

        <!-- 片尾 -->
        <section v-else-if="phase === 'outro'" :key="'outro' + tok" class="wf-outro">
          <h2>这一族，{{ fam.words.length }} 个词</h2>
          <div class="wf-recap" :style="{ '--recap-cols': recapCols }">
            <div v-for="(w, i) in fam.words" :key="w.w" class="wf-recap-item" :style="{ '--i': i }">
              <b>{{ w.w }}</b>
              <span>{{ splitCn(w.cn).join(' · ') }}</span>
            </div>
          </div>
          <p class="wf-outro-tip">闭上眼，回想——后缀是什么意思？每个词根各是什么？</p>
          <p class="wf-outro-hint">
            想不起来就再看一遍，第二遍会快得多
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-left"/></svg>
          </p>
        </section>
      </div>

      <footer class="wf-ctrl">
        <div class="wf-progress" @click="onSeekClick">
          <div class="wf-progress-fill" :style="{ width: progress * 100 + '%' }"></div>
        </div>
        <div class="wf-ctrl-row">
          <button class="wf-btn" :disabled="phase === 'intro'" title="上一个词" @click="goWord(-1)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-backward-step"/></svg>
          </button>
          <button class="wf-btn wf-play" :title="isPaused ? '继续' : '暂停'" @click="togglePlay">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(isPaused ? 'play' : 'pause')"/></svg>
          </button>
          <button class="wf-btn" :disabled="phase === 'outro'" title="下一个词" @click="goWord(1)">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-forward-step"/></svg>
          </button>

          <span class="wf-counter">{{ wordIndex >= 0 ? wordIndex + 1 : phase === 'outro' ? fam.words.length : 0 }} / {{ fam.words.length }}</span>

          <span class="wf-ctrl-gap"></span>

          <button class="wf-btn wf-ghost" :title="soundOn ? '关闭配音' : '打开配音'" @click="toggleSound">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(soundOn ? 'volume-high' : 'volume-xmark')"/></svg>
          </button>
          <button class="wf-btn wf-ghost" title="重播" @click="replay">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-left"/></svg>
          </button>
        </div>
      </footer>
    </div>
    </Teleport>
  </div>
</template>
