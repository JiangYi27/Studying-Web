<template>
  <div class="login-page-body" :class="{ 'dark-mode': darkMode }">
    <!-- 背景层：静态海报（手机）/ 视频（平板+桌面） + PNG + 遮罩 -->
    <!-- 手机不下 23MB 视频，改用竖版海报 login-bg/phone.webp（CSS 只在 ≤700px 显示） -->
    <div class="login-hero-poster" :style="heroPosterStyle"></div>
    <!-- 只加载当前季节那一个视频：其他三季完全不下载，省流量也省内存 -->
    <div v-if="videoEnabled" class="login-hero-videos" :style="heroVideoPosterStyle">
      <video
        class="login-hero-video"
        :class="{ active: videoReady }"
        :src="heroVideoSrc"
        autoplay muted loop playsinline preload="auto"
        @loadeddata="onVideoReady"
      ></video>
    </div>
    <img v-if="videoEnabled" class="login-hero-png" :src="overlaySrc" alt="">
    <div v-if="videoEnabled" class="login-hero-shade"></div>

    <!-- 完整英雄首页 -->
    <div v-show="showHero" id="loginHeroPage" class="login-hero-page">
      <nav class="login-nav">
        <a href="/" class="login-nav-logo" @click.prevent>
          <img class="login-logo-img" src="/image/logo/logo-english.png" alt="Logo" width="32" height="32">
          <span class="serif-accent">研习室</span>
        </a>

        <div class="login-nav-desktop">
          <div class="login-nav-pill">
            <a href="#" class="login-nav-link" @click.prevent="openIntro('mindmap')">思维导图</a>
            <a href="#" class="login-nav-link" @click.prevent="openIntro('features')">功能亮点</a>
            <a href="#" class="login-nav-link" @click.prevent="openIntro('faq')">常见问题</a>
            <a href="#" class="login-nav-link" @click.prevent="openIntro('about')">关于</a>
            <a href="#" class="login-nav-cta" @click.prevent="showAuth">开始学习</a>
          </div>
        </div>

        <button id="loginMenuBtn" class="login-menu-btn" :class="{ open: menuOpen }" aria-label="Menu" :aria-expanded="String(menuOpen)" @click="menuOpen = !menuOpen">
          <span class="login-menu-icons">
            <svg class="login-menu-icon login-menu-icon--open" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
            <svg class="login-menu-icon login-menu-icon--close" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </span>
        </button>

        <!-- 移动端汉堡菜单 -->
        <div class="login-menu-overlay" :class="{ open: menuOpen }" @click.self="menuOpen = false">
          <div class="login-menu-panel">
            <a href="#" class="login-menu-link" @click.prevent="openIntro('mindmap')">思维导图</a>
            <a href="#" class="login-menu-link" @click.prevent="openIntro('features')">功能亮点</a>
            <a href="#" class="login-menu-link" @click.prevent="openIntro('faq')">常见问题</a>
            <a href="#" class="login-menu-link" @click.prevent="openIntro('about')">关于</a>
            <a href="#" class="login-menu-cta" @click.prevent="showAuth">开始学习</a>
          </div>
        </div>
      </nav>

      <div class="login-hero-body">
        <div class="login-hero-badge"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book-open"/></svg> 英语语法 · 一站学到底</div>

        <h1 class="login-hero-heading">
          <span class="heading-line-1">研习一路风景</span><br>
          <span class="login-hero-heading-sub">织就一程流光</span>
        </h1>

        <p class="login-hero-sub">把每一个语法细节，慢慢变成你的语感。</p>

        <div class="login-hero-quote" aria-live="polite">
          <transition name="quote-fade" mode="out-in">
            <div :key="quoteIdx" class="quote-item">
              <span class="quote-en">{{ proverbs[quoteIdx].en }}</span>
              <span class="quote-zh">{{ proverbs[quoteIdx].zh }}</span>
            </div>
          </transition>
        </div>

        <form class="login-hero-form" novalidate @submit.prevent="showAuth">
          <input class="login-hero-email" type="email" placeholder="你的学习邮箱" v-model.trim="heroEmail">
          <button type="button" class="login-hero-cta" @click="showAuth">开始旅程</button>
        </form>

        <div class="login-hero-slogan">
          <span class="slogan-item is-on">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg><span>语法筑基</span>
          </span>
          <span class="slogan-sep"></span>
          <span class="slogan-item">
            <i class="slogan-aa">Aa</i><span>词汇积累</span>
          </span>
          <span class="slogan-sep"></span>
          <span class="slogan-item">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-comment-dots"/></svg><span>互动精进</span>
          </span>
          <span class="slogan-sep"></span>
          <span class="slogan-item">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-graduation-cap"/></svg><span>知行合一</span>
          </span>
          <span class="slogan-sep"></span>
          <span class="slogan-item">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-table-cells-large"/></svg><span>学习工具</span>
          </span>
        </div>
      </div>
    </div>

    <!-- 登录界面层：视频为底 + 左侧文字 + 右侧登录卡 -->
    <div v-show="!showHero" class="login-auth-page">
      <a href="/" class="login-auth-brand">
        <img class="login-logo-img" src="/image/logo/logo-english.png" alt="Logo" width="28" height="28">
        <span class="serif-accent">研习室</span>
      </a>

      <button type="button" class="login-back-btn" @click="showHeroView">
        <svg class="ui-svg fas" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回
      </button>

      <!-- 左侧文字区域 -->
      <aside class="login-auth-hero">
        <div class="hero-inner">
          <p class="login-auth-eyebrow">Learn with purpose</p>
          <h1 class="login-auth-h1">
            Think in <em>grammar.</em><br />
            Speak with clarity.
          </h1>
          <p class="login-auth-copy">
            从认知框架到实战应用，真正掌握英语的遣词造句。
            从第一个句子开始，逐步写出更地道、更准确的表达。
          </p>
          <div class="login-auth-meta">
            <span class="login-auth-meta-item"><span class="meta-dot"></span>Grammar foundations</span>
            <span class="login-auth-meta-item"><span class="meta-dot orange"></span>Real-world English</span>
          </div>
          <div class="login-auth-code-window" aria-label="英语句式示例">
            <div class="window-bar">
              <div class="window-dots"><span></span><span></span><span></span></div>
              <span>sentence.pattern</span>
              <span>01 / 12</span>
            </div>
            <pre class="auth-code"><span class="kw">Subject</span> + <span class="kw">Verb</span> + <span class="kw">Object</span>

<span class="fn">You</span> can <span class="fn">learn</span> grammar <span class="str">step by step.</span>

<span class="cm">// Small steps. Clear sentences.</span></pre>
          </div>
        </div>
      </aside>

      <!-- 右侧登录卡 -->
      <main class="login-auth-main">
        <div class="auth-panel">
          <div class="auth-heading" :class="{ 'is-compact': mode === 'register' }">
            <span class="auth-eyebrow">研习室 · YANXISHI</span>
            <!-- 注册卡字段多（账号/邮箱/验证码/密码/确认），标题和副标题会把卡片撑高，这里省掉 -->
            <template v-if="mode !== 'register'">
              <h2 id="authTitle">{{ panelTitle }}</h2>
              <p id="authSubtitle">{{ panelSubtitle }}</p>
            </template>
          </div>

          <div v-if="mode === 'login' || mode === 'register'" class="tabs" role="tablist">
            <button
              class="tab" :class="{ active: mode === 'login' }" type="button"
              @click="switchMode('login')">登录</button>
            <button
              class="tab" :class="{ active: mode === 'register' }" type="button"
              @click="switchMode('register')">注册</button>
          </div>

          <!-- 登录 -->
          <form v-if="mode === 'login'" class="form active" @submit.prevent="doLogin">
            <div class="field">
              <label for="loginUsername">账号或邮箱</label>
              <input
                id="loginUsername" v-model.trim="login.username" type="text"
                name="username"
                placeholder="输入账号或邮箱" autocomplete="username" required />
            </div>
            <div class="field">
              <label for="loginPassword">密码</label>
              <div class="input-wrap">
                <input
                  id="loginPassword" v-model="login.password" class="password-input"
                  :type="showLoginPwd ? 'text' : 'password'"
                  name="password"
                  placeholder="输入你的密码" autocomplete="current-password" required />
                <button class="toggle-password" type="button" aria-label="显示密码" @click="showLoginPwd = !showLoginPwd">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(showLoginPwd ? 'eye-slash' : 'eye')"/></svg>
                </button>
              </div>
            </div>
            <div class="form-row">
              <label class="check"><input v-model="login.remember" type="checkbox" /><span>记住我</span></label>
              <button type="button" class="form-link" @click="switchMode('forgot')">忘记密码？</button>
            </div>
            <button class="submit" type="submit" :disabled="submitting">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg>
              {{ submitting ? '登录中…' : '进入学习空间' }}
            </button>
            <div class="notice" :class="login.noticeType" aria-live="polite">{{ login.notice }}</div>
          </form>

          <!-- 注册 -->
          <form v-if="mode === 'register'" class="form active" @submit.prevent="doRegister">
            <div class="field">
              <label for="regUsername">账号</label>
              <input id="regUsername" v-model.trim="register.username" type="text"
                placeholder="设置登录账号" autocomplete="username" required />
            </div>
            <div class="field">
              <label for="regEmail">邮箱 <span class="req">*</span></label>
              <input id="regEmail" v-model.trim="register.email" type="email"
                placeholder="your@email.com" autocomplete="email" required />
            </div>

            <!-- 邮箱验证码：默认通路；右下角小按钮可换成邀请码（低调，不喧宾夺主） -->
            <div class="field" v-if="!register.useInvite">
              <label for="regCode" class="label-with-swap">
                <span>邮箱验证码</span>
                <button v-if="inviteEnabled" type="button" class="label-swap" title="改用邀请码注册"
                  @click="toggleRegisterChannel">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-left"/></svg>邀请码
                </button>
              </label>
              <div class="code-row">
                <input id="regCode" v-model.trim="register.emailCode" type="text" inputmode="numeric"
                  maxlength="6" placeholder="6 位数字" autocomplete="one-time-code" />
                <button type="button" class="code-btn"
                  :disabled="codeSending || codeCountdown > 0"
                  @click="sendRegisterCode">
                  {{ codeCountdown > 0 ? codeCountdown + ' 秒后重发' : (codeSending ? '发送中…' : '获取验证码') }}
                </button>
              </div>
            </div>

            <!-- 邀请码：快捷通路，填对直接注册，跳过邮件 -->
            <div class="field" v-else>
              <label for="regInvite" class="label-with-swap">
                <span>邀请码</span>
                <button v-if="inviteEnabled" type="button" class="label-swap" title="改用邮箱验证码注册"
                  @click="toggleRegisterChannel">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-left"/></svg>邮箱验证码
                </button>
              </label>
              <input id="regInvite" v-model.trim="register.invite" type="text"
                placeholder="填入邀请码，可跳过邮箱验证码" autocomplete="off" />
            </div>

            <div class="field">
              <label for="regPassword">密码</label>
              <div class="input-wrap">
                <input id="regPassword" v-model="register.password" class="password-input"
                  :type="showRegPwd ? 'text' : 'password'"
                  placeholder="至少 6 个字符" autocomplete="new-password" required />
                <button class="toggle-password" type="button" aria-label="显示密码" @click="showRegPwd = !showRegPwd">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(showRegPwd ? 'eye-slash' : 'eye')"/></svg>
                </button>
              </div>
            </div>
            <div class="field">
              <label for="regConfirm">确认密码</label>
              <div class="input-wrap">
                <input id="regConfirm" v-model="register.confirm" class="password-input"
                  :type="showRegPwd ? 'text' : 'password'"
                  placeholder="再次输入密码" autocomplete="new-password" required />
              </div>
            </div>
            <button class="submit" type="submit" :disabled="submitting">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-user-plus"/></svg>
              {{ submitting ? '创建中…' : '创建我的账号' }}
            </button>
            <div class="notice" :class="register.noticeType" aria-live="polite">{{ register.notice }}</div>
          </form>

          <!-- 忘记密码 -->
          <form v-if="mode === 'forgot'" class="form active" @submit.prevent="doForgot">
            <div class="field">
              <label for="forgotEmail">注册邮箱</label>
              <input id="forgotEmail" v-model.trim="forgot.email" type="email"
                placeholder="输入注册时使用的邮箱" autocomplete="email" required />
            </div>
            <button class="submit" type="submit" :disabled="submitting">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-send"/></svg>
              {{ submitting ? '发送中…' : '发送重置链接' }}
            </button>
            <button type="button" class="form-link back-link" @click="switchMode('login')">返回登录</button>
            <div class="notice" :class="forgot.noticeType" aria-live="polite">{{ forgot.notice }}</div>
          </form>

          <!-- 站点选择 -->
      <div v-if="mode === 'select-site'" class="form active select-site">
        <p class="select-hint">你有多个学习站点，选择要进入的一个：</p>
        <div class="site-cards">
          <button
            v-for="s in selectableSites" :key="s.key" type="button"
            class="site-card" @click="chooseSite(s)">

            <!-- 英语语法：书卷徽标 -->
            <span v-if="s.key === 'grammar'" class="site-logo-mark">
              <svg viewBox="0 0 52 52" width="52" height="52" fill="none" aria-hidden="true">
                <defs>
                  <linearGradient id="gmarkGrad" x1="0" y1="0" x2="52" y2="52" gradientUnits="userSpaceOnUse">
                    <stop stop-color="#f26b4f"/><stop offset="1" stop-color="#d9553d"/>
                  </linearGradient>
                </defs>
                <rect x="2" y="2" width="48" height="48" rx="13" fill="url(#gmarkGrad)"/>
                <path d="M26 34v-12c-3.2-1.8-7.4-1.9-10.8-.9v11.6c3.7-1.2 7.7-1.1 10.8.9z" fill="#fff"/>
                <path d="M26 34v-12c3.2-1.8 7.4-1.9 10.8-.9v11.6c-3.7-1.2-7.7-1.1-10.8.9z" fill="#fff" fill-opacity="0.82"/>
                <line x1="26" y1="22" x2="26" y2="33.4" stroke="#d9553d" stroke-width="1.5"/>
                <rect x="17.6" y="24.5" width="6.4" height="1.5" rx="0.75" fill="#d9553d"/>
                <rect x="17.6" y="27.4" width="3.9" height="1.5" rx="0.75" fill="#d9553d"/>
                <rect x="28" y="24.5" width="6.4" height="1.5" rx="0.75" fill="#d9553d"/>
                <rect x="28" y="27.4" width="3.9" height="1.5" rx="0.75" fill="#d9553d" fill-opacity="0.55"/>
              </svg>
            </span>

            <!-- 其它站点：回退图标 -->
            <span v-else class="site-logo-mark site-logo-mark--fallback">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(siteIcon(s.key))"/></svg>
            </span>

            <span class="site-card-body">
              <span class="site-name">{{ s.name }}</span>
              <span v-if="s.subtitle" class="site-subtitle">{{ s.subtitle }}</span>
            </span>
          </button>
        </div>
        <div class="notice" :class="select.noticeType" aria-live="polite">{{ select.notice }}</div>
      </div>
        </div>
      </main>
    </div>

    <!-- 介绍弹窗 -->
    <transition name="intro-fade">
      <div
        v-if="intro"
        class="intro-modal"
        role="dialog" aria-modal="true"
        tabindex="0" @keydown.esc="closeIntro"
      >
        <div class="intro-modal-backdrop" @click="closeIntro"></div>
        <div class="intro-modal-panel" :class="{ 'intro-modal-panel--wide': activeIntro === 'mindmap' }">
          <button class="intro-modal-close" type="button" @click="closeIntro" aria-label="关闭">✕</button>
          <p class="intro-modal-eyebrow">{{ intro.eyebrow }}</p>
          <h2 class="intro-modal-title">{{ intro.title }}</h2>
          <div class="intro-modal-body">
            <p v-if="intro.desc">{{ intro.desc }}</p>
            <p v-if="intro.descStrong" v-html="intro.descStrong"></p>

            <!-- 思维导图：手绘风美化预览（不内嵌完整界面） -->
            <div v-if="activeIntro === 'mindmap'" class="intro-mindmap-preview">
              <div class="mmp-top">
                <span class="mmp-badge"><svg class="ui-svg fas" aria-hidden="true"><use href="/icons/nav-icons.svg#i-diagram-project"/></svg> 8 大语法模块 · 200+ 知识点</span>
                <span class="mmp-hint"><svg class="ui-svg fas" aria-hidden="true"><use href="/icons/nav-icons.svg#i-magnifying-glass-plus"/></svg> 登录后支持缩放 · 点击展开</span>
              </div>
              <div class="mmp">
                <div class="mmp-root">
                  <svg class="ui-svg fas" aria-hidden="true"><use href="/icons/nav-icons.svg#i-seedling"/></svg>
                  <b>英语语法</b>
                  <small>总纲</small>
                </div>
                <div class="mmp-branches">
                  <div v-for="(b, i) in mindmapBranches" :key="b.name" class="mmp-row" :style="{ '--i': i }">
                    <span class="mmp-link"></span>
                    <span class="mmp-node" :class="'c' + (i % 4)"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(b.icon)"/></svg>{{ b.name }}</span>
                    <span v-for="l in b.leaves" :key="l" class="mmp-leaf">{{ l }}</span>
                  </div>
                </div>
              </div>
              <button type="button" class="mmp-cta" @click="showAuth">
                登录查看完整思维导图 <svg class="ui-svg fas" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg>
              </button>
            </div>

            <!-- 功能亮点：卡片网格 -->
            <div v-else-if="activeIntro === 'features'" class="intro-feature-cards">
              <div v-for="c in intro.cards" :key="c.title" class="intro-feature-card">
                <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(c.icon)"/></svg>
                <div>
                  <strong>{{ c.title }}</strong>
                  <span>{{ c.desc }}</span>
                </div>
              </div>
            </div>

            <!-- 常见问题：问答折叠列表 -->
            <div v-else-if="activeIntro === 'faq'" class="intro-faq-list">
              <details v-for="f in intro.faqs" :key="f.q" class="intro-faq-item">
                <summary>{{ f.q }}</summary>
                <p>{{ f.a }}</p>
              </details>
            </div>

            <template v-if="introFeatures.length">
              <div class="intro-modal-divider"></div>
              <div class="intro-modal-features">
                <div v-for="f in introFeatures" :key="f.text" class="intro-feature-item">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(f.icon)"/></svg> {{ f.text }}
                </div>
              </div>
            </template>

            <!-- 关于：代码块 -->
            <div v-if="activeIntro === 'about'" class="intro-code-block"><span class="cm">// Keep it simple. Keep it clear.</span>
<span class="kw">Grammar</span> + <span class="fn">Practice</span> = <span class="str">Fluency</span>.</div>
          </div>
          <div class="intro-modal-footer" v-if="intro.footer" v-html="intro.footer"></div>
        </div>
      </div>
    </transition>

    <!-- 登录成功 → 主页：全屏播放过渡视频，播完自动进入 -->
    <TransferVideo v-if="showTransfer" @finished="enterHome" />

    <!-- 网站备案信息（工信部 / 公安要求） -->
    <div class="login-icp">
      <img class="login-icp-icon" src="/image/beian/icp.png" alt="ICP备案图标" />
      <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">赣ICP备2026020554号</a>
      <!-- 公安备案徽标自托管：外链在 no-referrer 策略下会被 ORB 拦截（破图） -->
      <img class="login-icp-icon" src="/image/beian/mps.png" alt="公安备案图标" />
      <a href="https://beian.mps.gov.cn/#/query/webSearch?code=36073102000247" target="_blank" rel="noopener">赣公网安备36073102000247号</a>
    </div>
  </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import './login.css';
import http, { loadCsrfToken, setCsrfToken } from '@/api/http';
import { useUserStore } from '@/stores/userStore';
import { prefetchTransferVideo, versionedVideoSrc } from '@/lib/transferVideo';
import { prewarmParticleBackground } from '@/lib/bgWallpaper';
import TransferVideo from './TransferVideo.vue';

// 手机端海报优先用 WebP（同画质体积省 ~46%）；极老浏览器回退 JPG。
// 只探测一次编码能力，不引入额外请求。
const SUPPORTS_WEBP = (() => {
  try {
    return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
  } catch (_) {
    return false;
  }
})();

export default {
  name: 'LoginView',
  components: { TransferVideo },
  data() {
    return {
      showHero: true,
      showTransfer: false,
      // 冬季「寒林」是深色画面，需要把文案翻成浅色；其余三季走默认深字
      darkMode: false,
      heroEmail: '',
      menuOpen: false,
      activeIntro: null, // null | mindmap | features | faq | about
      quoteIdx: 0,
      quoteTimer: null,
      // 思维导图预览分支（与线上导图的 8 大模块一致）
      mindmapBranches: [
        { name: '词法（词性）', icon: 'spell-check', leaves: ['名词 · 冠词 · 代词', '形容词 & 副词', '介词 · 连词 · 数词'] },
        { name: '动词时态与语态', icon: 'clock', leaves: ['四大时态', '被动语态', '主将从现'] },
        { name: '非谓语动词', icon: 'shoe-prints', leaves: ['不定式 to do', '动名词 doing', '分词与独立主格'] },
        { name: '情态动词与虚拟', icon: 'wand-magic-sparkles', leaves: ['情态动词', '虚拟语气'] },
        { name: '基本句型与主谓一致', icon: 'layer-group', leaves: ['五大基本句型', '主谓一致'] },
        { name: '三大从句', icon: 'code-branch', leaves: ['名词性从句', '定语从句', '状语从句'] },
        { name: '特殊结构', icon: 'star', leaves: ['强调句', '倒装句', '独立主格'] },
        { name: '易混 · 固定搭配', icon: 'link', leaves: ['动词易混辨析', '高频固定搭配'] },
      ],
      proverbs: [
        { en: 'Practice makes perfect.', zh: '熟能生巧。' },
        { en: "Rome wasn't built in a day.", zh: '罗马不是一天建成的。' },
        { en: 'Well begun is half done.', zh: '好的开始是成功的一半。' },
        { en: 'Every effort counts.', zh: '每一分努力，都算数。' },
        { en: 'Where there is a will, there is a way.', zh: '有志者，事竟成。' },
      ],
      intros: {
        mindmap: {
          eyebrow: 'Grammar Mind Map',
          title: '英语语法思维导图',
          desc: '一张图理清语法知识体系：8 大模块、层层展开，从词法到从句，环环相扣。',
          type: 'mindmap',
          footer: '登录后点击侧边栏「思维导图」可全屏查看、缩放与展开',
        },
        features: {
          eyebrow: 'Key Features',
          title: '功能亮点',
          desc: '登录后即刻体验的完整学习闭环：',
          type: 'cards',
          cards: [
            { icon: 'chart-line', title: '学习仪表盘', desc: '学习曲线、热力图、进度统计，数据驱动持续进步' },
            { icon: 'book-open', title: '系统课程', desc: '5 大语法专题逐章学习，标记已学、记录笔记、随时回看' },
            { icon: 'swatchbook', title: '背单词', desc: '词汇卡专项训练，边学边巩固' },
            { icon: 'robot', title: 'AI 答疑', desc: '学习中有疑问随时提问，AI 随时解答' },
            { icon: 'calendar-check', title: '每日签到', desc: '连续打卡，培养稳定学习节奏' },
            { icon: 'medal', title: '成就系统', desc: '解锁徽章，记录每一次成长' },
            { icon: 'list-check', title: '任务清单', desc: '待办、重点标记，云端同步不丢失' },
          ],
          footer: '登录后即可使用全部功能',
        },
        faq: {
          eyebrow: 'FAQ',
          title: '常见问题',
          desc: '关于研习室，你可能想知道：',
          type: 'faq',
          faqs: [
            { q: '需要付费吗？', a: '完全免费，注册账号即可使用全部功能。' },
            { q: '可以用手机学习吗？', a: '可以，网站适配桌面与移动端，学习数据云端实时同步。' },
            { q: '学习进度会丢失吗？', a: '不会，进度、笔记、任务清单都保存在云端，换设备也不丢。' },
            { q: '遇到不懂的地方怎么办？', a: '课程内置 AI 答疑，随时提问，7×24 小时在线。' },
            { q: '每天需要学多久？', a: '没有硬性要求，按自己的节奏来，每天一点点就好。' },
          ],
          footer: '还有疑问？登录后可在「设置」中反馈',
        },
        about: {
          eyebrow: 'About',
          title: '关于研习室',
          descStrong: '<strong>研习室</strong>是一个英语语法在线学习平台，从认知框架到实战应用，致力于让学习者在真实的表达中真正掌握英语。',
          type: 'about',
          features: [
            { icon: 'book', text: '语法体系：认知框架到实战应用' },
            { icon: 'language', text: '句法拆解：句子成分与结构分析' },
            { icon: 'chart-line', text: '学习仪表盘：数据驱动持续进步' },
            { icon: 'robot', text: 'AI 答疑：随时解答学习疑惑' },
            { icon: 'medal', text: '成就系统：记录每一次成长' },
          ],
          hasCode: true,
          footer: '版本 v1.0.1 · 开发者：孤屿·行舟 · 2026',
        },
      },
      // 四季背景视频：按当前月份只加载对应的一支，其余三季完全不下载。
      // 季节划分见 seasonOf()：春 3~5 / 夏 6~8 / 秋 9~10 / 冬 11~2。
      videos: [
        { id: 'grassland', season: 'spring', label: '暮原 · 春', src: '/video/grassland.mp4' },
        { id: 'gallery',   season: 'summer', label: '晨溪 · 夏', src: '/video/gallery.mp4' },
        { id: 'forest',    season: 'autumn', label: '静湖 · 秋', src: '/video/forest.mp4' },
        { id: 'city',      season: 'winter', label: '寒林 · 冬', src: '/video/city.mp4' },
      ],
      // 手机不加载 hero 视频（原来只靠 CSS 隐藏，video 元素仍在后台下 23MB）；
      // 平板与桌面保留季节视频。短边判据与过渡视频一致。
      videoEnabled: true,
      videoReady: false,
      // 车厢遮罩：2026-12-01 换成 overlay2（1672×941，米白车厢、左右侧窗带灯带）；
      // overlay1 是金色车厢那张，留着可随时换回。
      overlaySrc: '/image/ui/login-overlay-2.png',
      mode: 'login', // login | register | forgot | select-site
      submitting: false,
      showLoginPwd: false,
      showRegPwd: false,
      // 默认勾选「记住我」：服务端不勾也保持 30 天，勾了延长到 90 天。
      // 以前默认不勾 => 只有 24 小时会话，表现就是每天都要重新登录。
      login: { username: '', password: '', remember: true, notice: '', noticeType: '' },
      register: {
        username: '', email: '', password: '', confirm: '',
        emailCode: '', invite: '', useInvite: false,
        notice: '', noticeType: '',
      },
      // 邀请码通路是否开启（由 /api/auth/register-config 决定要不要显示切换入口）
      inviteEnabled: false,
      codeSending: false,
      codeCountdown: 0,
      forgot: { email: '', notice: '', noticeType: '' },
      select: { notice: '', noticeType: '' },
      selectableSites: [],
    };
  },
  created() {
    if (typeof window !== 'undefined') {
      // 手机短边 ≤500px：视觉上本来就是渐变，别再白下 23MB 视频拖慢首屏
      this.videoEnabled = Math.min(window.innerWidth, window.innerHeight) > 500;
    }
    // 冬季视频是深色画面，登录页文案需要整体翻浅
    this.darkMode = this.seasonVideo.season === 'winter';
    // 若之前勾选过「记住我」，回填账号并默认勾选
    try {
      const saved = localStorage.getItem('c_login_user');
      if (saved) {
        this.login.username = saved;
        this.login.remember = true;
      }
    } catch (_) { /* 隐私模式等场景忽略 */ }
    // 邀请码通路是否开启：开启才显示「有邀请码」切换入口
    this.loadRegisterConfig();
  },
  computed: {
    /** 当前季节对应的背景视频（只这一支会被加载） */
    seasonVideo() {
      const s = this.seasonOf();
      return this.videos.find((v) => v.season === s) || this.videos[0];
    },
    /** 带版本号才能配合 immutable 长缓存：换片时改 transferVideo.js 的 VERSION */
    heroVideoSrc() {
      return versionedVideoSrc(this.seasonVideo.src);
    },
    /** 手机端静态海报：2026-12-02 起固定用 login-bg/phone.webp（720×1280，WebP 153KB / JPG 兜底），
        不再跟季节走。四季海报（login-bg/{city,forest,gallery,grassland}）文件保留，
        想恢复季节切换只需把下面这行换回 `/image/login-bg/${this.seasonVideo.id}.${ext}`。 */
    heroPosterStyle() {
      const ext = SUPPORTS_WEBP ? 'webp' : 'jpg';
      return { backgroundImage: `url('/image/login-bg/phone.${ext}')` };
    },
    /** 平板/桌面视频首帧封面：视频解码/缓冲完成前显示真实画面，不再露灰底 */
    heroVideoPosterStyle() {
      return { backgroundImage: `url('/image/login-poster/${this.seasonVideo.id}.webp')` };
    },
    panelTitle() {
      return { login: '欢迎回来', register: '加入研习室', forgot: '重置密码', 'select-site': '选择学习站点' }[this.mode] || '欢迎';
    },
    panelSubtitle() {
      return { login: '继续你的学习进度。', register: '创建账号，开启学习之旅。', forgot: '我们会向你的邮箱发送重置链接。', 'select-site': '完成后续登录步骤。' }[this.mode] || '';
    },
    intro() {
      return this.intros[this.activeIntro] || null;
    },
    introFeatures() {
      const f = this.intro?.features;
      if (!f) return [];
      // features 可能是纯文本（默认勾选图标），也可能是 {icon,text} 对象
      return f.map((item) =>
        typeof item === 'string' ? { icon: 'check-circle', text: item } : item
      );
    },
  },
  mounted() {
    // ⛔ 不在这里定时预取过渡视频：首屏正在下 14~23MB 季节视频，
    // 再并发拉 17MB 会把首屏和 hero 视频一起拖卡。只在 showAuth() 表达登录意图后预取。
    // 英文谚语轮播
    this.quoteTimer = setInterval(() => {
      this.quoteIdx = (this.quoteIdx + 1) % this.proverbs.length;
    }, 5200);
    // 视频异步加载：首屏不阻塞，由 onVideoReady 在 ready 后淡入播放
    if (!this.videoEnabled) return;
    const v = this.$el.querySelector('.login-hero-video');
    if (v) {
      v.load();
      v.play().catch(() => {});
    }
  },
  beforeUnmount() {
    if (this.quoteTimer) clearInterval(this.quoteTimer);
    this.stopCodeCountdown();
  },
  methods: {
    /**
     * 当前季节：春 3~5 / 夏 6~8 / 秋 9~10 / 冬 11~2。
     * 11 月按冬天算（立冬之后），与「现在刚好是冬天」的口径一致。
     */
    seasonOf(date = new Date()) {
      const m = date.getMonth() + 1;
      if (m >= 3 && m <= 5) return 'spring';
      if (m >= 6 && m <= 8) return 'summer';
      if (m >= 9 && m <= 10) return 'autumn';
      return 'winter';
    },
    // 视频数据就绪：确认真的解出画面（videoWidth>0）才盖掉首帧封面。
    // H.265 视频在不支持的浏览器里 readyState 会到 4 但解不出帧，此时保持首帧图，不留黑块。
    onVideoReady() {
      const v = this.$el.querySelector('.login-hero-video');
      if (!v) return;
      if (v.videoWidth > 0) this.videoReady = true;
      v.play().catch(() => {});
    },
    showAuth() {
      // 用户已表达登录意图：此时才预取过渡视频；内部会等 hero 视频缓冲完成再下载
      prefetchTransferVideo();
      if (this.heroEmail && this.heroEmail.trim()) {
        this.login.username = this.heroEmail;
      }
      this.showHero = false;
      this.mode = 'login';
      this.$nextTick(() => {
        const el = this.$el.querySelector('#loginUsername');
        if (el) el.focus();
      });
    },
    showHeroView() {
      this.showHero = true;
    },
    enterHeroEmail() {
      this.mode = 'login';
      if (this.heroEmail) this.login.username = this.heroEmail;
    },
    // ── 介绍弹窗 ──
    openIntro(name) {
      this.menuOpen = false;
      this.activeIntro = name;
    },
    closeIntro() {
      this.activeIntro = null;
    },
    // ── 表单逻辑 ──
    switchMode(mode) {
      this.mode = mode;
      this.login.notice = this.login.noticeType = '';
      this.register.notice = this.register.noticeType = '';
      this.forgot.notice = this.forgot.noticeType = '';
    },
    setNotice(target, text, type) {
      this[target].notice = text;
      this[target].noticeType = type || '';
    },
    siteIcon(key) {
      return ({ grammar: 'language' })[key] || 'graduation-cap';
    },
    async doLogin() {
      const { username, password, remember } = this.login;
      if (!username || !password) {
        return this.setNotice('login', '请输入账号和密码', 'error');
      }
      this.submitting = true;
      this.setNotice('login', '', '');
      // 勾选「记住我」→ 记住账号供下次回填；未勾选 → 清除已记住的账号
      try {
        if (remember) localStorage.setItem('c_login_user', username || '');
        else localStorage.removeItem('c_login_user');
      } catch (_) { /* ignore */ }
      try {
        const data = await http('/api/auth/login', {
          method: 'POST',
          body: { username, password, remember },
          skipAuthRedirect: true,
        });
        // 登录响应已直接携带新 CSRF token（session regenerate 后新生成的）
        if (data.csrfToken) setCsrfToken(data.csrfToken);
        // SPA 内换账号登录（含会话过期被踢回）：清掉上个账号残留的用户缓存，
        // 否则 loadMe 短路返回旧角色，普通用户会误触发管理员请求被 401 踢回本页
        try { useUserStore().$reset(); } catch (_) { /* ignore */ }
        if (data.site) {
          // 后端已定好站点（单站点用户/自动选择）→ 直接播过渡视频
          this.playTransfer();
        } else {
          this.selectableSites = data.sites || [];
          this.mode = 'select-site';
        }
      } catch (e) {
        this.setNotice('login', e.message || '登录失败，请重试', 'error');
      } finally {
        this.submitting = false;
      }
    },
    async chooseSite(site) {
      this.setNotice('select', '', '');
      try {
        await http('/api/auth/select', { method: 'POST', body: { site: site.key } });
        this.playTransfer();
      } catch (e) {
        this.setNotice('select', e.message || '切换到站点失败', 'error');
      }
    },
    // 播放全屏过渡视频；视频 ended / 出错 / 超时后由组件回调 enterHome()
    playTransfer() {
      // 只有手机跳过过渡视频；平板（含横屏 iPad / 触屏平板）与桌面一样正常播放。
      // ⛔ 别再用 (pointer: coarse) 或 900px 宽度当手机判据 —— 平板同样是粗指针，
      //    竖屏 iPad 只有 768~820px，会被误判成手机而直接跳进主页（用户报过）。
      // 判据改成「短边 ≤ 500px」：手机竖屏宽度 / 横屏高度都在这个范围，
      // 平板短边最小也有 600+，不会误伤；视频本身有 20s watchdog + 2.5s 首帧兜底。
      const isPhone = typeof window !== 'undefined' &&
        Math.min(window.innerWidth, window.innerHeight) <= 500;
      if (isPhone) return this.enterHome();
      // 过渡视频有 8 秒：趁播放时把背景 iframe 加载好，进主页直接复用同一个实例，
      // 不再冷启动、也就不会闪旧画面/长时间淡入。手机/省流量内部自动跳过。
      prewarmParticleBackground();
      this.showTransfer = true;
    },
    /** 邀请码通路是否开启（决定要不要显示切换入口） */
    async loadRegisterConfig() {
      try {
        const cfg = await http('/api/auth/register-config');
        this.inviteEnabled = !!(cfg && cfg.inviteEnabled);
      } catch (_) {
        this.inviteEnabled = false;
      }
    },
    toggleRegisterChannel() {
      this.register.useInvite = !this.register.useInvite;
      this.setNotice('register', '', '');
    },
    /** 发送邮箱验证码：60 秒冷却由服务端给的时间决定 */
    async sendRegisterCode() {
      const email = this.register.email;
      if (!email) return this.setNotice('register', '请先填写邮箱', 'error');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return this.setNotice('register', '邮箱格式不正确', 'error');
      }
      this.codeSending = true;
      this.setNotice('register', '', '');
      try {
        const data = await http('/api/auth/send-code', { method: 'POST', body: { email } });
        this.setNotice('register', data.message || '验证码已发送', 'success');
        this.startCodeCountdown(data.cooldown || 60);
      } catch (e) {
        this.setNotice('register', e.message || '验证码发送失败', 'error');
      } finally {
        this.codeSending = false;
      }
    },
    startCodeCountdown(sec) {
      this.stopCodeCountdown();
      this.codeCountdown = sec;
      this._codeTimer = setInterval(() => {
        this.codeCountdown -= 1;
        if (this.codeCountdown <= 0) this.stopCodeCountdown();
      }, 1000);
    },
    stopCodeCountdown() {
      if (this._codeTimer) { clearInterval(this._codeTimer); this._codeTimer = null; }
      this.codeCountdown = 0;
    },
    async doRegister() {
      const { username, email, password, confirm, emailCode, invite, useInvite } = this.register;
      if (!username || !email || !password) {
        return this.setNotice('register', '请填写完整信息', 'error');
      }
      if (password.length < 6) {
        return this.setNotice('register', '密码至少 6 位', 'error');
      }
      if (password !== confirm) {
        return this.setNotice('register', '两次输入的密码不一致', 'error');
      }
      if (useInvite) {
        if (!invite) return this.setNotice('register', '请填写邀请码，或改用邮箱验证码', 'error');
      } else if (!emailCode) {
        return this.setNotice('register', '请先获取并填写邮箱验证码', 'error');
      }
      this.submitting = true;
      this.setNotice('register', '', '');
      try {
        const data = await http('/api/auth/register', {
          method: 'POST',
          body: {
            username, password, email, displayName: username,
            emailCode: useInvite ? '' : emailCode,
            inviteCode: useInvite ? invite : '',
          },
        });
        this.setNotice('register', data.message || '注册成功，请登录', 'success');
        setTimeout(() => this.switchMode('login'), 1200);
      } catch (e) {
        this.setNotice('register', e.message || '注册失败，请重试', 'error');
      } finally {
        this.submitting = false;
      }
    },
    async doForgot() {
      if (!this.forgot.email) return this.setNotice('forgot', '请输入注册邮箱', 'error');
      this.submitting = true;
      this.setNotice('forgot', '', '');
      try {
        const data = await http('/api/auth/forgot-password', {
          method: 'POST',
          body: { email: this.forgot.email },
        });
        this.setNotice('forgot', data.message || '重置链接已发送', 'success');
      } catch (e) {
        this.setNotice('forgot', e.message || '发送失败，请重试', 'error');
      } finally {
        this.submitting = false;
      }
    },
    enterHome() {
      // 独立 login.html 入口没有 router（只有 SPA 入口有），兜底走整页跳转
      if (this.$router) this.$router.push('/home');
      else window.location.href = '/home';
    },
  },
};
</script>