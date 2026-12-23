/**
 * 成就徽章图片映射（由 public/image/achievement/_manifest.json 生成）
 * 新增徽章图片后重新生成本文件；页面会在运行时再次读取 manifest 覆盖。
 * ⛔ id 与 badgeDefs.js 必须一致，id 是解锁记录的 key。
 */
export const ACHIEVEMENT_MEDALS = {
  first_step: { file: "first_step.png", rarity: "common", slug: "yangfanqihang" },
  five_done: { file: "five_done.png", rarity: "common", slug: "chukuiemenjing" },
  g_lexicon: { file: "g_lexicon.png", rarity: "common", slug: "cileiqiaojiang" },
  g_tense: { file: "g_tense.png", rarity: "common", slug: "shitaizhangkong" },
  level_5: { file: "level_5.png", rarity: "common", slug: "chulufengmang" },
  quiz_beginner: { file: "quiz_beginner.png", rarity: "common", slug: "tiaozhanzhe" },
  streak_3: { file: "streak_3.png", rarity: "common", slug: "xingxingzhihuo" },
  task_first: { file: "task_first.png", rarity: "common", slug: "shuodaozuodao" },
  bookmark_collector: { file: "bookmark_collector.png", rarity: "uncommon", slug: "shoucangjia" },
  early_bird: { file: "early_bird.png", rarity: "uncommon", slug: "zaoqideniaoer" },
  first_week: { file: "first_week.png", rarity: "uncommon", slug: "qirizhishi" },
  g_clause: { file: "g_clause.png", rarity: "uncommon", slug: "congjuzongheng" },
  g_syntax: { file: "g_syntax.png", rarity: "uncommon", slug: "jufajiangou" },
  night_owl: { file: "night_owl.png", rarity: "uncommon", slug: "yemaozi" },
  note_taker: { file: "note_taker.png", rarity: "uncommon", slug: "bijidaren" },
  quiz_scholar: { file: "quiz_scholar.png", rarity: "uncommon", slug: "manfenxueba" },
  streak_7: { file: "streak_7.png", rarity: "uncommon", slug: "qirizhiyue" },
  task_10: { file: "task_10.png", rarity: "uncommon", slug: "zhixingli" },
  ten_done: { file: "ten_done.png", rarity: "uncommon", slug: "xuehaiwuya" },
  twenty_done: { file: "twenty_done.png", rarity: "uncommon", slug: "jianrujiajing" },
  vocab_20: { file: "vocab_20.png", rarity: "uncommon", slug: "chujuciliang" },
  bookmark_master: { file: "bookmark_master.png", rarity: "rare", slug: "dianjiguancang" },
  daily_champion: { file: "daily_champion.png", rarity: "rare", slug: "mubiaodachengzhe" },
  first_half: { file: "first_half.png", rarity: "rare", slug: "xingzhibancheng" },
  forty_done: { file: "forty_done.png", rarity: "rare", slug: "banbijiangshan" },
  g_nonfinite: { file: "g_nonfinite.png", rarity: "rare", slug: "feiweiyuxingjia" },
  level_10: { file: "level_10.png", rarity: "rare", slug: "ronghuiguantong" },
  marathon: { file: "marathon.png", rarity: "rare", slug: "xueguiyouheng" },
  quiz_veteran: { file: "quiz_veteran.png", rarity: "rare", slug: "shenjingbaizhan" },
  streak_14: { file: "streak_14.png", rarity: "rare", slug: "banyuezhishi" },
  thirty_done: { file: "thirty_done.png", rarity: "rare", slug: "xiaoyousuocheng" },
  vocab_50: { file: "vocab_50.png", rarity: "rare", slug: "cihaishibei" },
  all_rounder: { file: "all_rounder.png", rarity: "epic", slug: "dengtangrushi" },
  centurion: { file: "centurion.png", rarity: "epic", slug: "ribuluoxuezhe" },
  combo_king: { file: "combo_king.png", rarity: "epic", slug: "shilianzhan" },
  fifty_done: { file: "fifty_done.png", rarity: "epic", slug: "yufalaoshou" },
  full_moon: { file: "full_moon.png", rarity: "epic", slug: "xuewuzhijing" },
  level_15: { file: "level_15.png", rarity: "epic", slug: "jinjiexingzhe" },
  level_20: { file: "level_20.png", rarity: "epic", slug: "xueshiyuanbo" },
  note_master: { file: "note_master.png", rarity: "epic", slug: "bididengshen" },
  quiz_ab: { file: "quiz_ab.png", rarity: "epic", slug: "wenrupanshi" },
  quiz_specialist: { file: "quiz_specialist.png", rarity: "epic", slug: "S-legend" },
  streak_30: { file: "streak_30.png", rarity: "epic", slug: "yueduzhixing" },
  streak_50: { file: "streak_50.png", rarity: "epic", slug: "wushitianchangpao" },
  task_30: { file: "task_30.png", rarity: "epic", slug: "gaoxiaoxingdongpai" },
  vocab_100: { file: "vocab_100.png", rarity: "epic", slug: "cihuidashi" },
  all_done: { file: "all_done.png", rarity: "legendary", slug: "dayuanman" },
  level_30: { file: "level_30.png", rarity: "legendary", slug: "yuyandashi" },
  quiz_whiz: { file: "quiz_whiz.png", rarity: "legendary", slug: "sanshilianzhan" },
  streak_100: { file: "streak_100.png", rarity: "legendary", slug: "bairizhuji" },
};

/** 图片命名与旧页面显示名不一致的，按图片 slug 统一口径 */
export const BADGE_NAME_FIX = {
  "level_10": "融会贯通",
  "full_moon": "学无止境",
  "level_30": "语言大师"
};

export function medalImage(id) {
  const m = ACHIEVEMENT_MEDALS[id];
  return m ? "/image/achievement/" + m.file : "";
}
