/**
 * 408 四个专栏 · 讲次清单（唯一事实源）
 * ============================================================================
 * 为什么要有这个文件：以前「加一讲」要改 5 处（新建 html / 上一讲补 data-ds-next /
 * 所有页改 data-ds-total / 栏目页 DOCS 数组 / 校验脚本期望表），漏一处不报错、只 404。
 * 现在只有这一份清单是手写的，其余全部由它生成或校验：
 *   · 栏目页（DsView / CoView / CnView / OsView）直接 import 本文件渲染卡片
 *   · 讲次页 <body> 上的 data-ds-* 由 `.workbuddy/sync-408.mjs --write` 回写
 *   · 讲次内的「本专栏目录」浮层读 `public/shared/408-index.json`（同一脚本生成）
 *   · `--check` 校验清单 ↔ 文件 ↔ 页面属性三者一致，不一致就退出码非 0
 *
 * ⛔ 加一讲的正确姿势：把 html 放进 `public/<专栏>/` → 在下面 lectures 里加一条
 *    → `node .workbuddy/sync-408.mjs --write` → 跑 `--check` 确认零错误。
 * ⛔ 文件名是 sectionId 的来源（收藏/笔记/完成度/经验都挂在上面）→ **URL 一律不改**，
 *    改名必须走 `.deploy/push-chapters.js` 那套迁移，不能直接 mkdir/mv。
 * ⛔ 字段含义：no = 讲次序号（必须从 1 连续）｜title ≤ 10 字（卡片与浮层都用它）
 *    ｜desc 一句话（栏目页卡片）｜tags 3~6 个（中文别名 + 英文缩写 + 拼音首字母，搜索靠它）
 *    ｜nav = 可选，底部导航条用的更短标签（title 超过 6 字时给一个，否则导航条会被撑开）
 *    ｜min = 预计阅读分钟数（按正文汉字数 / 300 估算，改内容记得同步）
 *    ｜group = 可选，栏目页里的分组名（≤4 字）。不写就平铺；写了同一 group 的会归到一块
 * ==========================================================================*/

export const COLUMNS = [
  {
    key: 'ds',
    name: '数据结构',
    route: '/ds',
    dir: 'public/ds',
    icon: 'diagram-project',
    intro: '顺序存储与链式存储 · 每一讲都带可运行代码与图解',
    lectures: [
      { no: 1, group: '基础', file: 'Day02-时间空间复杂度.html', title: '时间与空间复杂度', nav: '复杂度', icon: 'stopwatch',
        desc: '别被大 O 骗了 · 复杂度分析入门', min: 4,
        tags: ['复杂度', '大O', 'bigO', 'fzd'] },
      { no: 2, group: '基础', file: 'Day03-顺序表.html', title: '顺序表', icon: 'list',
        desc: '数组式存储 · 增删改查与均摊代价', min: 7,
        tags: ['顺序表', '数组', 'array', 'sxb'] },
      { no: 3, group: '链表', file: 'Day04-单链表.html', title: '单链表', icon: 'link',
        desc: '单向链式结构 · 指针操作与二级指针', min: 23,
        tags: ['单链表', '指针', 'linkedlist', 'dlb'] },
      { no: 4, group: '链表', file: 'Day05-双链表.html', title: '双链表', icon: 'code-branch',
        desc: '双向链式结构 · 前驱后继与哨兵', min: 20,
        tags: ['双链表', '前驱后继', 'doubly', 'slb'] },
      { no: 5, group: '链表', file: 'Day06-循环链表.html', title: '循环链表', icon: 'repeat',
        desc: '环形链式结构 · 约瑟夫问题', min: 20,
        tags: ['循环链表', '约瑟夫', 'josephus', 'xhlb'] },
      { no: 6, group: '链表', file: 'Day07-综合复习.html', title: '四表归一 · 六道例题', nav: '综合复习', icon: 'layer-group',
        desc: '总表 + 6 道真题精讲 · 每步都有解释', min: 30,
        tags: ['复习', '真题', '例题', 'fx'] },
      { no: 7, group: '栈与队列', file: 'Day08-栈.html', title: '栈', nav: '栈', icon: 'layer-group',
        desc: '后进先出 · 顺序栈/链栈 · 括号匹配 · 表达式求值 · 调用栈',
        min: 16,
        tags: ['栈', 'LIFO', '后进先出', '顺序栈', '链栈', '括号匹配', '表达式求值', '调用栈', 'zhan'] },
      { no: 8, group: '栈与队列', file: 'Day09-队列.html', title: '队列', nav: '队列', icon: 'arrow-right-arrow-left',
        desc: '先进先出 · 循环队列（可交互）· 双端队列 · 单调队列',
        min: 17,
        tags: ['队列', 'FIFO', '先进先出', '循环队列', '假溢出', '双端队列', '单调队列', 'duilie'] },
      { no: 9, group: '栈与队列', file: 'Day10-栈队列综合.html', title: '栈队列综合 · 六道例题', nav: '综合', icon: 'list-check',
        desc: '出栈序列 · 最小栈 · 双栈队列 · 单调栈 · 最长括号',
        min: 32,
        tags: ['综合', '例题', '出栈序列', '最小栈', '单调栈', '最长有效括号', '单调队列', 'zh'] },
    ],
  },
  {
    key: 'co',
    name: '计算机组成原理',
    route: '/co',
    dir: 'public/co',
    icon: 'microchip',
    intro: '从五大部件到存储系统 · 每讲都有可动手的演示',
    lectures: [
      { no: 1, file: '01-计算机是什么.html', title: '计算机是什么', icon: 'microchip',
        desc: '五大部件 · 取指四步 · 性能指标 · 两个可交互演示', min: 35,
        tags: ['冯诺依曼', '五大部件', '取指', 'CPU', 'fnme'] },
      { no: 2, file: '02-数据表示.html', title: '数据表示', icon: 'calculator',
        desc: '原码/反码/补码 · 溢出与移位 · IEEE 754（两个可交互工具）', min: 29,
        tags: ['原码', '补码', '浮点', 'IEEE754', 'bm'] },
      { no: 3, file: '03-运算器.html', title: '运算器', icon: 'plus-minus',
        desc: '半加器/全加器 · 超前进位 · 加减法器（可交互）· 乘除法为什么慢', min: 29,
        tags: ['加法器', 'ALU', '进位', '乘法', 'jsq'] },
      { no: 4, file: '04-存储系统.html', title: '存储系统', icon: 'memory',
        desc: 'SRAM/DRAM · 刷新与地址复用 · 芯片扩展（可交互）· 交叉存储', min: 25,
        tags: ['SRAM', 'DRAM', '缓存', '芯片扩展', 'cc'] },
    ],
  },
  {
    key: 'cn',
    name: '计算机网络',
    route: '/cn',
    dir: 'public/cn',
    icon: 'network-wired',
    intro: '从分层模型到以太网 · 一路讲到能看懂抓包',
    lectures: [
      { no: 1, file: '01-网络是什么.html', title: '网络是什么', icon: 'network-wired',
        desc: '协议三要素 · 五层模型 · 封装演示（可交互）', min: 24,
        tags: ['分层', '协议', '封装', 'OSI', 'fc'] },
      { no: 2, file: '02-性能指标.html', title: '性能指标', icon: 'gauge-high',
        desc: '带宽 / 时延 / RTT · 时延计算器（可交互）', min: 15,
        tags: ['带宽', '时延', 'RTT', '吞吐量', 'dk'] },
      { no: 3, file: '03-物理层与链路层.html', title: '物理层与链路层', nav: '物理层', icon: 'wave-square',
        desc: '编码波形（可交互）· 帧解剖 · CRC · MAC', min: 15,
        tags: ['编码', '曼彻斯特', 'CRC', 'MAC', '帧'] },
      { no: 4, file: '04-以太网与交换机.html', title: '以太网与交换机', nav: '以太网', icon: 'sitemap',
        desc: 'CSMA/CD · 交换机自学习（可交互）· VLAN · ARP', min: 57,
        tags: ['CSMA/CD', 'ARP', 'VLAN', '交换机', 'MAC'] },
    ],
  },
  {
    key: 'os',
    name: '操作系统',
    route: '/os',
    dir: 'public/os',
    icon: 'server',
    intro: '从裸机到并发控制 · 每个状态机都能自己点一遍',
    lectures: [
      { no: 1, file: '01-操作系统是什么.html', title: '操作系统是什么', nav: '操作系统', icon: 'server',
        desc: '两个身份 · 四大特征 · 用户态内核态 · 系统调用全过程（可交互）· CPU 利用率计算器', min: 36,
        tags: ['内核', '系统调用', '用户态', '中断', 'nh'] },
      { no: 2, file: '02-进程与线程.html', title: '进程与线程', icon: 'diagram-successor',
        desc: 'PCB · 五状态机（可交互）· fork 与写时复制 · 上下文切换 · 线程共享/独享（可交互）', min: 33,
        tags: ['进程', '线程', 'PCB', 'fork', 'jc'] },
      { no: 3, file: '03-CPU调度.html', title: 'CPU 调度', icon: 'scale-balanced',
        desc: '六个指标 · 甘特图 · FCFS/SJF/HRRN/优先级/RR/MLFQ · 调度模拟器（可交互）', min: 31,
        tags: ['调度', 'FCFS', 'SJF', 'RR', '时间片', 'dd'] },
      { no: 4, file: '04-同步与互斥.html', title: '同步与互斥', icon: 'lock',
        desc: '丢更新现场（可交互）· 单/双标志 · Peterson · TSL · 信号量 P/V（可交互）· 管程', min: 33,
        tags: ['信号量', '互斥', '同步', 'Peterson', '死锁'] },
    ],
  },
];

/** 按 key 取专栏（取不到返回 null，别抛错——侧边栏配置可能比清单旧） */
export function columnOf(key) {
  return COLUMNS.find((c) => c.key === key) || null;
}

/** 讲次的完整地址（栏目页卡片、总目录页、浮层都用它，避免各写一遍 '/ds/' + file） */
export function hrefOf(col, lec) {
  return col.route + '/' + lec.file;
}

/** 拍平成一维（总目录搜索、索引 json 用） */
export function allLectures() {
  const out = [];
  for (const col of COLUMNS) {
    for (const lec of col.lectures) {
      out.push({ ...lec, colKey: col.key, colName: col.name, route: col.route, href: hrefOf(col, lec) });
    }
  }
  return out;
}

/** 按 group 分组（保持清单顺序；没写 group 的归到空名组，栏目页就不显示分组标题） */
export function groupedLectures(col) {
  if (!col) return [];
  const out = [];
  for (const lec of col.lectures) {
    const name = lec.group || '';
    let g = out.find((x) => x.name === name);
    if (!g) { g = { name, items: [] }; out.push(g); }
    g.items.push(lec);
  }
  return out;
}

/** 讲次总数（栏目页副标题「共 N 讲」用） */
export function countOf(key) {
  const col = columnOf(key);
  return col ? col.lectures.length : 0;
}
