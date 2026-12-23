/**
 * 学习提醒模块
 *
 * 设置页「学习提醒」开启后，到点（reminderTime）触发浏览器系统通知。
 * 说明：当前无后端推送，提醒在「页面打开期间」通过 Notification API 触发，
 * 并会请求一次系统通知权限。若浏览器不支持或未授权，则提示静默跳过。
 */

let timer = null;

function notify(cb) {
  // 浏览器不支持通知直接忽略
  if (!('Notification' in window)) { cb && cb('此浏览器不支持通知提醒'); return; }
  // 请求权限（已授权则跳过）
  if (Notification.permission === 'default') {
    Notification.requestPermission().then((p) => {
      if (p === 'granted') fire();
    });
    return;
  }
  if (Notification.permission === 'granted') fire();
}

function fire() {
  try {
    new Notification('lab研习室 · 学习提醒', {
      body: '该学习了，休息一下记得继续坚持。',
      icon: '/image/logo/logo-english.png',
      tag: 'study-reminder',
    });
  } catch (_) { /* ignore */ }
}

function parseTime(t) {
  // 兼容 "19:00" / "19:45:30"
  const parts = (t || '').split(':').map((n) => parseInt(n, 10) || 0);
  return { h: parts[0] || 0, m: parts[1] || 0, s: parts[2] || 0 };
}

// 每分钟检查一次，若当前时:分与设定一致则触发（页面存活期间有效）
export function startStudyReminder(reminderTime, enabled = true) {
  stopStudyReminder();
  if (!enabled) return;
  const target = parseTime(reminderTime);
  const check = () => {
    const now = new Date();
    if (now.getHours() === target.h && now.getMinutes() === target.m) {
      notify();
    }
  };
  check();
  timer = setInterval(check, 60 * 1000);
}

export function stopStudyReminder() {
  if (timer) { clearInterval(timer); timer = null; }
}