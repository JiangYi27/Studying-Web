/**
 * 全局致命错误状态：组件渲染异常 / 未捕获错误都汇总到这里，
 * 由 App.vue 显示友好兜底页，避免整个应用白屏。
 */
import { ref } from 'vue';

export const fatalError = ref(null);

const MAX_KEEP = 8;
const recent = [];

/** 记录一次错误；相同消息 2 秒内不重复刷屏 */
export function raiseFatalError(err, info = '') {
  const message = (err && err.message) || String(err || '未知错误');
  const now = Date.now();
  const last = recent[recent.length - 1];
  if (!last || last.message !== message || now - last.at > 2000) {
    recent.push({ message, at: now });
    if (recent.length > MAX_KEEP) recent.shift();
    console.error('[app] 未捕获错误：', err, info);
  }
  fatalError.value = { message, info, at: now };
}

export function clearFatalError() {
  fatalError.value = null;
}
