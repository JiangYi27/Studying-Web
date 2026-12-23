/**
 * 拓展知识 · 文档封面（图片）
 * ------------------------------------------------------------------
 * 只服务于「排版首页的卡片」这一处展示，和文档正文无关。
 *
 * 2026-12-14 起由 SVG 几何图形换成 AI 生成的卡通插画（用户放图到 public/image/extern/）。
 * 每篇配一张图，路径 = /image/extern/<分类目录>/<NN_标题>.webp（key 去掉 .md 即文件名）。
 * 图片**自带标题 + 副标题文字**，所以卡片不再另叠标题（见 ExtensionView.vue / extension.css
 * 的 .ext-cover.is-img 分支）—— 编号角标叠左上角、「推荐」角标在右上角。
 *
 * 图片右下角有「豆包AI生成」水印，由 extension.css 的 .ext-cover-blur
 * （backdrop-filter 毛玻璃 + 径向渐变柔边）在右下角糊掉，别删那个层。
 *
 * ⚠️ 文件名为 key（含 .md），与 ext-favorite.js 的 FAVORITE_DOCS 同一套命名。
 *   改文件名时两处都要改。
 *
 * ⚠️ 图片在 public/image/extern/，**不随前端 dist 部署**，新增/替换图片要单独
 *   `node .deploy/push-files.js --no-restart public/image/extern/<分类>/<文件>.webp`。
 *
 * 覆盖范围：必背知识 13 篇 + 了解即可 10 篇 + 翻译技巧 10 篇 + 口语表达 5 篇
 * + 作文 3 篇 + 题型技巧 5 篇（2026-12-14 换图）。
 * 新增文档时，若此处查不到 → 返回 null → 卡片自动回落到原来的紧凑样式（不会报错）。
 * 两个历史版本（03_口语句型框架_旧版/语体梯度版）线上不存在，仍留 svg 占位，不影响。
 */

export const EXT_COVERS = {
  // ===================== 必背知识（must-know）=====================
  '10_时间日期类.md': {
    theme: 'hg-1',
    meta: '月份 · 星期 · 季节 · 节日 · 时间读法',
    rec: false,
    // 母题：日历 + 时钟
    img: '/image/extern/must-know/10_时间日期类.webp',
  },
  '11_数字类.md': {
    theme: 'hg-6',
    meta: '基数 · 序数 · 分数 · 年份 · 温度',
    rec: false,
    // 母题：百分号 + 递增柱 + 数字行
    img: '/image/extern/must-know/11_数字类.webp',
  },
  '01_不规则动词.md': {
    theme: 'hg-11-s',
    meta: '136 个动词的三态变化',
    rec: true,
    // 母题：原形 → 过去式 → 过去分词 三段链
    img: '/image/extern/must-know/01_不规则动词.webp',
  },
  '04_名词复数不规则变化.md': {
    theme: 'hg-4',
    meta: '元音交替 · 同形 · 外来词复数',
    rec: false,
    // 母题：一个 → 多个
    img: '/image/extern/must-know/04_名词复数不规则变化.webp',
  },
  '03_常考不可数名词.md': {
    theme: 'hg-9',
    meta: '高频词表 · 可数辨析 · 量化词',
    rec: false,
    // 母题：一滴 + 量杯 + 散点（不可数）
    img: '/image/extern/must-know/03_常考不可数名词.webp',
  },
  '05_比较级最高级不规则变化.md': {
    theme: 'hg-2',
    meta: '不规则变化 + 常考句式 + 易错点',
    rec: false,
    // 母题：三级升柱 + 大于号
    img: '/image/extern/must-know/05_比较级最高级不规则变化.webp',
  },
  '08_常见前后缀.md': {
    theme: 'hg-7',
    meta: '四类后缀 + 否定/其他前缀',
    rec: false,
    // 母题：主干词 + 左右拼接的前后缀
    img: '/image/extern/must-know/08_常见前后缀.webp',
  },
  '06_易混形近词.md': {
    theme: 'hg-12',
    meta: 'cont- 家族等 8 组形近词',
    rec: false,
    // 母题：两个几乎重合的词块 + 放大镜
    img: '/image/extern/must-know/06_易混形近词.webp',
  },
  '07_同义替换.md': {
    theme: 'hg-5-s',
    meta: '阅读写作高频换词 · 按义项分组',
    rec: true,
    // 母题：等号 + 双向箭头（同一个意思）
    img: '/image/extern/must-know/07_同义替换.webp',
  },
  '09_逻辑连接词.md': {
    theme: 'hg-10',
    meta: '并列 · 转折 · 因果 · 条件 · 总结',
    rec: false,
    // 母题：两个句子块 + 中间一个链条扣（表示"被连起来"）
    img: '/image/extern/must-know/09_逻辑连接词.webp',
  },
  '12_疑问词与感叹句.md': {
    theme: 'hg-3',
    meta: '疑问词选用 + what/how 感叹句',
    rec: false,
    // 母题：问号 + 感叹号
    img: '/image/extern/must-know/12_疑问词与感叹句.webp',
  },
  '13_系动词.md': {
    theme: 'hg-8',
    meta: 'be · 感官 · 变化 · 保持 · 貌似',
    rec: false,
    // 母题：等号把主语与表语连起来
    img: '/image/extern/must-know/13_系动词.webp',
  },
  '02_固定搭配与短语.md': {
    theme: 'hg-1-s',
    meta: '常考 45 条 · 按介词归族',
    rec: true,
    // 母题：两个词被一个环锁住（搭配）
    img: '/image/extern/must-know/02_固定搭配与短语.webp',
  },

  // ===================== 了解即可（know-only）=====================
  '01_国家城市与人名.md': {
    theme: 'hg-11',
    meta: '主要国家 · 城市 · 常见英文人名',
    rec: false,
    // 母题：地球 + 定位针
    img: '/image/extern/know-only/01_国家城市与人名.webp',
  },
  '02_组织缩写与品牌.md': {
    theme: 'hg-4',
    meta: '国际组织 · 机构缩写 · 常见品牌',
    rec: false,
    // 母题：徽章（圆 + 五角星）+ 缩写条
    img: '/image/extern/know-only/02_组织缩写与品牌.webp',
  },
  '03_节日习俗与文化.md': {
    theme: 'hg-9',
    meta: '西方节日 · 中国传统 · 文化符号',
    rec: false,
    // 母题：礼盒 + 蝴蝶结 + 彩屑
    img: '/image/extern/know-only/03_节日习俗与文化.webp',
  },
  '04_学术与专业词.md': {
    theme: 'hg-2',
    meta: '学术名词 · 学科词 · 正式动词',
    rec: false,
    // 母题：翻开的书 + 放大镜
    img: '/image/extern/know-only/04_学术与专业词.webp',
  },
  '05_英美拼写差异.md': {
    theme: 'hg-7',
    meta: 'colour / color 英美拼写对照',
    rec: false,
    // 母题：两种拼法 + 双向箭头
    img: '/image/extern/know-only/05_英美拼写差异.webp',
  },
  '06_英语谚语.md': {
    theme: 'hg-11',
    meta: '写作点睛 · 中英对照 · 可逐句收藏',
    rec: true,
    // 母题：引号 + 一本翻开的书（一句一句攒出来的智慧）
    img: '/image/extern/know-only/06_英语谚语.webp',
  },
  '07_形容词怎么用.md': {
    theme: 'hg-5',
    meta: '位置 · 搭配 · 比较级 · 写作替换',
    rec: true,
    // 母题：形容词标签贴到名词上 + 两侧比较箭头（前置与比较）
    img: '/image/extern/know-only/07_形容词怎么用.webp',
  },

  '08_手机英文界面词汇.md': {
    theme: 'hg-10',
    meta: '设置 · 权限 · 弹窗 · 缩写',
    rec: false,
    // 母题：一台手机 + 九宫格图标（界面词汇）
    img: '/image/extern/know-only/08_手机英文界面词汇.webp',
  },

  // ===================== 翻译技巧（translation）=====================

  '01_先立主干.md': {
    theme: 'hg-12-s',
    meta: '主干 · 时态 · 补主语补谓语',
    rec: true,
    // 母题：三根柱撑起横梁（骨架）
    img: '/image/extern/translation/01_先立主干.webp',
  },

  '02_双动词与非谓语.md': {
    theme: 'hg-6',
    meta: '一个谓语 · doing / done · 特殊动词',
    rec: true,
    // 母题：第二个动词块被降级成虚线的非谓语块
    img: '/image/extern/translation/02_双动词与非谓语.webp',
  },

  '03_被动与隐藏被动.md': {
    theme: 'hg-3',
    meta: '主语做不了 · 必背短语 · 时间状语',
    rec: false,
    // 母题：箭头从「做的人」转到「被做的事」
    img: '/image/extern/translation/03_被动与隐藏被动.webp',
  },

  '05_语序与修饰.md': {
    theme: 'hg-5-s',
    meta: '形容词前置 · 状语归位 · 定语链',
    rec: false,
    // 母题：两块左右换位（中英语序互换）
    img: '/image/extern/translation/05_语序与修饰.webp',
  },

  '04_的字怎么译.md': {
    theme: 'hg-10-s',
    meta: '形 / of / doing / 定语从句',
    rec: true,
    // 母题：核心名词被三块修饰词挂住
    img: '/image/extern/translation/04_的字怎么译.webp',
  },

  '06_重复名词与衔接.md': {
    theme: 'hg-12',
    meta: '代词 · the + 身份词 · 人名地名',
    rec: false,
    // 母题：一条链把三块串起来（同一个对象接下去）
    img: '/image/extern/translation/06_重复名词与衔接.webp',
  },

  '07_增减词.md': {
    theme: 'hg-9',
    meta: '补连词 · 补冠词 · 删范畴词',
    rec: false,
    // 母题：两块之间插进一个加号
    img: '/image/extern/translation/07_增减词.webp',
  },

  '08_词性与正反.md': {
    theme: 'hg-7',
    meta: '名词化 · 反说正译 · 正说反译',
    rec: false,
    // 母题：方块与圆形互换（词性转换）
    img: '/image/extern/translation/08_词性与正反.webp',
  },

  '09_长句拆合.md': {
    theme: 'hg-5',
    meta: '拆句 · 合句 · 五种合并手段',
    rec: false,
    // 母题：上排一块拆成两块，下排两块合成一块
    img: '/image/extern/translation/09_长句拆合.webp',
  },

  '10_数字与难词.md': {
    theme: 'hg-1',
    meta: '万和亿 · 四字格 · 不会的词',
    rec: false,
    // 母题：一个弧形箭头绕过挡路的虚线块
    img: '/image/extern/translation/10_数字与难词.webp',
  },

  // ===================== 口语表达（speaking）=====================
  '01_日常口语1000句.md': {
    theme: 'hg-6-s',
    meta: '1000 条 · 20 个场景',
    rec: true,
    // 母题：两个对话气泡（一句一句攒出来的量）
    img: '/image/extern/speaking/01_日常口语1000句.webp',
  },
  '02_口语情景对话.md': {
    theme: 'hg-11-s',
    meta: '22 个场景 · 229 轮',
    rec: true,
    // 母题：一问一答，右侧实心气泡是「答」
    img: '/image/extern/speaking/02_口语情景对话.webp',
  },
  '03_口语句型框架.md': {
    theme: 'hg-4',
    meta: '45 个句型 · 225 例句',
    rec: false,
    // 母题：实心块—虚线—空心块 = 可替换的句式槽
    img: '/image/extern/speaking/03_口语句型框架.webp',
  },
  '04_地道表达升级.md': {
    theme: 'hg-9',
    meta: '19 组 · 95 条',
    rec: false,
    // 母题：逐级升高的柱子 + 上扬箭头
    img: '/image/extern/speaking/04_地道表达升级.webp',
  },
  '05_万能造句公式.md': {
    theme: 'hg-2',
    meta: '219 式 · 15 章',
    rec: false,
    // 母题：圆环（句型）+ 等号 + 填空框
    img: '/image/extern/speaking/05_万能造句公式.webp',
  },

  // ===================== 作文（writing）=====================
  '01_信件写作.md': {
    theme: 'hg-1',
    meta: '14 类信件 · 格式模拟 · 普通版/高分版',
    rec: true,
    // 母题：信封 + 信纸（右上角封口三角）
    img: '/image/extern/writing/01_信件写作.webp',
  },
  '02_议论文写作.md': {
    theme: 'hg-4',
    meta: '五步骨架 · 5 类话题 · 普通版/高分版',
    rec: true,
    // 母题：总起—分点—收尾三段柱 + 向上箭头
    img: '/image/extern/writing/02_议论文写作.webp',
  },
  '03_中间段内容.md': {
    theme: 'hg-8',
    meta: '8 大话题 · 成段素材 · 降维短句',
    rec: false,
    // 母题：三行段落块 + 中间高亮一块（正文段是得分点）
    img: '/image/extern/writing/03_中间段内容.webp',
  },

  // ============ 题型技巧（question-types）============
  '03_英译中怎么翻才不生硬.md': {
    theme: 'hg-1',
    meta: 'be 动词 · there be · 被动 · 长句拆分',
    rec: true,
    // 母题：左边实心「英文框」→ 箭头 → 右边描边「中文框」
    // （实心=原文，描边=译文，一眼看出方向是英译中）
    img: '/image/extern/question-types/03_英译中怎么翻才不生硬.webp',
  },

  // 题型技巧（2026-12-03 新增）：问题气泡 + 三行答案，母题就是「问一句、答一行」
  '05_阅读问答题技巧.md': {
    theme: 'hg-11',
    meta: '判型 · 定位 · 截取 · 简答模板',
    rec: false,
    img: '/image/extern/question-types/05_阅读问答题技巧.webp',
  },

  // ============ 2026-11-26 补齐：此前漏配封面的 5 篇 ============
  // 了解即可第 9 篇（2026-12-02 由必背知识移入；原必背知识 14 号）
  '09_英语书写规范与标点.md': {
    theme: 'hg-10-s',
    meta: '大小写 · 标点 · 书写格式',
    rec: false,
    // 母题：稿纸四线格 + 一个逗号与大写 A
    img: '/image/extern/know-only/09_英语书写规范与标点.webp',
  },

  '10_日常生活中的单词.md': {
    theme: 'hg-3',
    meta: '电子设备 · 宿舍校园 · 支付天气',
    rec: false,
    // 母题：一台手机 + 充电线 + 一个插头（生活场景里最常见的三样）
    img: '/image/extern/know-only/10_日常生活中的单词.webp',
  },

  // 题型技巧（2026-11-27 重构：写作篇删除，语法填空拆为「有提示词 / 无提示词」两篇）
  '01_语法填空有提示词.md': {
    theme: 'hg-6',
    meta: '给词变形 · 三步走',
    rec: true,
    // 母题：括号里的词 → 箭头 → 变形后的长词块
    img: '/image/extern/question-types/01_语法填空有提示词.webp',
  },
  '02_语法填空无提示词.md': {
    theme: 'hg-2',
    meta: '填虚词 · 看空后是什么',
    rec: false,
    // 母题：断开的一句话 + 虚线空位 + 从上方填入的小词块
    img: '/image/extern/question-types/02_语法填空无提示词.webp',
  },

  // 2026-11-28 新增：语法填空二级结论速查（用户自己总结的 9 条 + 挑的 17 条）
  '04_语法填空总结知识点.md': {
    theme: 'hg-11',
    meta: '二级结论 · 看到就填',
    rec: true,
    // 母题：信号框 → 箭头 → 填好的答案框，下面一条"看到___就填___"的横线
    img: '/image/extern/question-types/04_语法填空总结知识点.webp',
  },

  // 口语两个历史版本（线上未必存在；查不到配置就回落紧凑卡，配了不影响线上）
  '03_口语句型框架_旧版_2026-10-04.md': {
    theme: 'hg-4-s',
    meta: '历史版本 · 句型存档',
    rec: false,
    // 母题：叠放的旧纸（历史版本）
    svg: '<svg viewBox="0 0 320 96" preserveAspectRatio="xMidYMid meet" aria-hidden="true">'
      + '<circle cx="8" cy="6" r="40" fill="#fff" opacity=".10"/>'
      + '<circle cx="312" cy="92" r="38" fill="#fff" opacity=".08"/>'
      + '<rect x="86" y="16" width="126" height="62" rx="8" fill="none" stroke="#fff" stroke-width="2.4" opacity=".4"/>'
      + '<rect x="70" y="26" width="126" height="62" rx="8" fill="none" stroke="#fff" stroke-width="2.4" opacity=".65"/>'
      + '<rect x="54" y="36" width="126" height="62" rx="8" fill="#fff" opacity=".9"/>'
      + '<g stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".28"><path d="M72 54 h86"/><path d="M72 68 h70"/><path d="M72 82 h80"/></g>'
      + '</svg>',
  },
  '03_口语句型框架_语体梯度版_2026-10-04.md': {
    theme: 'hg-5-s',
    meta: '历史版本 · 语体梯度',
    rec: false,
    // 母题：三级台阶（语体梯度）
    svg: '<svg viewBox="0 0 320 96" preserveAspectRatio="xMidYMid meet" aria-hidden="true">'
      + '<circle cx="308" cy="6" r="42" fill="#fff" opacity=".10"/>'
      + '<circle cx="12" cy="92" r="38" fill="#fff" opacity=".08"/>'
      + '<g fill="#fff"><rect x="34" y="58" width="62" height="30" rx="7" opacity=".5"/>'
      + '<rect x="104" y="42" width="62" height="46" rx="7" opacity=".72"/>'
      + '<rect x="174" y="24" width="62" height="64" rx="7" opacity=".95"/></g>'
      + '<path d="M254 76 L286 44 L318 76" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity=".65"/>'
      + '</svg>',
  },
};

/** 取某文档的封面配置；没有则返回 null（卡片走原来的紧凑样式） */
export function getExtCover(docId) {
  return EXT_COVERS[String(docId || '')] || null;
}
