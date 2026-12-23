import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import { loadCsrfToken } from '@/api/http';
import { startNetworkWatch } from '@/network/watchNetwork';
import '@/base.css';
// 手机端触控尺寸修正（≤900px，桌面不受影响）
import '@/mobile-touch.css';
import BackToTop from '@/components/BackToTop.vue';
import { iconHref, iconId } from '@/lib/uiIcon';

const app = createApp(App);
// 兜底：onErrorCaptured 管组件树内的渲染异常，这里接住事件处理器等漏网的同步错误，
// 统一走 App.vue 的友好提示，避免白屏。
import { raiseFatalError } from '@/network/appError';
app.config.errorHandler = (err, _instance, info) => raiseFatalError(err, info);
// 图标 helper 挂全局：Options API 组件模板里也能直接用 iconHref()/iconId()
app.config.globalProperties.iconHref = iconHref;
app.config.globalProperties.iconId = iconId;
const pinia = createPinia();
app.use(pinia);
app.use(router);

// 全局「回到顶部」按钮：任意长文档/长页面滚动时自动浮现
app.component('BackToTop', BackToTop);

// 全局导航助手：供 stores / utils 使用（避免循环依赖）
import { setRouter } from '@/lib/nav';
setRouter(router);

// 预加载 CSRF token（登录页和后续 API 都需要）
loadCsrfToken();

// 全局网络状态机：登录页就开始监听，应用壳内显示横幅。
// 它只挂事件、不在正常状态下发请求，不会增加站点负担。
startNetworkWatch();

app.mount('#app');