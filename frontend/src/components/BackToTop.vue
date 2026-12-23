<template>
  <transition name="btt-fade">
    <button
      v-if="show"
      type="button"
      class="back-to-top"
      :aria-label="'回到页面顶部'"
      :title="'回到顶部'"
      @click="backToTop"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
    </button>
  </transition>
</template>

<script>
const CONTAINER_SELECTORS = ['.app-shell .shell-content', '.app-shell .content-pane'];

export default {
  name: 'BackToTop',
  data() {
    return { show: false, threshold: 240 };
  },
  mounted() {
    this.onScroll = () => {
      this.show = this.currentScrollTop() > this.threshold;
    };
    window.addEventListener('scroll', this.onScroll, { passive: true });
    this.bindContainers();
    this.onScroll();
  },
  beforeUnmount() {
    window.removeEventListener('scroll', this.onScroll);
    if (this.scrollEls) {
      this.scrollEls.forEach((el) => el.removeEventListener('scroll', this.onScroll));
    }
  },
  methods: {
    bindContainers(attempts = 0) {
      if (attempts > 10) return;
      this.scrollEls = [];
      CONTAINER_SELECTORS.forEach((sel) => {
        const el = document.querySelector(sel);
        if (el) {
          el.addEventListener('scroll', this.onScroll, { passive: true });
          this.scrollEls.push(el);
        }
      });
      if (!this.scrollEls.length) {
        setTimeout(() => this.bindContainers(attempts + 1), 60);
      }
    },
    currentScrollTop() {
      let max = window.scrollY || document.documentElement.scrollTop || 0;
      (this.scrollEls || []).forEach((el) => {
        if (el.scrollTop > max) max = el.scrollTop;
      });
      return max;
    },
    backToTop() {
      const target = (this.scrollEls || []).find((el) => el.scrollTop > 0) || null;
      const useSmooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (target) {
        target.scrollTo({ top: 0, behavior: useSmooth ? 'smooth' : 'auto' });
      } else {
        window.scrollTo({ top: 0, behavior: useSmooth ? 'smooth' : 'auto' });
      }
    },
  },
};
</script>

<style scoped>
.back-to-top {
  position: fixed;
  right: 22px;
  bottom: 146px; /* 上移约120px，避开右下角音乐播放器浮动动效 */
  z-index: 1200;
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  border: none;
  border-radius: 50%;
  cursor: pointer;
  color: #fff;
  background: var(--accent, #4338ca);
  box-shadow: 0 8px 22px rgba(18, 44, 65, 0.28);
  transition: transform 160ms ease, background 160ms ease, box-shadow 160ms ease;
  -webkit-tap-highlight-color: transparent;
}
.back-to-top:hover {
  transform: translateY(-3px);
  background: var(--accent-dark, #372fa8);
  box-shadow: 0 12px 26px rgba(18, 44, 65, 0.34);
}
.back-to-top:active { transform: translateY(0); }

.btt-fade-enter-active, .btt-fade-leave-active { transition: opacity 200ms ease, transform 200ms ease; }
.btt-fade-enter-from { opacity: 0; transform: translateY(12px); }
.btt-fade-leave-to { opacity: 0; transform: translateY(12px); }
</style>