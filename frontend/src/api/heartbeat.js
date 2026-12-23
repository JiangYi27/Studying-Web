/**
 * 在线心跳（后台「当前在线」的数据源）
 *
 * 与学习计时完全解耦：只要用户打开着站点，就每 60 秒向后端打一次点。
 * 后端 UPSERT 到 online_users 表，5 分钟内有点即算在线。
 *
 * 设计要点：
 * - 只在「已登录进入应用」后启动（由 AppShell 调用），登录页不打点。
 * - 页面隐藏时**降频**而不是停止：用户切到别的标签仍算在线（他还开着这个站）。
 * - 失败静默：心跳是附加能力，绝不能弹提示打扰用户。
 * - 每 60 秒一次足够 —— 在线窗口是 5 分钟，抖动一两次不影响判定。
 */
import http from '@/api/http';

const INTERVAL_MS = 60 * 1000;
let timer = null;

function beat() {
  // 不打 await 阻塞；失败静默（写请求走 http 会带 CSRF）
  http('/api/heartbeat', { method: 'POST', body: {} }).catch(() => {});
}

/** 启动心跳（幂等，重复调用不会叠加定时器） */
export function startHeartbeat() {
  if (timer) return;
  beat(); // 立即打一次，避免"刚进来要等 1 分钟才显示在线"
  timer = setInterval(beat, INTERVAL_MS);
}

/** 停止心跳（登出/离开应用时调用） */
export function stopHeartbeat() {
  if (timer) clearInterval(timer);
  timer = null;
}
