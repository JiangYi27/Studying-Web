/**
 * 全局导航辅助模块
 * 避免在 stores / utils 中直接 import router 导致循环依赖。
 */
let _router = null;

export function setRouter(r) {
  _router = r;
}

export function navigate(path) {
  if (_router) {
    _router.push(path);
  } else {
    window.location.href = path;
  }
}

export function replace(path) {
  if (_router) {
    _router.replace(path);
  } else {
    window.location.replace(path);
  }
}