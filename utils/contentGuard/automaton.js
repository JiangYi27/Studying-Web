/**
 * Aho-Corasick 自动机 —— 一次扫描拿到**全部**命中。
 *
 * 为什么不用 `for (const w of words) if (text.includes(w))`：
 * 那是 O(词数 × 文本长度)，几千词之后每次提交就要几十到几百毫秒；
 * AC 是 O(文本长度 + 命中数)，几万词也是同一个量级。
 *
 * 构建只在服务启动和词表变更时做一次；匹配是纯读操作，可并发。
 *
 * ⚠️ 命中区间的下标是**码点**下标（与 normalize 的 posMap 对齐），
 *    所以调用方可以直接 `posMap[start]` 取原串位置。
 */

function newNode() {
  return { next: new Map(), fail: null, out: [] };
}

/**
 * 建树。
 * @param {string[]} words 归一化后的词（调用方负责先去重）
 * @returns {{ root: object, wordCount: number }}
 */
function build(words) {
  const root = newNode();
  let wordCount = 0;

  for (const word of words) {
    if (!word) continue;
    let node = root;
    for (const ch of word) {
      let nx = node.next.get(ch);
      if (!nx) {
        nx = newNode();
        node.next.set(ch, nx);
      }
      node = nx;
    }
    // 码点长度预先算好：匹配时算区间要用它，不能拿 word.length（那是 code unit）
    if (!node.out.some((o) => o.word === word)) {
      node.out.push({ word, len: [...word].length });
      wordCount += 1;
    }
  }

  // BFS 补 fail 指针，并把 fail 链上的输出并进当前节点（这样一次扫描就能拿到全部命中）
  const queue = [];
  for (const child of root.next.values()) {
    child.fail = root;
    queue.push(child);
  }
  let head = 0;
  while (head < queue.length) {
    const node = queue[head];
    head += 1;
    for (const [ch, child] of node.next) {
      let f = node.fail;
      while (f !== root && !f.next.has(ch)) f = f.fail;
      const step = f ? f.next.get(ch) : null;
      child.fail = (step && step !== child) ? step : root;
      if (child.fail.out.length) child.out = child.out.concat(child.fail.out);
      queue.push(child);
    }
  }

  return { root, wordCount };
}

/**
 * 扫描。
 * @returns {Array<{word: string, start: number, end: number}>} start/end 是**码点**下标，end 不含
 */
function match(automaton, text) {
  const hits = [];
  if (!automaton || !automaton.root || !text) return hits;

  const chars = Array.from(text);
  let node = automaton.root;

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    while (node !== automaton.root && !node.next.has(ch)) node = node.fail;
    node = node.next.get(ch) || automaton.root;

    if (node.out.length) {
      for (const o of node.out) {
        hits.push({ word: o.word, start: i - o.len + 1, end: i + 1 });
      }
    }
  }
  return hits;
}

module.exports = { build, match };
