/**
 * 十级等级体系 · 唯一数据源（2026-11-24）
 *
 * 称号、徽章图片、色值全部取自 public/image/badges/badge-system.html 的设计说明，
 * 数字材质样式在 TierBadge.vue 的 .rank-num.lv1 ~ .lv10 中按同一份规则实现。
 *
 * ⚠️ 这里的经验曲线与 models/expModel.js 同源：按旧 50 级制的「每 5 级并 1 级」累计，
 *    老用户按 totalExp 自然重算，不掉级、不跳级。改曲线必须两处一起改。
 */

export const LEVEL_CAP = 10;

/** 每级升到下一级所需经验（= 旧 5 级累计） */
export const EXP_NEEDS = [300, 450, 650, 900, 1200, 1500, 2000, 2000, 2500, 2500];

/**
 * name  = HTML 中的完整称号
 * short = 称号的后半段，用于段位节点这类窄位置
 * file  = public/image/badges/ 下的 1024×1024 透明 PNG
 * color / center / numColor = HTML 色值表（主色 / 中心底色 / 数字文字色）
 */
export const LEVELS = [
  { level: 1,  name: '青铜·新芽', short: '新芽', file: 'lv01.png', color: '#5A4839', center: '#F2E2C3', numColor: '#3a342a',
    mat: '哑光暗铜单环', band: '嫩芽浮雕', gem: '2 颗无光青铜', note: '唯一的入门档：单环、双节点、中心一株嫩芽。',
    meaning: '嫩芽破土，象征一切从零开始——先扎根，才谈得上生长。' },
  { level: 2,  name: '铁灰·双叶', short: '双叶', file: 'lv02.png', color: '#9B9B9D', center: '#EDEDED', numColor: '#3a342a',
    mat: '拉丝钢双环', band: '双叶 V 形纹', gem: '4 颗纯金属菱锥', note: '第一次四节点齐备，但仍不镶石，克制。',
    meaning: '双叶舒展，代表日复一日的记录与积累，已长出自己的枝节。' },
  { level: 3,  name: '白银·星芒', short: '星芒', file: 'lv03.png', color: '#C6C6CA', center: '#DFDEE2', numColor: '#3a342a',
    mat: '抛光银双环', band: '八组刻度 + 四角星', gem: '4 颗白水晶', note: '首次出现晶体，开始有质感。',
    meaning: '星芒初现，寓意沉下去的努力开始发光，努力终于有了方向。' },
  { level: 4,  name: '黄金·火焰', short: '火焰', file: 'lv04.png', color: '#C08D52', center: '#E7DACE', numColor: '#3a342a',
    mat: '暖金双环', band: '火舌浮雕', gem: '4 颗琥珀', note: '色温转暖，全系列暖感最强的一张。',
    meaning: '火舌向上，象征热情被点燃——学习从「要坚持」变成「停不下」。' },
  { level: 5,  name: '翡翠·羽翼', short: '羽翼', file: 'lv05.png', color: '#083919', center: '#DADAD7', numColor: '#3a342a',
    mat: '银环 + 深绿珐琅', band: '羽翼纹外展', gem: '4 颗祖母绿', note: '首次用珐琅填色，气质转向优雅。',
    meaning: '羽翼外展，寓意根基已稳，可以离开扶手，飞向更远的地方。' },
  { level: 6,  name: '铂金·水晶', short: '水晶', file: 'lv06.png', color: '#A5C0D5', center: '#D2E1EE', numColor: '#3a342a',
    mat: '冷铂金 + 晶齿外缘', band: '冰晶棱面', gem: '4 颗冰蓝晶体', note: '色温拉到最冷，作为过渡档。',
    meaning: '冰晶澄澈，代表心境沉淀、思路清明，跨过浮躁进入通透期。' },
  { level: 7,  name: '蓝宝石·盾纹', short: '盾纹', file: 'lv07.png', color: '#232F82', center: '#E0E2EA', numColor: '#3a342a',
    mat: '金环 + 藏蓝珐琅', band: '纹章盾 + 小尖角', gem: '4 颗蓝宝石', note: '深色珐琅配金，权威与庄重。',
    meaning: '盾纹守护，象征学识已成铠甲，能从容面对更难的挑战。' },
  { level: 8,  name: '黑曜·星轨', short: '星轨', file: 'lv08.png', color: '#373153', center: '#E3E3E9', numColor: '#3b3428',
    mat: '黑曜 + 靛紫星尘', band: '星图刻度 + 三条轨道', gem: '4 颗紫蓝晶体', note: '暗而丰富：近黑底上叠靛紫光泽与金色星尘。',
    meaning: '星轨流转，寓意把零散知识连成自己的体系，夜空中有了坐标。' },
  { level: 9,  name: '白金·钻石', short: '钻石', file: 'lv09.png', color: '#B5976E', center: '#E6E6E5', numColor: '#3b3428',
    mat: '白金双环 + 月桂花丝', band: '月桂叶 + 细金轨', gem: '4 颗小钻', note: '全套最亮，但刻意不加光环，把后缀留给顶级。',
    meaning: '月桂加冕，代表长久打磨后的璀璨——实力已被看见，无需声张。' },
  { level: 10, name: '紫曜·王冠', short: '王冠', file: 'lv10.png', color: '#A5836F', center: '#E5E3E7', numColor: '#3b3428',
    mat: '白金三层环 + 冠饰', band: '冠纹 + 紫宝嵌点', gem: '4 颗大紫晶 + 钻环', note: '全套最高：紫金、冠饰、光环三件套齐上。',
    meaning: '王冠加冕，象征登顶与传承——你已成为别人抬头看见的路标。' },
];

/** 等级 → 该级资料（越界钳到 1~10） */
export function levelInfo(level) {
  const lv = Math.max(1, Math.min(LEVEL_CAP, Number(level) || 1));
  return LEVELS[lv - 1];
}

/** 等级 → 徽章图片 URL（public 静态目录） */
export function badgeUrl(level) {
  return `/image/badges/${levelInfo(level).file}`;
}

/** 每级所需经验（供 HUD 复用） */
export function getExpForLevel(level) {
  const lv = Math.max(1, Math.min(LEVEL_CAP, Number(level) || 1));
  return EXP_NEEDS[lv - 1];
}
