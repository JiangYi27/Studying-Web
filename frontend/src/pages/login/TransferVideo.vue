<template>
  <!--
    登录成功 → 主页的过渡：全屏播 /video/transfer.mp4，播完自动进入。
    ⛔ 不再用 canvas 逐帧绘制：那等于每帧把 2560×1440 的帧 drawImage 到全屏 canvas，
       平板 DPR2 一帧最多 300 万像素，是实际卡顿源之一。
    直接让 <video> 铺满即可：不写 controls 属性就不会有进度条/播放/音量按钮，
    muted + playsinline + disablepictureinpicture + pointer-events:none 挡住控件残留与长按菜单。
  -->
  <div class="transfer-overlay">
    <video
      ref="videoEl"
      class="transfer-video"
      :src="videoSrc"
      muted
      playsinline
      preload="auto"
      disablepictureinpicture
      controlslist="nodownload nofullscreen noremoteplayback"
      @playing="onPlaying"
      @ended="finish"
      @error="finish"
    ></video>
  </div>
</template>

<script>
import { TRANSFER_VIDEO_SRC } from '@/lib/transferVideo';

export default {
  name: 'TransferVideo',
  emits: ['finished'],
  data() {
    return {
      // 必须与预取 URL 完全一致（含 ?v=），否则预取白做
      videoSrc: TRANSFER_VIDEO_SRC,
      // 视频坏了/加载不起来时绝不把用户卡在过渡页
      watchdog: null,
      started: false,
      firstFrameTimer: null,
      finished: false,
    };
  },
  mounted() {
    this.watchdog = setTimeout(() => this.finish(), 20000);
    // 2.5 秒还没真正开播就放行，避免弱网下黑屏干等
    this.firstFrameTimer = setTimeout(() => {
      if (!this.started) this.finish();
    }, 2500);
    this.startPlay();
  },
  beforeUnmount() {
    clearTimeout(this.watchdog);
    clearTimeout(this.firstFrameTimer);
    const v = this.$refs.videoEl;
    if (v) {
      v.pause();
      v.removeAttribute('src');
      v.load();
    }
  },
  methods: {
    onPlaying() {
      this.started = true;
      clearTimeout(this.firstFrameTimer);
      this.firstFrameTimer = null;
    },
    startPlay() {
      const v = this.$refs.videoEl;
      if (!v) return this.finish();
      // 无音轨 + muted，浏览器一律允许静音自动播放；极端策略被拒时直接放行
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => this.finish());
      }
    },
    finish() {
      if (this.finished) return;
      this.finished = true;
      clearTimeout(this.watchdog);
      clearTimeout(this.firstFrameTimer);
      this.$emit('finished');
    },
  },
};
</script>

<style scoped>
.transfer-overlay {
  position: fixed;
  inset: 0;
  z-index: 100000;
  background: #000;
  overflow: hidden;
}
/* 原生 video 直接可见，浏览器合成器负责铺满；pointer-events:none 避免长按菜单 */
.transfer-video {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
  background: #000;
}
</style>
