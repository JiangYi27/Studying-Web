<template>
  <div class="ct">
    <div class="ct-head">
      <div class="ct-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-font"/></svg> 字符与字节</div>
      <div class="ct-sub">一个字符占几个字节 —— 这就是 strlen 和「字数」对不上的原因</div>
    </div>

    <div class="ct-input">
      <input v-model="text" type="text" placeholder="输入任意文字，例如 中 A 0 😀" maxlength="40" />
      <div class="ct-quick">
        <button v-for="p in presets" :key="p" type="button" @click="text = p">{{ p }}</button>
      </div>
    </div>

    <div class="ct-sum">
      <div class="ct-sumitem">
        <b>{{ charCount }}</b>
        <span>字符数（码点）</span>
      </div>
      <div class="ct-sumitem">
        <b>{{ byteCount }}</b>
        <span>UTF-8 字节数</span>
      </div>
      <div class="ct-sumitem warn">
        <b>{{ byteCount - charCount }}</b>
        <span>差多少</span>
      </div>
      <div class="ct-verdict">
        <template v-if="byteCount === charCount">
          纯 ASCII：一个字 = 一个字节，<code>strlen</code> 和字数相等
        </template>
        <template v-else>
          混了多字节字符：<code>strlen</code> 返回 <b>{{ byteCount }}</b> 而不是 {{ charCount }} ——
          <b>它数的是字节，不是字</b>
        </template>
      </div>
    </div>

    <div class="ct-table">
      <div class="ct-tr ct-th">
        <span>字符</span><span>码点</span><span>十进制</span><span>UTF-8 字节</span><span>字节数</span>
      </div>
      <div v-for="(c, i) in rows" :key="i" class="ct-tr">
        <span class="ch">{{ c.ch }}</span>
        <span class="mono">U+{{ c.hex }}</span>
        <span class="mono">{{ c.dec }}</span>
        <span class="mono bytes">
          <em v-for="(b, j) in c.bytes" :key="j">{{ b }}</em>
        </span>
        <span class="mono" :class="{ multi: c.n > 1 }">{{ c.n }}</span>
      </div>
      <div v-if="!rows.length" class="ct-empty">上面输入文字，这里会逐字拆开</div>
    </div>

    <p class="ct-tip">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg>
      UTF-8 里 <b>ASCII 占 1 字节、中文占 3 字节、emoji 占 4 字节</b>；而 GBK 里中文只占 2 字节。
      所以 <code>char s[20]</code> 在 UTF-8 下只装得下 <b>6 个汉字</b> —— 按字节数估大小，就是缓冲区溢出的来源。
    </p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';

const text = ref('中A0');
const presets = ['中', '中文', 'A', '0', '😀', '中文abc'];

const encoder = new TextEncoder();

const rows = computed(() =>
  Array.from(text.value || '').map((ch) => {
    const cp = ch.codePointAt(0);
    const bytes = Array.from(encoder.encode(ch)).map((b) => b.toString(16).toUpperCase().padStart(2, '0'));
    return {
      ch,
      cp,
      hex: cp.toString(16).toUpperCase().padStart(4, '0'),
      dec: cp,
      bytes,
      n: bytes.length,
    };
  })
);

const charCount = computed(() => rows.value.length);
const byteCount = computed(() => rows.value.reduce((a, c) => a + c.n, 0));
</script>

<style scoped>
.ct {
  background: var(--surface, #fff);
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 14px;
  padding: 16px 18px;
  margin: 14px 0 18px;
}
.ct-head { margin-bottom: 12px; }
.ct-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text, #1f2329);
  display: flex;
  align-items: center;
  gap: 8px;
}.ct-title .ui-svg { color: var(--accent, #4338ca); }
.ct-sub { font-size: 12px; color: var(--text-secondary, #667085); margin-top: 4px; }

.ct-input { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.ct-input input {
  height: 34px;
  padding: 0 12px;
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 8px;
  background: var(--bg, #fff);
  color: var(--text, #1f2329);
  font-size: 14px;
  width: 220px;
  outline: none;
}
.ct-input input:focus { border-color: var(--accent, #4338ca); }
.ct-quick { display: flex; gap: 6px; flex-wrap: wrap; }
.ct-quick button {
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 7px;
  background: var(--bg, #fafbff);
  color: var(--text-secondary, #667085);
  font-size: 12px;
  cursor: pointer;
}
.ct-quick button:hover { border-color: var(--accent, #4338ca); color: var(--accent, #4338ca); }

.ct-sum {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  margin: 13px 0;
  padding: 11px 13px;
  background: #fafbff;
  border: 1px solid #eef1f8;
  border-radius: 10px;
}
.ct-sumitem { text-align: center; min-width: 70px; }
.ct-sumitem b {
  display: block;
  font-size: 20px;
  font-weight: 800;
  color: var(--accent, #4338ca);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}
.ct-sumitem.warn b { color: #b91c1c; }
.ct-sumitem span { display: block; font-size: 11px; color: #8a90a8; margin-top: 2px; }
.ct-verdict { flex: 1; min-width: 220px; font-size: 12.5px; color: #5b6478; line-height: 1.75; }
.ct-verdict code {
  background: #eef1f8;
  padding: 1px 5px;
  border-radius: 4px;
  font-family: Consolas, Menlo, monospace;
  color: #3d4a8a;
}

.ct-table {
  border: 1px solid var(--border, #eef1f8);
  border-radius: 10px;
  overflow: hidden;
}
.ct-tr {
  display: grid;
  grid-template-columns: 60px 90px 80px 1fr 60px;
  gap: 8px;
  align-items: center;
  padding: 7px 12px;
  font-size: 12.5px;
  border-bottom: 1px solid #f4f6fb;
}
.ct-tr:last-child { border-bottom: 0; }
.ct-th {
  background: #f7f9ff;
  font-size: 11.5px;
  font-weight: 700;
  color: #8a90a8;
}
.ct-tr .ch {
  font-size: 15px;
  color: var(--text, #1f2329);
  text-align: center;
}
.ct-tr .mono {
  font-family: Consolas, Menlo, monospace;
  color: #4a5578;
  font-variant-numeric: tabular-nums;
}
.ct-tr .mono.multi { color: #b91c1c; font-weight: 700; }
.ct-tr .bytes { display: flex; gap: 4px; flex-wrap: wrap; }
.ct-tr .bytes em {
  font-style: normal;
  background: #eef2ff;
  color: #4a56c8;
  border-radius: 4px;
  padding: 1px 5px;
  font-size: 11.5px;
}
.ct-empty {
  padding: 18px;
  text-align: center;
  font-size: 12.5px;
  color: #b3b9c4;
}

.ct-tip { margin: 12px 0 0; font-size: 12px; color: #8a90a8; line-height: 1.85; }
.ct-tip code {
  background: #eef1f8;
  padding: 1px 5px;
  border-radius: 4px;
  font-family: Consolas, Menlo, monospace;
  color: #3d4a8a;
}

@media (max-width: 720px) {
  .ct-tr { grid-template-columns: 44px 78px 1fr; }
  .ct-tr span:nth-child(3), .ct-th span:nth-child(3) { display: none; }
}
</style>
