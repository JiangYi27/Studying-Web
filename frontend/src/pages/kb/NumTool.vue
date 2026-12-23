<template>
  <div class="nt">
    <div class="nt-head">
      <div class="nt-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-calculator"/></svg> 数值工作台</div>
      <div class="nt-sub">输入一个整数，同时看四种进制、三种码、位模式和位运算</div>
    </div>

    <div class="nt-input">
      <label>
        <span>数值</span>
        <input v-model="raw" type="text" inputmode="numeric" placeholder="例如 -37" />
      </label>
      <label>
        <span>字长</span>
        <select v-model.number="bits">
          <option :value="8">8 位</option>
          <option :value="16">16 位</option>
          <option :value="32">32 位</option>
        </select>
      </label>
      <div class="nt-quick">
        <button v-for="p in presets" :key="p.v" type="button" @click="raw = String(p.v); ">{{ p.t }}</button>
      </div>
    </div>

    <div v-if="err" class="nt-err"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-triangle-exclamation"/></svg> {{ err }}</div>

    <template v-else>
      <!-- 位模式 -->
      <div class="nt-bits">
        <span
          v-for="(b, i) in bitArr"
          :key="i"
          class="nt-bit"
          :class="{ sign: i === 0, one: b === '1' }"
        >{{ b }}</span>
      </div>

      <div class="nt-grid">
        <div class="nt-box">
          <div class="nt-box-h">四种进制</div>
          <div v-for="r in radixes" :key="r.k" class="nt-row">
            <span class="k">{{ r.k }}</span>
            <span class="v" :class="{ neg: r.neg }">{{ r.v }}</span>
          </div>
        </div>

        <div class="nt-box">
          <div class="nt-box-h">三种码</div>
          <div v-for="c in codes" :key="c.k" class="nt-row">
            <span class="k">{{ c.k }}</span>
            <span class="v mono" :class="{ off: c.off }">{{ c.v }}</span>
          </div>
        </div>
      </div>

      <div class="nt-box">
        <div class="nt-box-h">按位看 · 位运算</div>
        <div v-for="o in ops" :key="o.k" class="nt-row">
          <span class="k">{{ o.k }}</span>
          <span class="v mono">{{ o.v }}</span>
          <span class="note" :class="{ warn: o.warn }">{{ o.note }}</span>
        </div>
      </div>

      <p class="nt-tip">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg>
        符号位用<b>红色</b>标出。同一个位串按「无符号」和「有符号」解释是两个数 —— 这正是 C 里
        <code>%d</code> 与 <code>%u</code> 打出不同结果的原因。
      </p>
    </template>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';

const raw = ref('-37');
const bits = ref(8);
const presets = [
  { t: '−37', v: -37 },
  { t: '−1', v: -1 },
  { t: '127', v: 127 },
  { t: '−128', v: -128 },
  { t: '0', v: 0 },
];

const MAX = computed(() => Math.pow(2, bits.value));

const num = computed(() => {
  const s = String(raw.value).trim();
  if (!s) return null;
  if (!/^-?\d+$/.test(s)) return NaN;
  return Number(s);
});

const err = computed(() => {
  const n = num.value;
  if (n === null) return '请输入一个整数';
  if (Number.isNaN(n)) return '只支持十进制整数（可带负号）';
  if (n >= MAX.value) return `超出 ${bits.value} 位无符号范围（最大 ${MAX.value - 1}）`;
  if (n < -MAX.value / 2) return `低于 ${bits.value} 位补码下限（最小 ${-MAX.value / 2}）`;
  return '';
});

/** 用 BigInt 求补码位串（BigInt 的 & 对负数天然按补码处理） */
function bitsOf(v) {
  const m = BigInt(MAX.value) - 1n;
  return (BigInt(v) & m).toString(2).padStart(bits.value, '0');
}

const bitArr = computed(() => (err.value ? [] : bitsOf(num.value).split('')));

/** 每 4 位插一个空格，便于阅读 */
function grp(s) {
  const step = bits.value === 8 ? 4 : 4;
  const out = [];
  for (let i = 0; i < s.length; i += step) out.push(s.slice(i, i + step));
  return out.join(' ');
}

const radixes = computed(() => {
  const n = num.value;
  const u = BigInt(n) < 0n ? BigInt(n) + BigInt(MAX.value) : BigInt(n);
  return [
    { k: '十进制', v: String(n), neg: n < 0 },
    { k: '二进制', v: grp(bitsOf(n)), neg: false },
    { k: '八进制', v: '0' + u.toString(8), neg: false },
    { k: '十六进制', v: '0x' + u.toString(16).toUpperCase().padStart(bits.value / 4, '0'), neg: false },
  ];
});

const codes = computed(() => {
  const n = num.value;
  const twos = bitsOf(n);
  if (n >= 0) {
    return [
      { k: '原码', v: grp(twos), off: false },
      { k: '反码', v: grp(twos), off: false },
      { k: '补码', v: grp(twos), off: false },
    ];
  }
  const absBits = Math.abs(n).toString(2).padStart(bits.value - 1, '0');
  const canSign = Math.abs(n) <= Math.pow(2, bits.value - 1) - 1;
  if (!canSign) {
    return [
      { k: '原码', v: '无法表示', off: true },
      { k: '反码', v: '无法表示', off: true },
      { k: '补码', v: grp(twos), off: false },
    ];
  }
  const sign = '1' + absBits;
  const ones = '1' + absBits.split('').map((b) => (b === '1' ? '0' : '1')).join('');
  return [
    { k: '原码', v: grp(sign), off: false },
    { k: '反码', v: grp(ones), off: false },
    { k: '补码', v: grp(twos), off: false },
  ];
});

const ops = computed(() => {
  const n = num.value;
  const hi = Math.pow(2, bits.value - 1) - 1;
  const lo = -Math.pow(2, bits.value - 1);

  const shl = n * 2;
  const shlOver = shl > hi || shl < lo;
  const sar = Math.floor(n / 2);
  const u = BigInt(n) < 0n ? BigInt(n) + BigInt(MAX.value) : BigInt(n);
  const lsr = u >> 1n;
  const not = -n - 1;
  const lowbit = BigInt(n) & -BigInt(n);

  return [
    {
      k: 'x << 1',
      v: `${shl}　(${n < 0 ? '仍为负' : '非负'})`,
      note: shlOver ? '⚠ 溢出：超出该字长能表示的范围，丢位' : '等价于 ×2',
      warn: shlOver,
    },
    {
      k: 'x >> 1（算术）',
      v: `${sar}`,
      note: n < 0 ? '高位补符号位 1；是向下取整，不是四舍五入' : '等价于整除 2',
      warn: false,
    },
    {
      k: '(unsigned)x >> 1',
      v: `${lsr}　（按无符号解释 ${u} → ${lsr}）`,
      note: '高位补 0。同一个负数，算术右移和逻辑右移结果完全不同',
      warn: false,
    },
    { k: '~x', v: `${not}`, note: '逐位取反（不是取负）：~x = −x−1', warn: false },
    { k: 'x & (x−1)', v: `${BigInt(n) & (BigInt(n) - 1n)}`, note: '去掉最低位的 1；数 1 的个数就靠它', warn: false },
    { k: 'x & −x（lowbit）', v: `${lowbit}`, note: '取出最低位的 1', warn: false },
    { k: 'x & 1', v: `${BigInt(n) & 1n}`, note: '1 = 奇数，0 = 偶数（对负数也成立）', warn: false },
  ];
});
</script>

<style scoped>
.nt {
  background: var(--surface, #fff);
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 14px;
  padding: 16px 18px;
  margin: 14px 0 18px;
}
.nt-head { margin-bottom: 12px; }
.nt-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text, #1f2329);
  display: flex;
  align-items: center;
  gap: 8px;
}.nt-title .ui-svg { color: var(--accent, #4338ca); }
.nt-sub { font-size: 12px; color: var(--text-secondary, #667085); margin-top: 4px; }

.nt-input { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
.nt-input label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--text-secondary, #667085); }
.nt-input input,
.nt-input select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 8px;
  background: var(--bg, #fff);
  color: var(--text, #1f2329);
  font-size: 13px;
  font-family: Consolas, Menlo, monospace;
  outline: none;
}
.nt-input input { width: 130px; }
.nt-input input:focus, .nt-input select:focus { border-color: var(--accent, #4338ca); }
.nt-quick { display: flex; gap: 6px; flex-wrap: wrap; }
.nt-quick button {
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border, #e6e8ec);
  border-radius: 7px;
  background: var(--bg, #fafbff);
  color: var(--text-secondary, #667085);
  font-size: 12px;
  font-family: Consolas, Menlo, monospace;
  cursor: pointer;
}
.nt-quick button:hover { border-color: var(--accent, #4338ca); color: var(--accent, #4338ca); }

.nt-err {
  margin-top: 12px;
  padding: 10px 12px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 9px;
  color: #b91c1c;
  font-size: 13px;
}

.nt-bits {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
  /* 8 位时只有 197px，别让底衬横满 846px 显得空；32 位（约 800px）仍能铺开 */
  width: fit-content;
  max-width: 100%;
  margin: 14px 0 12px;
  padding: 10px 12px;
  background: #fafbff;
  border-radius: 10px;
  border: 1px solid #eef1f8;
}
.nt-bit {
  width: 22px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 5px;
  background: #fff;
  border: 1px solid #e2e7f4;
  font-family: Consolas, Menlo, monospace;
  font-size: 13px;
  color: #b3b9c4;
}
.nt-bit.one { background: #eef2ff; color: #4a56c8; border-color: #c7d0f5; font-weight: 700; }
.nt-bit.sign { border-color: #f5b5b5; }
.nt-bit.sign.one { background: #fee2e2; color: #b91c1c; border-color: #f5b5b5; }

.nt-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.nt-box {
  border: 1px solid var(--border, #eef1f8);
  border-radius: 11px;
  padding: 11px 13px;
  background: #fdfdff;
}
.nt-box-h {
  font-size: 11.5px;
  font-weight: 700;
  color: #8a90a8;
  letter-spacing: 0.06em;
  margin-bottom: 8px;
}
.nt-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 0;
  font-size: 12.5px;
  border-bottom: 1px dashed #f2f4fa;
}
.nt-row:last-child { border-bottom: 0; }
.nt-row .k { flex: 0 0 auto; min-width: 84px; color: #8a90a8; }
.nt-row .v { color: var(--text, #1f2329); font-variant-numeric: tabular-nums; }
.nt-row .v.neg { color: #b91c1c; }
.nt-row .v.off { color: #b3b9c4; font-style: italic; }
.nt-row .v.mono { font-family: Consolas, Menlo, monospace; }
.nt-row .note { margin-left: auto; color: #9aa1b2; font-size: 11.5px; text-align: right; }
.nt-row .note.warn { color: #b45309; font-weight: 600; }

.nt-tip {
  margin: 12px 0 0;
  font-size: 12px;
  color: #8a90a8;
  line-height: 1.8;
}
.nt-tip code {
  background: #eef1f8;
  padding: 1px 5px;
  border-radius: 4px;
  font-family: Consolas, Menlo, monospace;
  color: #3d4a8a;
}

@media (max-width: 720px) {
  .nt-grid { grid-template-columns: 1fr; }
  .nt-row { flex-wrap: wrap; }
  .nt-row .note { margin-left: 0; text-align: left; width: 100%; }
}
</style>
