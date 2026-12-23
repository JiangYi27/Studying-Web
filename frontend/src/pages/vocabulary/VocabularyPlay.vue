<template>
  <!-- 新背单词卡片（2026-11-28 由静态原型 v7 移植）
       逻辑口径：
         认识 / 模糊→想起来了 / —— 都算「过」
         模糊→没想起来 / 不认识 —— 都算「没过」，本轮走完后单独再来一轮
       所有词都轮完且没有「没过」的，才算这次会话结束。 -->
  <div class="vp">
    <div class="vp-card" :class="{ flipped: phase === 'back' && !isDone, done: isDone }">
      <!-- ============ 正面 ============ -->
      <section class="vp-face front" v-show="!isDone">
        <header class="vp-head">
          <div class="vp-stats">
            <div class="vp-stat"><b>{{ totalCount }}</b><span>{{ mode === 'review' ? '本轮复习' : '今日要背' }}</span></div>
            <div class="vp-stat"><b>{{ finishedCount }}</b><span>{{ mode === 'review' ? '已复习' : '已背' }}</span></div>
          </div>
          <div class="vp-corner">
            <button class="vp-icon" title="回到上一个" :disabled="idx === 0 && roundNo === 0" @click="prevWord">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
            </button>
            <button class="vp-icon" :class="{ on: isFav }" title="收藏" @click="$emit('toggle-fav', cur.id)">
              <svg viewBox="0 0 24 24" width="15" height="15" :fill="isFav ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v16l-7-4.6-7 4.6V5a1.5 1.5 0 0 1 1.5-1.5z"/></svg>
            </button>
            <button class="vp-icon" :class="{ ok: isKnown }" title="我已经会了，不再出现在学习队列" @click="markKnown">
              <svg viewBox="0 0 24 24" width="15" height="15" :fill="isKnown ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.4 12.2l2.5 2.4 4.6-4.8" :stroke="isKnown ? '#fff' : 'currentColor'"/></svg>
            </button>
          </div>
        </header>

        <div class="vp-stage">
          <div class="vp-word" :style="{ fontSize: wordSize }">{{ cur.word }}</div>
          <div class="vp-ph">
            <button class="vp-spk" title="发音" @click="speak">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/></svg>
            </button>
            <span>/{{ cur.phonetic }}/</span>
          </div>
          <transition name="vp-fade">
            <div class="vp-ex" v-if="phase === 'example' && cur.example">
              <p class="en" v-html="highlight(cur.example)"></p>
            </div>
          </transition>
        </div>

        <footer class="vp-foot">
          <div class="vp-acts" v-if="phase === 'front'">
            <button class="vp-btn ghost" @click="answer('unknown')">不认识</button>
            <button class="vp-btn amber" @click="answer('vague')">模糊</button>
            <button class="vp-btn primary" @click="answer('known')">认识</button>
          </div>
          <div class="vp-acts" v-else-if="phase === 'example'">
            <button class="vp-btn ghost" @click="answer('norecall')">没想起来</button>
            <button class="vp-btn primary" @click="answer('recall')">想起来了</button>
          </div>
          <div class="vp-acts" v-else>
            <button class="vp-btn primary" @click="nextWord">下一个</button>
          </div>
        </footer>
      </section>

      <!-- ============ 释义面 ============ -->
      <section class="vp-face back">
        <div class="vp-back-col">
          <div class="vp-back-head">
            <b>{{ cur.word }}</b>
            <button class="vp-spk sm" title="发音" @click="speak">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M19 6.5a8 8 0 0 1 0 11"/></svg>
            </button>
            <span class="ph">/{{ cur.phonetic }}/</span>
          </div>
          <div class="vp-defs">
            <div class="def" v-for="(d, i) in defs" :key="i">
              <em>{{ d.pos }}</em>{{ d.def }}
            </div>
          </div>
          <div class="vp-example" v-if="cur.example">
            <p class="en" v-html="highlight(cur.example)"></p>
            <p class="cn" v-if="cur.exampleCn">{{ cur.exampleCn }}</p>
          </div>
          <div class="vp-phrases" v-if="phrases.length">
            <p v-for="(p, i) in phrases" :key="i">{{ p.phrase }}<span v-if="p.meaning">{{ p.meaning }}</span></p>
          </div>
        </div>
        <footer class="vp-foot">
          <button class="vp-btn primary" @click="nextWord">下一个</button>
        </footer>
      </section>

      <!-- ============ 结算 ============ -->
      <section class="vp-face done" v-show="isDone">
        <div class="vp-done">
          <div class="done-top">
            <h2>{{ mode === 'review' ? '今天复习过的词' : '今天背过的词' }}</h2>
            <span>共 {{ totalCount }} 个 · 认识 {{ finalTally.ok }} · 不认识 {{ finalTally.bad }}</span>
          </div>
          <div class="wl">
            <div class="wl-row" v-for="(w, i) in doneList" :key="i">
              <button class="wl-fav" :class="{ on: favSet.has(w.id) }" @click="toggleFav(w.id)">
                <svg viewBox="0 0 24 24" width="14" height="14" :fill="favSet.has(w.id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v16l-7-4.6-7 4.6V5a1.5 1.5 0 0 1 1.5-1.5z"/></svg>
              </button>
              <div class="wl-w"><b>{{ w.word }}</b><span>/{{ w.phonetic }}/</span></div>
              <div class="wl-d">{{ w.definition }}</div>
              <span class="wl-tag" :class="w.state">{{ stateLabel[w.state] }}</span>
            </div>
          </div>
          <div class="done-foot">
            <button v-if="mode !== 'review'" class="vp-btn ghost" @click="$emit('review')">去复习昨天的词</button>
            <button class="vp-btn primary" @click="$emit('more')">{{ mode === 'review' ? '学今天的词' : '继续学新词' }}</button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script>
export default {
  name: 'VocabularyPlay',
  props: {
    words: { type: Array, default: () => [] },
    mode: { type: String, default: 'today' }, // today | review
    favIds: { type: Array, default: () => [] },
  },
  emits: ['grade', 'done', 'toggle-fav', 'exit', 'restart', 'more', 'review'],
  data() {
    return {
      queue: [],
      idx: 0,
      roundNo: 0,
      phase: 'front',
      failed: [],
      stateById: {},
      tally: { ok: 0, mid: 0, bad: 0 },
      doneWords: [],
      isDone: false,
      stateLabel: { ok: '认识', mid: '有点模糊', bad: '不认识' },
    };
  },
  computed: {
    finalTally() {
      const t = { ok: 0, mid: 0, bad: 0 };
      this.doneWords.forEach((w) => {
        const st = this.stateById[w.id] || 'ok';
        if (t[st] === undefined) st = 'ok';
        t[st] += 1;
      });
      return t;
    },
    cur() {
      return this.queue[this.idx] || this.words[0] || { word: '', phonetic: '', definition: '', allTrans: [], example: '', exampleCn: '', phrases: [] };
    },
    totalCount() {
      return this.words.length;
    },
    finishedCount() {
      // 「已背」= 这次会话里碰过的不同单词数（跨轮不重复计）
      return this.doneWords.length;
    },
    isFav() {
      return this.favSet.has(this.cur.id);
    },
    isKnown() {
      return this.stateById[this.cur.id] === 'ok';
    },
    favSet() {
      return new Set(this.favIds || []);
    },
    defs() {
      // 词书里同一词性/释义会重复出现，不去重会占满 3 个展示位把不同义项挤掉
      const seen = new Set();
      const all = (this.cur.allTrans || []).filter((d) => {
        if (!d || !d.def) return false;
        const key = ((d.pos || '') + '|' + String(d.def).trim()).toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return (all.length ? all : [{ pos: '', def: this.cur.definition || '' }]).slice(0, 3);
    },
    phrases() {
      return (this.cur.phrases || []).slice(0, 3);
    },
    wordSize() {
      const n = (this.cur.word || '').length;
      // 与 vocab-preview.html 完全一致的阶梯（不要各调各的，否则两边永远对不上）
      if (n <= 3) return '118px';
      if (n <= 5) return '110px';
      if (n <= 7) return '102px';
      if (n <= 9) return '94px';
      if (n <= 12) return '86px';
      return '78px';
    },
    doneList() {
      return this.doneWords.map((w) => ({ ...w, state: this.stateById[w.id] || 'ok' }));
    },
  },
  watch: {
    words: {
      immediate: true,
      handler(list) {
        this.reset(list);
      },
    },
  },
  methods: {
    reset(list) {
      this.queue = (list || []).slice();
      this.idx = 0;
      this.roundNo = 0;
      this.phase = 'front';
      this.failed = [];
      this.stateById = {};
      this.tally = { ok: 0, mid: 0, bad: 0 };
      this.doneWords = [];
      this.isDone = this.queue.length === 0;
    },
    highlight(text) {
      const w = this.cur.word;
      if (!w || !text) return text || '';
      const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return String(text).replace(new RegExp('\\b(' + esc + '\\w*)\\b', 'gi'), '<em>$1</em>');
    },
    speak() {
      if (!('speechSynthesis' in window) || !this.cur.word) return;
      const u = new SpeechSynthesisUtterance(this.cur.word);
      u.lang = 'en-US';
      u.rate = 0.9;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    },
    toggleFav(id) {
      this.$emit('toggle-fav', id);
    },
    markKnown() {
      const w = this.cur;
      if (!w.id) return;
      this.stateById = { ...this.stateById, [w.id]: 'ok' };
      // 必须和正式判题走同一条写库路径：否则父组件不知道这个词"会了"，
      // 下次打开又会当成新词出现；之前答错进 failed 的词也要移出，否则会在下一轮被捞回来。
      this.failed = this.failed.filter((x) => x !== w.id);
      if (!this.doneWords.some((x) => x.id === w.id)) this.doneWords.push(w);
      this.$emit('grade', { id: w.id, word: w.word, result: 'ok' });
      this.queue.splice(this.idx, 1);
      if (this.idx >= this.queue.length) this.endRound();
      else this.phase = 'front';
    },
    answer(kind) {
      if (kind === 'vague') {
        this.phase = 'example';
        return;
      }
      const w = this.cur;
      let result = 'ok';
      if (kind === 'unknown' || kind === 'norecall') result = 'bad';
      else if (kind === 'recall') result = 'ok';

      this.stateById = { ...this.stateById, [w.id]: result };
      this.tally[result === 'ok' ? 'ok' : 'bad'] += 1;
      if (this.failed.indexOf(w.id) < 0 && result !== 'ok') this.failed.push(w.id);
      if (result === 'ok') this.failed = this.failed.filter((x) => x !== w.id);
      if (!this.doneWords.some((x) => x.id === w.id)) this.doneWords.push(w);

      this.$emit('grade', { id: w.id, word: w.word, result });
      this.phase = 'back';
    },
    nextWord() {
      this.idx += 1;
      if (this.idx >= this.queue.length) this.endRound();
      else this.phase = 'front';
    },
    endRound() {
      if (this.failed.length) {
        const byId = {};
        this.queue.concat(this.doneWords).forEach((w) => { byId[w.id] = w; });
        const again = [];
        this.failed.forEach((id) => { if (byId[id]) again.push(byId[id]); });
        this.queue = this.shuffle(again);
        this.failed = [];
        this.idx = 0;
        this.roundNo += 1;
        this.phase = 'front';
        return;
      }
      this.isDone = true;
      this.phase = 'back';
      // 用按"每个词最终状态"重算的 finalTally，而不是跨轮累加的 tally：
      // 同一个词第一轮答错、第二轮答对，tally 会记 2 次，ok+bad 反而超过总词数。
      const t = this.finalTally;
      this.$emit('done', {
        total: this.totalCount,
        ok: t.ok,
        mid: t.mid,
        bad: t.bad,
        words: this.doneWords,
      });
    },
    prevWord() {
      if (this.phase === 'back') {
        this.phase = 'front';
        return;
      }
      if (this.idx > 0) {
        this.idx -= 1;
        this.phase = 'front';
      }
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  },
};
</script>

<style scoped>
.vp {
  flex: 1;
  min-height: 0;
  display: flex;
  /* 与原型一致的字形渲染：Windows 上默认次像素抗锯齿会让衬线体显得更粗 */
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
/* 站点的全局 p 有外边距，卡片里全是 p 包裹的例句/短语，会撑出莫名其妙的行距 */
.vp p {
  margin: 0;
}
/* 站点的全局 p 有外边距，卡片里全是 p 包裹的例句/短语，会撑出莫名其妙的行距 */
.vp p {
  margin: 0;
}
.vp-card {
  position: relative;
  flex: 1;
  min-height: 0;
  border-radius: 30px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid #fff;
  box-shadow: 0 26px 60px -22px rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(30px);
  -webkit-backdrop-filter: blur(30px);
  overflow: hidden;
}
.vp-face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  padding: 26px 30px 20px;
  transition: opacity 0.4s cubic-bezier(0.4, 0, 0.2, 1), transform 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.vp-face.front {
  opacity: 1;
  transform: none;
  z-index: 2;
}
.vp-face.back {
  opacity: 0;
  transform: translateY(20px) scale(0.98);
  pointer-events: none;
  z-index: 1;
}
.vp-card.flipped .vp-face.front {
  opacity: 0;
  transform: translateY(-20px) scale(0.98);
  pointer-events: none;
  z-index: 1;
}
.vp-card.flipped .vp-face.back {
  opacity: 1;
  transform: none;
  pointer-events: auto;
  z-index: 2;
}

.vp-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex: none;
}
.vp-stats {
  display: flex;
  gap: 24px;
}
.vp-stat {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.vp-stat b {
  font-size: 23px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: #1b2130;
}
.vp-stat span {
  font-size: 11.5px;
  font-weight: 600;
  color: #98a2b3;
}
.vp-corner {
  display: flex;
  gap: 7px;
}
.vp-icon {
  padding: 0;
  width: 33px;
  height: 33px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid rgba(20, 30, 50, 0.08);
  display: grid;
  place-items: center;
  color: #8b96a8;
  font-size: 12px;
  transition: transform 0.18s cubic-bezier(0.4, 0, 0.2, 1), color 0.18s, background 0.18s;
}
.vp-icon:hover {
  transform: translateY(-2px);
  color: #5b6675;
}
.vp-icon:disabled {
  opacity: 0.35;
  cursor: default;
  transform: none;
}
.vp-icon.on {
  color: #e0a11c;
  background: #fff8e8;
  border-color: #f4e3bd;
}
.vp-icon.ok {
  color: #2fa36b;
  background: #f1faf5;
  border-color: #d7efe2;
}

.vp-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 14px;
}
.vp-word {
  /* 用户选定：Cambria（系统自带衬线，数字媒体下比 Times 更清晰） */
  font-family: Cambria, Georgia, 'Times New Roman', serif;
  font-weight: 400;
  font-synthesis: none;
  line-height: 1;
  letter-spacing: -0.01em;
  color: #1b2130;
  max-width: 100%;
  word-break: break-word;
}
.vp-ph {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 17px;
  color: #5b6675;
}
.vp-spk {
  /* 站点没有全局 button reset，不写这条会带浏览器默认的 2px 外框（原型里没有） */
  border: 0;
  padding: 0;
  width: 29px;
  height: 29px;
  border-radius: 50%;
  background: rgba(59, 110, 246, 0.1);
  color: #3b6ef6;
  display: grid;
  place-items: center;
  font-size: 12px;
  transition: background 0.18s, transform 0.18s;
}
.vp-spk:hover {
  background: rgba(59, 110, 246, 0.2);
  transform: scale(1.06);
}
.vp-spk.sm {
  width: 26px;
  height: 26px;
}
.vp-ex {
  margin-top: 6px;
  width: min(560px, 100%);
  background: rgba(20, 30, 50, 0.035);
  border-radius: 14px;
  padding: 15px 20px;
  text-align: left;
}
.vp-ex .en {
  font-size: 17px;
  line-height: 1.65;
  color: #1b2130;
  font-weight: 500;
}
.vp-ex .en :deep(em) {
  font-style: normal;
  color: #3b6ef6;
  font-weight: 700;
  background: linear-gradient(transparent 62%, rgba(59, 110, 246, 0.18) 62%);
}

.vp-foot {
  flex: none;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding-top: 14px;
}
.vp-acts {
  display: flex;
  gap: 8px;
}
.vp-btn {
  height: 38px;
  min-width: 96px;
  padding: 0 18px;
  border-radius: 11px;
  font-size: 13.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  cursor: pointer;
  transition: transform 0.16s, background 0.18s, border-color 0.18s, box-shadow 0.18s;
}
.vp-btn:hover {
  transform: translateY(-1px);
}
.vp-btn:active {
  transform: translateY(1px);
}
.vp-btn.ghost {
  background: #fff;
  border: 1px solid rgba(20, 30, 50, 0.08);
  color: #4a5568;
}
.vp-btn.ghost:hover {
  background: #fbfcfd;
  border-color: rgba(20, 30, 50, 0.16);
}
.vp-btn.amber {
  background: #fbf1e0;
  color: #8a5a12;
  border: 1px solid #eeddc2;
}
.vp-btn.amber:hover {
  background: #f8e9d4;
}
.vp-btn.primary {
  background: #3b6ef6;
  color: #fff;
  box-shadow: 0 10px 20px -14px rgba(59, 110, 246, 0.95);
}
.vp-btn.primary:hover {
  background: #2b58d4;
}

/* 背面 */
.vp-back-col {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  width: min(660px, 90%);
  margin: 0 auto;
  position: relative;
  left: -26px;
  padding-top: 92px;
  overflow: auto;
  scrollbar-width: none;
}
.vp-back-col::-webkit-scrollbar {
  display: none;
}
.vp-back-head {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: none;
}
.vp-back-head b {
  font-family: Cambria, Georgia, 'Times New Roman', serif;
  font-weight: 400;
  font-size: 40px;
  letter-spacing: 0.2px;
  line-height: 1;
  color: #1b2130;
}
.vp-back-head .ph {
  font-size: 15px;
  color: #98a2b3;
}
.vp-defs {
  margin-top: 14px;
  width: 100%;
  background: #f7f9fc;
  border: 1px solid rgba(20, 30, 50, 0.06);
  border-radius: 15px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.def {
  font-size: 20px;
  font-weight: 600;
  line-height: 1.55;
  color: #1b2130;
}
.def em {
  font-style: normal;
  font-size: 11.5px;
  font-weight: 700;
  color: #8b96a8;
  background: rgba(20, 30, 50, 0.05);
  border-radius: 5px;
  padding: 1px 5px;
  margin-right: 7px;
}
.vp-example {
  margin-top: 12px;
  width: 100%;
  background: rgba(20, 30, 50, 0.028);
  border-left: 2px solid rgba(59, 110, 246, 0.32);
  border-radius: 0 12px 12px 0;
  padding: 14px 18px 14px 16px;
}
.vp-example .en {
  font-size: 17px;
  line-height: 1.65;
  color: #5b6675;
  font-weight: 500;
}
.vp-example .en :deep(em) {
  font-style: normal;
  color: #1b2130;
  font-weight: 700;
  background: linear-gradient(transparent 62%, rgba(59, 110, 246, 0.18) 62%);
}
.vp-example .cn {
  margin-top: 4px;
  font-size: 13.5px;
  color: #98a2b3;
}
.vp-phrases {
  margin-top: 12px;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.vp-phrases p {
  font-size: 15px;
  line-height: 1.5;
  font-weight: 600;
  color: #5b6675;
  display: flex;
  gap: 8px;
  align-items: baseline;
}
.vp-phrases p::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(20, 30, 50, 0.24);
  flex: none;
  transform: translateY(-2px);
}
.vp-phrases p span {
  font-size: 13px;
  color: #98a2b3;
  font-weight: 500;
}

/* 结算 */
.vp-face.done {
  opacity: 0;
  transform: translateY(20px) scale(0.98);
  pointer-events: none;
  z-index: 3;
}
.vp-card.done .vp-face.front {
  opacity: 0;
  pointer-events: none;
}
.vp-card.done .vp-face.done {
  opacity: 1;
  transform: none;
  pointer-events: auto;
}
.vp-done {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.done-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 2px 12px;
  border-bottom: 1px solid rgba(20, 30, 50, 0.08);
}
.done-top h2 {
  font-size: 17px;
  font-weight: 700;
  color: #1b2130;
}
.done-top span {
  font-size: 12px;
  color: #98a2b3;
  font-weight: 600;
}
.wl {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin-top: 4px;
}
.wl-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 2px;
  border-bottom: 1px solid rgba(20, 30, 50, 0.05);
}
.wl-fav {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  flex: none;
  display: grid;
  place-items: center;
  color: #aab4c2;
  font-size: 12px;
  border: 0;
  background: none;
  cursor: pointer;
}
.wl-fav.on {
  color: #e0a11c;
  background: #fff8e8;
}
.wl-w {
  width: 212px;
  flex: none;
  display: flex;
  align-items: baseline;
  gap: 16px;
  min-width: 0;
}
.wl-w b {
  font-family: Cambria, Georgia, 'Times New Roman', serif;
  font-weight: 400;
  font-size: 19px;
  letter-spacing: 0.2px;
  color: #1b2130;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wl-w span {
  font-size: 11.5px;
  color: #98a2b3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wl-d {
  flex: 1;
  min-width: 0;
  padding-left: 26px;
  font-size: 13px;
  color: #5b6675;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wl-tag {
  flex: none;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 999px;
}
.wl-tag.ok {
  color: #1f7a52;
  background: #e9f6ee;
}
.wl-tag.mid {
  color: #8a5a12;
  background: #fbf0dc;
}
.wl-tag.bad {
  color: #b44a4a;
  background: #fbeeee;
}
.done-foot {
  flex: none;
  display: flex;
  justify-content: center;
  gap: 8px;
  padding-top: 14px;
}

.vp-fade-enter-active,
.vp-fade-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.vp-fade-enter-from,
.vp-fade-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
