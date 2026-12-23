/**
 * 一分钟单词 · 词族数据
 *
 * 设计原则（2026-12-01，用户提供的第一手经验）：
 *   人类记不住孤立单词，但记得住「一个规律 + 一串画面」。
 *   doglike / catlike / birdlike / childlike / dreamlike / piglike 六个词能在
 *   一分钟内记牢并保持数天，靠的不是重复，而是「同一个后缀 + 六个不同的画面」。
 *   所以每条数据必须同时具备三层：
 *     1) 拆得开  root + affix  —— 看见生词能猜
 *     2) 说得通  cn（字面义 → 常用义）
 *     3) 想得起  hook（一句能想象的画面，禁止抽象解释）
 *
 * ⛔ 写新词时 hook 不要写「表示……的」，那是词典不是记忆。
 *    要写「狗认主人，一辈子跟定你」这种能立刻出画面的句子，20 字以内。
 * ⛔ cn 用「字面义；常用义」，中间用中文分号，播放器会按分号切成两段分别强调。
 */

export const FAMILIES = [
  {
    id: 'like',
    affix: '-like',
    affixCn: '像……一样的',
    formula: '名词 + like',
    note: '先想「像什么一样」，中文几乎都是形容词。',
    tint: ['#6366f1', '#a855f7'],
    words: [
      { w: 'doglike', root: 'dog', rootCn: '狗', cn: '像狗一样的；忠诚的', hook: '狗认主人，一辈子跟定你', icon: 'dog' },
      { w: 'catlike', root: 'cat', rootCn: '猫', cn: '像猫一样的；悄无声息的', hook: '猫走路，一点声音都没有', icon: 'cat' },
      { w: 'birdlike', root: 'bird', rootCn: '鸟', cn: '像鸟一样的；轻盈敏捷的', hook: '鸟掠过水面，脚都没湿', icon: 'dove' },
      { w: 'childlike', root: 'child', rootCn: '孩子', cn: '像孩子一样的；天真的', hook: '孩子的眼睛，从不设防', icon: 'child' },
      { w: 'dreamlike', root: 'dream', rootCn: '梦', cn: '梦一般的；虚幻的', hook: '梦里跳下楼，居然会飞', icon: 'cloud-moon' },
      { w: 'piglike', root: 'pig', rootCn: '猪', cn: '像猪一样的；贪婪肮脏的', hook: '吃饱就躺，睡在泥里也香', icon: 'piggy-bank' },
      { w: 'godlike', root: 'god', rootCn: '神', cn: '神一般的；超凡的', hook: '一出手，全场屏住呼吸', icon: 'bolt' },
      { w: 'warlike', root: 'war', rootCn: '战争', cn: '好战的；尚武的', hook: '话还没说完，架势先摆好', icon: 'shield-halved' },
    ],
  },
  {
    id: 'proof',
    affix: '-proof',
    affixCn: '防……的',
    formula: '名词 + proof',
    note: 'proof 本义「挡得住」，所以是「防得住某样东西」。',
    tint: ['#0ea5e9', '#22d3ee'],
    words: [
      { w: 'waterproof', root: 'water', rootCn: '水', cn: '防水的', hook: '雨再大，包里的书还是干的', icon: 'droplet' },
      { w: 'fireproof', root: 'fire', rootCn: '火', cn: '防火的', hook: '火烧到门口，文件柜没事', icon: 'fire' },
      { w: 'bulletproof', root: 'bullet', rootCn: '子弹', cn: '防弹的', hook: '子弹打上去，只留一个白点', icon: 'shield-halved' },
      { w: 'soundproof', root: 'sound', rootCn: '声音', cn: '隔音的', hook: '隔壁在打鼓，你这边听不见', icon: 'volume-xmark' },
      { w: 'foolproof', root: 'fool', rootCn: '傻瓜', cn: '傻瓜都会用的；万无一失的', hook: '只按一个键，想错都难', icon: 'circle-check' },
      { w: 'shockproof', root: 'shock', rootCn: '震动', cn: '防震的', hook: '摔了三次，屏幕一道裂都没有', icon: 'mobile-screen' },
    ],
  },
  {
    id: 'free',
    affix: '-free',
    affixCn: '没有……的；免……的',
    formula: '名词 + free',
    note: 'free 不只是「自由」，放在名词后面是「免于、没有」。',
    tint: ['#10b981', '#34d399'],
    words: [
      { w: 'carefree', root: 'care', rootCn: '忧虑', cn: '无忧无虑的', hook: '没账单、没闹钟的那个暑假', icon: 'sun' },
      { w: 'duty-free', root: 'duty', rootCn: '税', cn: '免税的', hook: '机场那排店，烟酒最便宜', icon: 'bag-shopping' },
      { w: 'sugar-free', root: 'sugar', rootCn: '糖', cn: '无糖的', hook: '甜味还在，糖没了', icon: 'candy-cane' },
      { w: 'trouble-free', root: 'trouble', rootCn: '麻烦', cn: '无故障的；顺利的', hook: '用了三年，一次都没修过', icon: 'thumbs-up' },
      { w: 'stress-free', root: 'stress', rootCn: '压力', cn: '无压力的', hook: '手机静音，谁也别找我', icon: 'spa' },
      { w: 'smoke-free', root: 'smoke', rootCn: '烟', cn: '无烟的；禁烟的', hook: '整栋楼闻不到一点烟味', icon: 'ban-smoking' },
    ],
  },
  {
    id: 'out',
    affix: 'out-',
    affixCn: '超过；胜过',
    formula: 'out + 动词',
    note: 'out 是对着比的：比数量、比重量、比命长、比聪明。',
    tint: ['#f59e0b', '#fbbf24'],
    words: [
      { w: 'outnumber', root: 'number', rootCn: '数量', cn: '数量上超过', hook: '他们三个人，我们十个', icon: 'users' },
      { w: 'outweigh', root: 'weigh', rootCn: '称重', cn: '比……更重要', hook: '好处压过坏处，天平偏了', icon: 'scale-balanced' },
      { w: 'outlive', root: 'live', rootCn: '活', cn: '比……活得久', hook: '老狗走了，老屋还站着', icon: 'hourglass-half' },
      { w: 'outgrow', root: 'grow', rootCn: '长', cn: '长得穿不下了；不再适合', hook: '去年的鞋，今年塞不进去', icon: 'shoe-prints' },
      { w: 'outsmart', root: 'smart', rootCn: '聪明', cn: '智胜', hook: '不跟他硬拼，绕过去', icon: 'chess-knight' },
      { w: 'outrun', root: 'run', rootCn: '跑', cn: '跑得比……快', hook: '追不上，只能看背影', icon: 'person-running' },
    ],
  },
  {
    id: 'over',
    affix: 'over-',
    affixCn: '过度；过头',
    formula: 'over + 动词',
    note: 'over 一加，就是「做过头了」，带点贬义。',
    tint: ['#ef4444', '#fb7185'],
    words: [
      { w: 'overwork', root: 'work', rootCn: '工作', cn: '过度工作；使劳累过度', hook: '灯亮到凌晨三点还没关', icon: 'briefcase' },
      { w: 'oversleep', root: 'sleep', rootCn: '睡', cn: '睡过头', hook: '闹钟响七次，你按七次', icon: 'bed' },
      { w: 'overeat', root: 'eat', rootCn: '吃', cn: '吃撑；吃得过量', hook: '站起来得扶着桌子', icon: 'utensils' },
      { w: 'overcharge', root: 'charge', rootCn: '收费', cn: '要价过高；多收钱', hook: '同样的东西，多收你一倍', icon: 'money-bill-wave' },
      { w: 'overestimate', root: 'estimate', rootCn: '估计', cn: '高估', hook: '以为三天干完，干到第三周', icon: 'chart-line' },
      { w: 'overreact', root: 'react', rootCn: '反应', cn: '反应过度', hook: '洒了杯水，他跳了起来', icon: 'face-flushed' },
    ],
  },
  {
    id: 'under',
    affix: 'under-',
    affixCn: '不足；低于',
    formula: 'under + 动词 / 名词',
    note: '和 over- 正好是一对，考试最爱拿来对比。',
    tint: ['#0891b2', '#38bdf8'],
    words: [
      { w: 'underestimate', root: 'estimate', rootCn: '估计', cn: '低估', hook: '看着不起眼，结果最难缠', icon: 'arrow-down' },
      { w: 'underpay', root: 'pay', rootCn: '支付', cn: '少付工资；报酬过低', hook: '干三个人的活，拿半个人的钱', icon: 'coins' },
      { w: 'underweight', root: 'weight', rootCn: '体重', cn: '体重不足的', hook: '体检表上写着两个字：偏瘦', icon: 'weight-scale' },
      { w: 'underdeveloped', root: 'develop', rootCn: '发展', cn: '不发达的；发育不良的', hook: '路还是土路，一下雨就断', icon: 'seedling' },
      { w: 'underrate', root: 'rate', rootCn: '评价', cn: '低估；看轻', hook: '当年谁都没把他当回事', icon: 'star-half-stroke' },
      { w: 'undercooked', root: 'cook', rootCn: '煮', cn: '没煮熟的', hook: '咬开，里面还是红的', icon: 'drumstick-bite' },
    ],
  },
  {
    id: 'less',
    affix: '-less',
    affixCn: '没有……的；无……的',
    formula: '名词 + less',
    note: 'less = 少 → 少到没有。它和 -ful 是一组反义。',
    tint: ['#8b5cf6', '#c084fc'],
    words: [
      { w: 'homeless', root: 'home', rootCn: '家', cn: '无家可归的', hook: '一张纸箱，就是今晚的床', icon: 'house-crack' },
      { w: 'hopeless', root: 'hope', rootCn: '希望', cn: '绝望的；没希望的', hook: '灯全灭了，还等什么', icon: 'heart-crack' },
      { w: 'careless', root: 'care', rootCn: '小心', cn: '粗心的', hook: '钥匙又锁在屋里了', icon: 'triangle-exclamation' },
      { w: 'endless', root: 'end', rootCn: '尽头', cn: '无尽的；没完没了的', hook: '走廊一眼看不到头', icon: 'infinity' },
      { w: 'fearless', root: 'fear', rootCn: '恐惧', cn: '无所畏惧的', hook: '他先跳，别人再看', icon: 'shield' },
      { w: 'speechless', root: 'speech', rootCn: '说话', cn: '哑口无言的', hook: '张开嘴，一个字没出来', icon: 'comment-slash' },
    ],
  },
  {
    id: 'ful',
    affix: '-ful',
    affixCn: '充满……的',
    formula: '名词 + ful',
    note: 'ful 是「装满」。同一词根加 -ful 和加 -less，意思正好相反。',
    tint: ['#f97316', '#fdba74'],
    words: [
      { w: 'hopeful', root: 'hope', rootCn: '希望', cn: '抱有希望的', hook: '雨停了，他还在等天亮', icon: 'seedling' },
      { w: 'careful', root: 'care', rootCn: '小心', cn: '小心的；仔细的', hook: '端着一碗满到边上的汤', icon: 'hand' },
      { w: 'painful', root: 'pain', rootCn: '疼痛', cn: '痛苦的；令人疼痛的', hook: '碰一下，整个人缩起来', icon: 'bandage' },
      { w: 'powerful', root: 'power', rootCn: '力量', cn: '强大的；有力的', hook: '一推，门直接飞了', icon: 'bolt' },
      { w: 'forgetful', root: 'forget', rootCn: '忘记', cn: '健忘的', hook: '走进房间，忘了来干嘛', icon: 'brain' },
      { w: 'grateful', root: 'grate', rootCn: '感谢', cn: '感激的', hook: '那碗面，他记了很多年', icon: 'heart' },
    ],
  },
  {
    id: 'tele',
    affix: 'tele-',
    affixCn: '远；远距离',
    formula: 'tele + 词根',
    note: 'tele 是「远」。后面接什么词根，就是「远距离地做什么」。',
    tint: ['#2563eb', '#60a5fa'],
    words: [
      { w: 'telephone', root: 'phone', rootCn: '声音', cn: '电话', hook: '隔着千里，听见你的声音', icon: 'phone' },
      { w: 'television', root: 'vision', rootCn: '看', cn: '电视', hook: '坐在这儿，看见全世界', icon: 'tv' },
      { w: 'telescope', root: 'scope', rootCn: '看', cn: '望远镜', hook: '把星星拉近一点', icon: 'binoculars' },
      { w: 'telepathy', root: 'pathy', rootCn: '感受', cn: '心灵感应', hook: '你还没开口，我就懂了', icon: 'brain' },
      { w: 'telegram', root: 'gram', rootCn: '字', cn: '电报', hook: '几个字，走了一个星期', icon: 'envelope' },
      { w: 'telecommute', root: 'commute', rootCn: '通勤', cn: '远程办公', hook: '床到桌子，一共三步', icon: 'laptop-house' },
    ],
  },
  {
    id: 'phobia',
    affix: '-phobia',
    affixCn: '恐惧症',
    formula: '词根 + phobia',
    note: '前面的词根告诉你「怕什么」，认出一个就能猜一串。',
    tint: ['#be123c', '#f43f5e'],
    words: [
      { w: 'acrophobia', root: 'acro', rootCn: '高处', cn: '恐高症', hook: '天台边上，腿先软了', icon: 'mountain' },
      { w: 'claustrophobia', root: 'claustro', rootCn: '封闭空间', cn: '幽闭恐惧症', hook: '电梯门一关，心跳就飙', icon: 'door-closed' },
      { w: 'xenophobia', root: 'xeno', rootCn: '外来', cn: '排外；对外来者的恐惧', hook: '没见过的人，先当成威胁', icon: 'user-slash' },
      { w: 'hydrophobia', root: 'hydro', rootCn: '水', cn: '恐水症；狂犬病旧称', hook: '水就在面前，却不敢碰', icon: 'water' },
      { w: 'agoraphobia', root: 'agora', rootCn: '广场', cn: '广场恐惧症', hook: '人一多，就喘不上气', icon: 'people-group' },
    ],
  },
];

/** 每个词的停留秒数（含入场动画 + 阅读时间） */
export const PER_WORD = 6;
/** 片头：后缀亮起 + 公式 */
export const INTRO = 4.5;
/** 片尾：全族回看 */
export const OUTRO = 7;

export function totalSeconds(fam) {
  return Math.round((INTRO + fam.words.length * PER_WORD + OUTRO) * 10) / 10;
}

/** 「像狗一样的；忠诚的」→ ['像狗一样的', '忠诚的'] */
export function splitCn(cn) {
  return String(cn).split(/[；;]\s*/).filter(Boolean);
}
