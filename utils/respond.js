/**
 * 统一响应契约（P1 基建）
 * 成功：{ success: true, ...data }
 * 失败：{ success: false, code, message, error }   // error 与 message 同值，兼容旧前端 http 读取 data.error
 * 目标：新路由（auth 等）一律走本 helper，后续逐步收敛旧路由。
 */

/** 成功响应（默认 200） */
function ok(res, data) {
  return res.json(Object.assign({ success: true }, data || {}));
}

/** 创建成功（201） */
function created(res, data) {
  return res.status(201).json(Object.assign({ success: true }, data || {}));
}

/** 失败响应 */
function fail(res, status, code, message) {
  const msg = message || '请求失败';
  return res.status(status).json({ success: false, code: code || 'REQUEST_FAILED', message: msg, error: msg });
}

module.exports = { ok, created, fail };