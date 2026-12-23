/**
 * 文本归一化 —— 内容检查里最容易跳过、但决定性的一环。
 *
 * 为什么它比匹配算法重要：要绕过一个词库，没人会老老实实写原词 ——
 * 会写全角、加零宽字符、在字中间插 `.` `*` 空格、混大小写。
 * 只做词库不做归一化，命中率大概只有三成。
 *
 * ⚠️ 归一化会**改变字符下标**（去掉了干扰符），所以必须同时返回 `posMap`：
 *    打码时要把"归一化后的命中区间"映射回原串，没有它就会改到别的字上。
 *
 * ⚠️ 全流程按**码点**（code point）而非 UTF-16 code unit 遍历 ——
 *    `posMap[i]` 是第 i 个保留字符在原串里的 code unit 下标，
 *    `kept[i]` 是那个字符本身（算原串结束位置要用它的长度）。
 */

// 零宽 / 控制字符：不可见，但会把一个词拆成两半
const ZERO_WIDTH = /[\u200B-\u200F\u2028-\u202F\u2060\uFEFF]/g;

/**
 * 干扰字符：空白 + 各类分隔/装饰符。
 * ⚠️ 这个集合**只放标点和空白**，绝不能混进任何可能构成词本身的字符。
 * 代价说明：去掉标点会让 `a.b` 等同于 `ab`，理论上存在误命中；
 * 这是归一化的固有代价，接受。
 */
const NOISE = /[\s\u00A0\u3000\u00B7\u2022\u2027\u2219\u30FB.,，。、!！?？"'“”‘’「」『』()\[\]{}（）【】《》〈〉*＊^_~～\-‐‑‒–—―+|｜\/\\#＃@＠:：;；]/;

/**
 * 繁 → 简 转换器（可注入）。
 * ⚠️ 刻意**不给默认实现**：一张不全的繁简表比不转换更危险（会把正确的内容改错），
 *    要上就接一个正经的表（如 opencc）。P0 阶段原样返回。
 */
let toSimplified = (s) => s;

/** 注入繁简转换器（接 opencc 之类的库时用） */
function setSimplifiedConverter(fn) {
  toSimplified = typeof fn === 'function' ? fn : (s) => s;
}

/**
 * 归一化。
 * @param {*} input 任意输入（非字符串会被安全地转成字符串）
 * @returns {{ text: string, posMap: number[], kept: string[] }}
 *   text   归一化后的文本（用于匹配）
 *   posMap text[i] 对应的原串起始下标（code unit）
 *   kept   text[i] 那个字符本身
 */
function normalize(input) {
  const src = String(input == null ? '' : input);

  // 1. NFKC：全角 → 半角、兼容字符归一（`，` → `,`、`①` → `1`、`㍿` → `株式会社`）
  let t = src.normalize('NFKC');
  // 2. 去零宽 / 控制字符
  t = t.replace(ZERO_WIDTH, '');
  // 3. 转小写（英文缩写的大小写变体）
  t = t.toLowerCase();
  // 4. 繁 → 简（未注入转换器时是恒等操作）
  t = toSimplified(t);

  // 5. 去干扰字符，**同时记录位置映射**
  const chars = [];
  const posMap = [];
  let i = 0;
  for (const ch of t) {
    const at = i;
    i += ch.length;
    if (NOISE.test(ch)) continue;
    chars.push(ch);
    posMap.push(at);
  }

  return { text: chars.join(''), posMap, kept: chars };
}

module.exports = { normalize, setSimplifiedConverter, ZERO_WIDTH, NOISE };
