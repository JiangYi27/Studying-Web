/**
 * 内容安全检查 · 配置
 *
 * 三个维度决定"一段文本会被怎么处理"：
 *   ① 词条级别（level）    —— 词表文件里每条自己带，或用分类默认
 *   ② 渠道上限（maxLevel） —— 这个渠道最多允许执行到哪一档（防止在"只有自己看"的地方误杀）
 *   ③ 渠道模式（mode）     —— observe 只记录不拦不改；enforce 才真的拦/打码
 *
 * ⛔ P0 阶段所有渠道都是 `observe`：**只记日志，不拦不改**。
 *    目的先攒真实命中数据 —— 一上来就拦等于拿真实用户试词表。
 *    观察一两周、看过 data/content-guard/ 里的命中记录之后，再逐渠道改成 `enforce`。
 *
 * ⛔ 词表文件放在本目录下，**绝不能放进 public/**（那是静态直出目录，
 *    等于把审核字典挂到公网）。改这里的文件不需要重启（调 reload()）。
 */

module.exports = {
  /** 总开关。false = 完全跳过检查（连日志都不记） */
  enabled: true,

  /**
   * 短词护栏 —— 防误伤最有效的一条，**建议常开**。
   * 单字/双字词误伤率极高（"杀"在"杀掉这段冗余代码"里是清白的）：
   *   1 字词 → 最高只允许 log（永不拦、永不改）
   *   2 字词 → 最高只允许 mask
   *   ≥3 字  → 不限制
   * 在词表加载时强制生效（词表文件里写了更高档也不认）。
   */
  shortWordGuard: true,

  /**
   * 分类 → 词表文件 + 默认级别。
   *   file  —— **自动生成**的：由 scripts/import-lexicon.cjs 整份覆盖，别手工编辑。
   *   extra —— **手工维护**的：后台「添加词条」和手写的都进这里，导入脚本**不碰它**。
   *
   * ⚠️ 这个区分是必须的：导入脚本会整份重写 `file`，如果后台加的词也写进同一个文件，
   *    下次重跑导入就全丢了。分成两个文件之后，"机器管的"和"人管的"互不干扰。
   * ⚠️ 为什么不只用一个文件：`file` 里是**源词库的长短语**（如"某某他妈的"），
   *    它**拦不住单独出现的核心脏词** —— 核心短词必须靠 `extra` 人工补。
   *
   * 词表格式：一行一条，`词` 或 `词<TAB>级别`；`#` 开头是注释；空行忽略。
   */
  categories: {
    adlaw: { file: 'adlaw.txt', extra: 'adlaw-extra.txt', level: 'mask', label: '广告法极限词' },
    abuse: { file: 'abuse.txt', extra: 'abuse-extra.txt', level: 'mask', label: '辱骂歧视' },
    porn: { file: 'porn.txt', extra: 'porn-extra.txt', level: 'block', label: '色情低俗' },
    violence: { file: 'violence.txt', extra: 'violence-extra.txt', level: 'block', label: '暴力血腥' },
    contraband: { file: 'contraband.txt', extra: 'contraband-extra.txt', level: 'block', label: '违禁品' },
    custom: { file: 'custom.txt', extra: 'custom-extra.txt', level: 'log', label: '自定义（观察名单）' },
  },

  /**
   * 渠道配置。key 与调用 `check(text, { channel })` 时传的名字一致。
   *   maxLevel —— 该渠道允许的最高档；超出的会被压到这一档
   *   mode     —— observe（只记录）/ enforce（真的执行）
   */
  channels: {
    feedback: { maxLevel: 'block', mode: 'observe' },
    note: { maxLevel: 'mask', mode: 'observe' },
    task: { maxLevel: 'log', mode: 'observe' },
    library: { maxLevel: 'block', mode: 'observe' },
    default: { maxLevel: 'mask', mode: 'observe' },
  },

  /** 命中日志落盘目录（相对项目根）。只存命中词附近 ±15 字，**不存全文** */
  logDir: 'data/content-guard',
  /** 日志文件是否启用。关掉就只统计不落盘 */
  logEnabled: true,

  /**
   * 词表目录（相对项目根）。
   * ⚠️ 它是 `utils/contentGuard` 里唯一有副作用的地方（后台改词表会写这里）。
   *    抽成配置项是为了让验证脚本把它指到临时目录 —— 测试不该动真实词表。
   * ⛔ 绝不能指向 `public/`：那是静态直出目录，等于把审核字典挂到公网。
   */
  dir: 'config/content-guard',
};
