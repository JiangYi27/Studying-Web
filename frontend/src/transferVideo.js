/**
 * 视频 URL 与预取逻辑的单一事实源。
 *
 * ⚠️ 换任何 /video/*.mp4 后必须改 VERSION，否则一年长缓存会让老用户继续播旧片。
 *    预取与 <video> 必须用**完全相同**的 URL（含 ?v=），否则缓存不命中。
 * ⚠️ 不要在登录页 mounted 时定时预取：那时季节视频（14~23MB）正在首屏下载，
 *    再并发拉 17MB 过渡视频会直接把首屏和 hero 视频一起拖卡（实测踩过）。
 *    只有用户点「开始学习」表达登录意图后才预取，且要等 hero 视频缓冲完成。
 */
const VIDEO_VERSION = '20261201';

export const TRANSFER_VIDEO_SRC = `/video/transfer.mp4?v=${VIDEO_VERSION}`;

/** 季节视频等静态视频统一带版本号，配合服务端 immutable 长缓存 */
export function versionedVideoSrc(path) {
  return `${path}?v=${VIDEO_VERSION}`;
}

let prefetched = false;
let waiting = false;

/** hero 视频还在首屏缓冲时，不能跟它抢带宽 */
function heroVideoBusy() {
  const v = document.querySelector('.login-hero-video');
  return !!v && v.readyState < 3; // HAVE_FUTURE_DATA
}

export function prefetchTransferVideo() {
  if (prefetched || waiting || typeof window === 'undefined') return;
  if (Math.min(window.innerWidth, window.innerHeight) <= 500) return; // 手机不播过渡视频，别白下
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;
  if (document.visibilityState !== 'visible') return;

  const run = () => {
    waiting = false;
    if (prefetched || document.visibilityState !== 'visible') return;
    prefetched = true;
    fetch(TRANSFER_VIDEO_SRC, {
      cache: 'force-cache',
      credentials: 'omit',
    }).catch(() => { /* 预取失败不影响登录，播放时按原路径取 */ });
  };

  if (heroVideoBusy()) {
    waiting = true;
    const v = document.querySelector('.login-hero-video');
    const onReady = () => {
      v.removeEventListener('canplay', onReady);
      v.removeEventListener('playing', onReady);
      run();
    };
    v.addEventListener('canplay', onReady);
    v.addEventListener('playing', onReady);
    // hero 视频加载失败时也要放行预取，别永远等下去
    setTimeout(() => { if (!prefetched) run(); }, 8000);
    return;
  }
  run();
}
