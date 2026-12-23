/**
 * 拓展英语文档收藏(-收藏)功能
 *
 * 针对 knowledge/extension/ 下的词/句类 Markdown 文档（必背知识 / 口语表达 两类）：
 * 渲染后为每条词句注入一个"收藏"按钮，点击后把该条标记为"我还不熟"，
 * 同步保存到当前账号，并给对应英文+中文整行加高光。
 *
 * 词条识别：
 *  - 表格类文档（口语500句 / 600常见词组 / 同义替换 / 不规则动词 / 连词成句）：
 *    每张表格里所有数据行（不含含 <th> 的表头行）各视为一条。
 *  - 非表格文档（如 400固定搭配）：每条 "### N. 词组 - 中文" 标题（连同紧随其后的例句列表）视为一条。
 * 每条一个稳定的 itemKey = 该文档内从 0 递增的序号，文档静态渲染后序号稳定。
 */
import http from '@/api/http';

// 启用收藏功能的英语文档（按文件名匹配；值 = 后端下发的 docId，即含扩展名的裸文件名）
// ⚠️ 拓展文档一旦改名，这里必须同步 —— 否则该文档的"收藏"按钮会静默消失（不报错）。
export const FAVORITE_DOCS = [
  // 类目 必背知识（extension/must-know）
  // 2026-10-06 重组：由「按知识板块散排的 9 篇」改为「一个知识点一篇」的表格文档，
  // 全部为表格式（每行一个词条 → 每行一个 ☆ 收藏），自测模式靠表头含「中文/释义/词义」的列生效。
  // 2026-12-02 重排：按「语言骨架 → 词汇辨析 → 应用表达 → 句式细节」重新编号（13 篇），
  // 系动词、感叹句挪到最后；「英语书写规范与标点」移到了解即可（09 号）。
  // ⚠️ 文件名即 id，改名必须同步这里 + 小程序覆盖目录 knowledge/extension-mp/must-know/。
  '01_不规则动词.md',
  '02_固定搭配与短语.md',
  '03_常考不可数名词.md',
  '04_名词复数不规则变化.md',
  '05_比较级最高级不规则变化.md',
  '06_易混形近词.md',
  '07_同义替换.md',
  '08_常见前后缀.md',
  '09_逻辑连接词.md',
  '10_时间日期类.md',
  '11_数字类.md',
  '12_疑问词与感叹句.md',
  '13_系动词.md',
  // 类目 了解即可（extension/know-only）—— 2026-10-06 新增，同样是表格类、可逐行收藏
  '01_国家城市与人名.md',
  '02_组织缩写与品牌.md',
  '03_节日习俗与文化.md',
  '04_学术与专业词.md',
  '05_英美拼写差异.md',
  '06_英语谚语.md', // 2026-11-26 新增：表格逐句收藏（英文/中文/用法三列）
  '07_形容词怎么用.md', // 2026-11-28 新增：表格逐条收藏（位置/搭配/比较/写作替换）
  '08_手机英文界面词汇.md', // 2026-12-02 新增：表格逐条收藏（英文/中文/在哪见到），按见到频率从高到低排
  '10_日常生活中的单词.md', // 2026-12-03 新增：表格逐条收藏（英文/中文/备注），按生活场景分组
  // 类目 作文（extension/writing）—— 2026-11-26 新增，三篇均为表格，逐句收藏
  '01_信件写作.md',
  '02_议论文写作.md',
  '03_中间段内容.md',
  // 类目 口语表达（extension/speaking）
  // ⚠️ 收藏按钮的识别规则：有表格的文档按「每行」注入；无表格的按「### 小标题」注入。
  //    纯 `##` 分组 + 无序列表 的文档（情景对话、表达升级）不会生成按钮，属正常现象。
  '01_日常口语1000句.md',
  '02_口语情景对话.md',
  '03_口语句型框架.md',
  '04_地道表达升级.md',
  '05_万能造句公式.md',
];

export function isFavoriteDoc(docId) {
  return FAVORITE_DOCS.includes(String(docId || ''));
}

// 模块级：已绑定的事件监听（用于替换文档时解绑，避免重复）
let boundArticle = null;
let boundHandler = null;

// 书签图形：内联 SVG 而不是字符 ☆/★。
// ⛔ 字符的观感取决于系统字体（Windows 用 Segoe UI Symbol、安卓用 Noto），
//    同一份 CSS 在手机上会小一圈、在 Windows 上偏粗；换成 path 后尺寸/描边才可控，
//    未收藏（描边）与已收藏（实心）的差别也才立得住。
// 2026-11-27 第二版：星 → 书签。星是「打分」，书签才是「标记这一条」；
// 而且书签形状比五角星更耐看，密集排列时不会像一排小旗子。
const FAV_SVG =
  '<svg viewBox="0 0 20 26" aria-hidden="true" focusable="false">' +
  '<path d="M4 2h12a2 2 0 0 1 2 2v18.5l-8-5.2-8 5.2V4a2 2 0 0 1 2-2z"/>' +
  '</svg>';

function makeFavBtn(title) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ext-fav-btn';
  btn.innerHTML = FAV_SVG;
  btn.title = title;
  btn.dataset.offTitle = title; // 取消后要还原的原文案（表格与 h3 两套说法不同）
  btn.setAttribute('aria-label', title);
  btn.setAttribute('aria-pressed', 'false');
  return btn;
}

// 在文档内识别词条并注入收藏按钮，返回 [{root, key}]，root 为承载高高的元素
function collectItems(article) {
  const items = [];
  let trFound = false;

  article.querySelectorAll('table').forEach((table) => {
    const firstRow = table.querySelector('tr');
    let headerHandled = false;
    table.querySelectorAll('tr').forEach((tr) => {
      // 表头行（含 <th>）：为对齐补一个空表头格（最左，不当作词条）
      if (tr.querySelector('th')) {
        if (!headerHandled) {
          const th = document.createElement('th');
          th.className = 'ext-fav-th';
          tr.insertBefore(th, tr.firstChild);
          headerHandled = true;
        }
        return;
      }
      if (tr.querySelectorAll(':scope > td').length < 2) return; // 至少两列才算一条
      trFound = true;
      const cell = document.createElement('td');
      cell.className = 'ext-fav-cell';
      tr.insertBefore(cell, tr.firstChild);
      items.push({ root: tr, cell, kind: 'tr' });
    });
    void firstRow;
  });

  // 无表格文档（400固定搭配）：每条 "### 词组" 连同其后的例句列表 = 一条
  if (!trFound) {
    article.querySelectorAll('h3').forEach((h3) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'ext-item-h3';
      h3.parentNode.insertBefore(wrapper, h3);
      wrapper.appendChild(h3);
      const sib = h3.nextElementSibling;
      if (sib && sib.tagName === 'UL') wrapper.appendChild(sib);
      items.push({ root: wrapper, kind: 'h3' });
    });
  }

  // 分配稳定 key 并写入 DOM（applyFavorites 据此定位）
  //
  // ⛔ 这里的 key **不能再用行序号**（2026-10-07 修）。
  //    旧实现是 `dataset.extKey = String(i)`（该行在全文档表格里的序号，跨表累计），
  //    于是**重排表格行 / 在顶部插一张表 / 加一节**都会让已存的 ☆ 整体错位 ——
  //    用户看到的是一堆"莫名的收藏"。线上已有 83 条收藏因为这个机制丢了
  //    （2026-10-06 重组改了文件名，docId 失联；见 .workbuddy/probe-ext-favs.js）。
  //    现在改成**行内容指纹**：key 只取决于该行内容，与位置无关。
  //    同一篇里出现完全相同的两行时，按出现次序补 -2 / -3 后缀（仍与位置无关）。
  const baseKeys = new Map();
  items.forEach((item) => {
    const base = item.kind === 'tr'
      ? keyOfCells(cellTextsOf(item.root))
      : keyOfText(item.root.textContent);
    const n = (baseKeys.get(base) || 0) + 1;
    baseKeys.set(base, n);
    item.root.dataset.extKey = n > 1 ? `${base}-${n}` : base;
  });

  items.forEach((item) => {
    if (item.kind === 'tr') {
      item.cell.appendChild(makeFavBtn('标记为“还不会”，收藏该句/词组'));
    } else {
      item.root.appendChild(makeFavBtn('标记为“还不会”，收藏该词组'));
    }
  });

  return items;
}

/** 取该行的内容格文本（跳过我们自己插的收藏格），用于算行指纹 */
function cellTextsOf(tr) {
  return [...tr.querySelectorAll(':scope > td')]
    .filter((td) => !td.classList.contains('ext-fav-cell'))
    .map((td) => td.textContent.replace(/\s+/g, ' ').trim());
}

/**
 * 行指纹：djb2 哈希，短且稳定。
 * 只取前两格（"单数 | 复数" / "写法 | 中文"），避免第三格的长说明改动时把 key 带跑。
 * ⚠️ 纯函数（不碰 DOM），验证脚本直接 import 它就能测"重排后 key 不变"。
 */
export function keyOfCells(cells) {
  const s = (cells || []).slice(0, 2).map((t) => String(t || '').replace(/\s+/g, ' ').trim()).join(' | ');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'r' + h.toString(36);
}

/** 无表格文档（h3 分组）的指纹：用标题+首句前 120 字 */
export function keyOfText(text) {
  return 'h' + keyOfCells([String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120)]).slice(1);
}

// 按当前收藏集合应用高亮与按钮态
export function applyFavorites(article, favSet) {
  if (!article) return;
  const set = favSet || {};
  article.querySelectorAll('[data-ext-key]').forEach((el) => {
    const faved = !!set[el.getAttribute('data-ext-key')];
    el.classList.toggle('ext-faved', faved);
    const btn = el.querySelector('.ext-fav-btn');
    if (btn) {
      // 图形由 CSS 的 .on 切换描边/填充，这里不再改文字（原来是 ☆ → ★ 的字符替换）
      btn.classList.toggle('on', faved);
      btn.setAttribute('aria-pressed', faved ? 'true' : 'false');
      btn.title = faved ? '取消收藏' : (btn.dataset.offTitle || '收藏');
      btn.setAttribute('aria-label', btn.title);
    }
  });
}

// 绑定收藏按钮点击（事件委托，切换回调 onToggle(key)）
export function bindFavClicks(article, onToggle) {
  detachFavClicks();
  boundArticle = article;
  boundHandler = (e) => {
    const btn = e.target.closest('.ext-fav-btn');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const host = btn.closest('[data-ext-key]');
    if (!host) return;
    const wasOn = btn.classList.contains('on');
    onToggle(host.getAttribute('data-ext-key'));
    // 只在「从无到有」时弹一下；取消收藏不该有庆祝感。
    // 乐观更新是同步的，这里读到的 class 已经是切换后的状态。
    if (!wasOn && btn.classList.contains('on')) {
      btn.classList.add('pop');
      setTimeout(() => btn.classList.remove('pop'), 280);
    }
  };
  article.addEventListener('click', boundHandler);
}

export function detachFavClicks() {
  if (boundArticle && boundHandler) {
    boundArticle.removeEventListener('click', boundHandler);
    boundArticle = null;
    boundHandler = null;
  }
}

// 一次性初始化：注入按钮 + 应用已有收藏 + 绑定点击
// ⚠️ withFavorites=false（普通档，无 extFavorite 权益）时**不注入 ☆ 按钮**，
//    但仍会应用已有收藏的高亮（用户升级前收藏过的行保持可见，只是不能再改）。
export function initExtFavorites(article, favSet, onToggle, withFavorites = true) {
  if (!article) return;
  if (withFavorites) collectItems(article);
  applyFavorites(article, favSet);
  if (withFavorites) bindFavClicks(article, onToggle);
}

// 供组件加载收藏用
export async function loadExtFavorites(docId) {
  const data = await http(`/api/extension/favorites?doc=${encodeURIComponent(docId)}`);
  return (data && data.favorites) || {};
}

// 供组件保存收藏状态用
export function saveExtFavorite(docId, itemKey, faved) {
  return http('/api/extension/favorites', {
    method: 'POST',
    body: { doc: docId, itemKey, faved },
  });
}

// ---------- 自测模式：给"中文释义/翻译"打上 st-hide 标记 ----------
// 表格类文档：隐藏表头含"中文/释义/翻译/词义"的整列；
// 无表格文档（如 400固定搭配）：隐藏每条标题末尾的 " - 中文释义" 及例句里的中文子列表。
const CN_HEAD_RE = /中文|释义|翻译|词义|意思/;

// 取一行里"非收藏列"的单元格（收藏列已插入最左，需跳过以免列号错位）
function contentCells(row) {
  const cells = [];
  for (const child of row.children) {
    if (child && (child.classList.contains('ext-fav-th') || child.classList.contains('ext-fav-cell'))) continue;
    cells.push(child);
  }
  return cells;
}

export function markChineseForSelfTest(article) {
  if (!article) return;
  let hasTable = false;

  article.querySelectorAll('table').forEach((table) => {
    const headerRow = table.querySelector('tr');
    if (!headerRow) return;
    const ths = contentCells(headerRow).filter((c) => c.tagName === 'TH');
    if (!ths.length) return;
    const hideIdx = [];
    ths.forEach((th, i) => {
      if (CN_HEAD_RE.test(th.textContent || '')) hideIdx.push(i);
    });
    if (!hideIdx.length) return;

    hasTable = true;
    ths.forEach((th, i) => { if (hideIdx.includes(i)) th.classList.add('st-hide'); });
    table.querySelectorAll('tr').forEach((tr) => {
      if (tr.querySelector('th')) return; // 表头行已处理
      const tds = contentCells(tr).filter((c) => c.tagName === 'TD');
      hideIdx.forEach((i) => {
        if (tds[i]) tds[i].classList.add('st-hide');
      });
    });
  });

  // 无表格文档：隐藏每条标题里的中文部分 + 例句中文子列表
  if (!hasTable) {
    article.querySelectorAll('h3').forEach((h3) => {
      const walker = document.createTreeWalker(h3, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) textNodes.push(node);
      textNodes.forEach((t) => {
        const m = /(\s*-\s+[\u4e00-\u9fff][\u4e00-\u9fff，。、；：？！“”‘’（）·…\w]*)$/.exec(t.textContent);
        if (!m) return;
        const idx = t.textContent.length - m[0].length;
        if (idx <= 0) return;
        const tailNode = t.splitText(idx);
        const span = document.createElement('span');
        span.className = 'st-hide';
        t.parentNode.insertBefore(span, tailNode);
        span.appendChild(tailNode);
      });
      // 每条例句后的中文子列表（第二层 ul）
      const block = h3.parentElement;
      if (block) block.querySelectorAll('ul ul').forEach((ul) => ul.classList.add('st-hide'));
    });
  }
}