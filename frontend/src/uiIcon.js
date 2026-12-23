// 图标 sprite 引用（2026-12-10 全站 Font Awesome → SVG 改造）。
// sprite = public/icons/nav-icons.svg；symbol id = i-<FA名>，少数语义合并走 ALIAS。
// 用法：iconHref("fire") → "/icons/nav-icons.svg#i-fire"
const ALIAS = Object.freeze({
  'circle-check': 'check-circle',
  'circle-info': 'info',
  'envelope': 'mail',
  'gear': 'settings',
  'house': 'home',
  'layer-group': 'layers',
  'magnifying-glass': 'search',
  'paper-plane': 'send',
  'wand-magic-sparkles': 'wand',
});

export function iconId(name) {
  if (!name) return '';
  const n = String(name).replace(/^fa-(solid|regular|brands)\s+/, '').replace(/^fa-/, '');
  return ALIAS[n] || n;
}

export function iconHref(name) {
  const id = iconId(name);
  return id ? `/icons/nav-icons.svg#i-${id}` : '';
}

export function iconClass(name, extra) {
  return 'ui-svg' + (extra ? ' ' + extra : '');
}
