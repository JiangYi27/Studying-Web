'use strict';
/**
 * 给 Express 4 的 Router 补上「async 错误自动进错误中间件」。
 *
 * 为什么需要：Express 4 不会捕获 async handler 的 rejected promise。
 * routes 里有上百个 `router.get('/x', async (req,res)=>{...})`，
 * 一旦里面 throw（查库失败、字段缺失…），请求会**一直挂着**，
 * 前端只能等 15 秒超时，服务端只留下一条 unhandledRejection 日志。
 *
 * 做法：在挂载前遍历 router 的 layer，把 handler 包一层 try/catch + .catch(next)。
 * 只包「非错误中间件」（arity < 4），保留原函数名与参数个数，避免影响 Express 分派。
 *
 * ⚠️ 不改变任何业务逻辑；handler 抛错后的行为从「挂起」变成「走全局错误中间件」。
 */

function wrapRouterAsync(router, seen = new Set()) {
  // ⚠️ Express 的 Router 是**函数对象**（typeof 为 'function'，不是 'object'）——
  // 只判断 object 会把整个入口直接挡掉，包装看起来"生效"其实一个都没包。
  if (!router || (typeof router !== 'object' && typeof router !== 'function')) return router;
  if (seen.has(router)) return router;
  seen.add(router);

  const stack = Array.isArray(router.stack) ? router.stack.slice() : [];
  for (const layer of stack) {
    // 1) 普通路由：layer.route.stack 里是真正的 handler
    if (layer.route && Array.isArray(layer.route.stack)) {
      for (const h of layer.route.stack) {
        h.handle = wrapFn(h.handle);
      }
    }
    // 2) 子 router / 路由级中间件：layer.handle 自身带 stack
    if (layer.handle && Array.isArray(layer.handle.stack)) {
      wrapRouterAsync(layer.handle, seen);
    }
  }
  return router;
}

function wrapFn(fn) {
  if (typeof fn !== 'function' || fn.__asyncWrapped) return fn;
  // 错误中间件（4 个参数）不包：它本来就靠 next(err) 触发
  if (fn.length >= 4) return fn;

  const wrapped = function wrappedAsyncHandler(req, res, next) {
    let ret;
    try {
      ret = fn(req, res, next);
    } catch (e) {
      next(e);
      return;
    }
    if (ret && typeof ret.then === 'function') {
      ret.catch(next);
    }
  };
  wrapped.__asyncWrapped = true;
  // 保留原函数名，方便排查（wrappedAsyncHandler 会把所有路由都叫同一个名字）
  try { Object.defineProperty(wrapped, 'name', { value: fn.name || 'wrappedAsyncHandler' }); } catch (_) { /* ignore */ }
  return wrapped;
}

module.exports = { wrapRouterAsync };
