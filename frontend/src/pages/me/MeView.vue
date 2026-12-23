<script setup>
import { iconHref } from '@/lib/uiIcon';
/**
 * 「我的」页 —— 手机端底部第 5 个 tab
 *
 * 结构照搬小程序 `pages/me/index`：
 *   ① 资料卡（头像 / 昵称 / Lv / 签名 / 经验条）
 *   ② 四项数据（学习天数 / 累计时长 / 已获徽章 / 全站排名）
 *   ③ 「更多」入口列表（分组）
 *   ④ 退出登录
 *
 * ⚠️ 手机端不再有左侧边栏（用户明确说用不上）—— 原来侧栏里的 13 个入口
 *    全部落到这个页面的列表里，分组保证以后加一项 = 加一行。
 * ⚠️ 数据口径：天数/时长/排名直接取 `/api/ranking` 的 `mine`（服务端聚合好了），
 *    不要在前端自己按 records 累加，否则和排行榜对不上。
 */
import { ref, reactive, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import http from '@/api/http';
import { useUserStore } from '@/stores/userStore';
import { useSiteStore } from '@/stores/siteStore';
import { useExp } from '@/hud/exp';
import FeedbackModal from '@/components/FeedbackModal.vue';
// 一分钟单词暂时下架：开关集中在这里，恢复时改 wordflash-entry.js 一处即可
import { WORD_FLASH_ENTRY_ENABLED } from '@/config/wordflashEntry';

const wordFlashEnabled = WORD_FLASH_ENTRY_ENABLED;

const router = useRouter();
const userStore = useUserStore();
const siteStore = useSiteStore();
const exp = useExp();

const stats = reactive({ days: 0, hours: 0, badges: 0, rank: 0 });
const fbOpen = ref(false);

const nickname = computed(() => userStore.username || '同学');
const signature = computed(() => userStore.signature || '还没有签名');
const avatar = computed(() => userStore.avatarSrc);
const initial = computed(() => (nickname.value || '?').trim().charAt(0).toUpperCase());

const isClang = computed(() => siteStore.siteKey === 'clang');
const isAdmin = computed(() => userStore.role === '管理员');

function go(path) { router.push(path); }

const groups = computed(() => {
  const learning = [
    { label: '学习记录', icon: 'chart-line', tone: 'blue', action: () => go('/dashboard') },
    { label: '成就徽章', icon: 'medal', tone: 'violet', value: stats.badges ? String(stats.badges) : '', action: () => go('/badges') },
    { label: '排行榜', icon: 'ranking-star', tone: 'amber', action: () => go('/ranking') },
  ];

  const content = [
    // 一分钟单词暂时下架（开关在 @/wordflash-entry）：恢复时把 WORD_FLASH_ENTRY_ENABLED 改回 true
    ...(wordFlashEnabled ? [{ label: '一分钟单词', icon: 'clapperboard', tone: 'rose', action: () => go('/wordflash') }] : []),
    { label: '拓展知识', icon: 'book-open', tone: 'teal', action: () => go('/extension') },
    { label: '思维导图', icon: 'diagram-project', tone: 'indigo', action: () => { window.location.href = '/mindmap.html'; } },
  ];
  if (isClang.value) {
    content.push(
      { label: 'C 编程训练', icon: 'code', tone: 'slate', action: () => go('/ctrain') },
      { label: '知识库', icon: 'database', tone: 'blue', action: () => go('/kb') },
      { label: '408 专区', icon: 'layer-group', tone: 'violet', action: () => go('/408') },
    );
  }
  const system = [
    // 收件箱：管理员发来的信，所有账号可见
    { label: '收件箱', icon: 'envelope', tone: 'blue', value: userStore.unreadMessages ? String(userStore.unreadMessages) : '', action: () => go('/inbox') },
    // 外观单独一行（照小程序 pages/me：外观是独立页，设设里只留入口）
    { label: '外观', icon: 'palette', tone: 'violet', action: () => go('/appearance') },
    { label: '设置', icon: 'gear', tone: 'slate', action: () => go('/settings') },
    { label: '意见反馈', icon: 'comment-dots', tone: 'teal', action: () => { fbOpen.value = true; } },
  ];
  if (isAdmin.value) {
    system.push({ label: '反馈信箱', icon: 'inbox', tone: 'red', value: userStore.unreadFeedbacks ? String(userStore.unreadFeedbacks) : '', action: () => go('/mailbox') });
  }

  return [
    { name: '学习', items: learning },
    { name: '内容', items: content },
    { name: '设置', items: system },
  ];
});

async function load() {
  try {
    const [d, r] = await Promise.all([
      http('/api/user-data'),
      http('/api/ranking?metric=exp&limit=200').catch(() => null),
    ]);
    stats.badges = d && Array.isArray(d.badges) ? d.badges.length : 0;
    const mine = r && r.mine;
    if (mine) {
      stats.days = mine.totalDays || 0;
      stats.hours = Math.round((mine.totalStudyTime || 0) / 60);
      stats.rank = mine.rank || 0;
    }
  } catch (e) { /* 读不到就保持 0，不挡页面 */ }
}

async function logout() {
  try {
    await userStore.logout();
  } catch (e) { /* 忽略 */ }
  router.push('/login');
}

onMounted(load);
</script>

<template>
  <div class="me-view">
    <!-- 资料卡：点整卡去设置里的「修改资料」 -->
    <button type="button" class="me-hero" @click="go('/settings')">
      <div class="me-hero-top">
        <img :key="avatar" class="me-ava" :src="avatar" alt="头像"
          @error="(e) => { e.target.style.display = 'none'; e.target.nextElementSibling.style.display = 'flex'; }" />
        <span class="me-ava me-ava-fb" style="display:none">{{ initial }}</span>

        <div class="me-hero-info">
          <div class="me-hero-name">
            <span class="me-nick">{{ nickname }}</span>
            <em class="me-lv">Lv.{{ exp.state.level }}</em>
          </div>
          <div class="me-hero-sig">{{ signature }}</div>
        </div>

        <svg class="ui-svg me-hero-go" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
      </div>

      <div class="me-exp">
        <div class="me-exp-row">
          <span class="me-exp-k">经验</span>
          <b class="me-exp-v">{{ exp.state.exp }} / {{ exp.expNeed }}</b>
        </div>
        <div class="me-exp-bar"><i :style="{ width: exp.expPct + '%' }"></i></div>
      </div>
    </button>

    <!-- 四项数据 -->
    <div class="me-stats">
      <button type="button" class="me-stat" @click="go('/dashboard')">
        <b>{{ stats.days }}</b><span>学习天数</span>
      </button>
      <button type="button" class="me-stat" @click="go('/dashboard')">
        <b>{{ stats.hours }}<em>h</em></b><span>累计时长</span>
      </button>
      <button type="button" class="me-stat" @click="go('/badges')">
        <b>{{ stats.badges }}</b><span>已获徽章</span>
      </button>
      <button type="button" class="me-stat" @click="go('/ranking')">
        <b>{{ stats.rank || '—' }}</b><span>全站排名</span>
      </button>
    </div>

    <!-- 更多：分组列表 -->
    <section v-for="g in groups" :key="g.name" class="me-group">
      <div class="me-group-title">{{ g.name }}</div>
      <div class="me-list">
        <button v-for="it in g.items" :key="it.label" type="button" class="me-row" @click="it.action()">
          <span class="me-ic" :class="'tone-' + it.tone"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(it.icon)"/></svg></span>
          <span class="me-row-main">{{ it.label }}</span>
          <span v-if="it.value" class="me-row-val">{{ it.value }}</span>
          <svg class="ui-svg me-row-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
        </button>
      </div>
    </section>

    <button type="button" class="me-logout" @click="logout">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-from-bracket"/></svg>退出登录
    </button>

    <!-- 备案信息：手机端全局底栏已收掉，集中在这里一行（链接可点，合规信息仍全局可达） -->
    <div class="me-icp">
      <img src="/image/beian/icp.png" alt="" />
      <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">赣ICP备2026020554号</a>
      <span class="me-icp-sep">·</span>
      <a href="https://beian.mps.gov.cn/#/query/webSearch?code=36073102000247" target="_blank" rel="noopener">赣公网安备36073102000247号</a>
    </div>

    <FeedbackModal :visible="fbOpen" @close="fbOpen = false" @submitted="fbOpen = false" />
  </div>
</template>

<style scoped>
.me-view {
  max-width: 720px;
  margin: 0 auto;
  padding: 4px 0 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* ===== 资料卡 ===== */
.me-hero {
  display: block;
  width: 100%;
  text-align: left;
  font-family: inherit;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  padding: 16px;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(15, 23, 42, .04), 0 8px 24px rgba(15, 23, 42, .05);
}
.me-hero-top { display: flex; align-items: center; gap: 12px; }
.me-ava {
  width: 54px; height: 54px; flex: none;
  border-radius: 50%;
  object-fit: cover;
  background: var(--hover);
}
.me-ava-fb {
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 20px; font-weight: 700; color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
.me-hero-info { flex: 1; min-width: 0; }
.me-hero-name { display: flex; align-items: center; gap: 8px; }
.me-nick {
  font-size: 17px; font-weight: 700; color: var(--text);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.me-lv {
  flex: none; font-style: normal; font-size: 11px; font-weight: 700;
  padding: 2px 7px; border-radius: 99px;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
.me-hero-sig {
  margin-top: 4px;
  font-size: 12.5px; color: var(--muted);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.me-hero-go { flex: none; font-size: 12px; color: var(--muted); }

.me-exp { margin-top: 14px; }
.me-exp-row { display: flex; align-items: baseline; gap: 8px; font-size: 12px; color: var(--muted); }
.me-exp-v { margin-left: auto; color: var(--text); font-size: 12px; }
.me-exp-bar {
  margin-top: 6px; height: 6px; border-radius: 99px; overflow: hidden;
  background: var(--hover);
}
.me-exp-bar i { display: block; height: 100%; border-radius: 99px; background: var(--accent); transition: width .3s ease; }

/* ===== 四项数据 ===== */
.me-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  overflow: hidden;
}
.me-stat {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 3px; padding: 14px 4px;
  border: 0; background: transparent; font-family: inherit; cursor: pointer;
  color: var(--text);
}
.me-stat + .me-stat { border-left: 1px solid var(--border); }
.me-stat b { font-size: 17px; font-weight: 800; line-height: 1.2; }
.me-stat b em { font-style: normal; font-size: 11px; font-weight: 600; color: var(--muted); margin-left: 1px; }
.me-stat span { font-size: 11.5px; color: var(--muted); }
.me-stat:active { background: var(--hover); }

/* ===== 分组列表 ===== */
.me-group-title {
  font-size: 12px; font-weight: 700; color: var(--muted);
  padding: 4px 4px 6px;
}
.me-list {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  overflow: hidden;
}
.me-row {
  display: flex; align-items: center; gap: 12px;
  width: 100%; min-height: 52px; padding: 10px 14px;
  border: 0; background: transparent; text-align: left;
  font-family: inherit; color: var(--text); cursor: pointer;
}
.me-row + .me-row { border-top: 1px solid var(--border); }
.me-row:active { background: var(--hover); }

.me-ic {
  flex: none; width: 30px; height: 30px; border-radius: 9px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 13px;
}
.tone-blue { color: #2563eb; background: #eff6ff; }
.tone-red { color: #dc2626; background: #fef2f2; }
.tone-violet { color: #7c3aed; background: #f5f3ff; }
.tone-amber { color: #d97706; background: #fffbeb; }
.tone-teal { color: #0d9488; background: #f0fdfa; }
.tone-indigo { color: #4338ca; background: #eef2ff; }
.tone-green { color: #16a34a; background: #f0fdf4; }
.tone-slate { color: #475569; background: #f1f5f9; }
/* 一分钟单词：用玫红区分别的入口（它自己是深色影院界面） */
.tone-rose { color: #be123c; background: #fff1f2; }

.me-row-main { flex: 1; min-width: 0; font-size: 14px; }
.me-row-val { font-size: 12.5px; color: var(--muted); }
.me-row-arrow { flex: none; font-size: 11px; color: var(--muted); opacity: .7; }

/* ===== 退出 ===== */
.me-logout {
  margin: 6px 0 0;
  width: 100%; min-height: 46px;
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: #dc2626; font-size: 14px; font-family: inherit; cursor: pointer;
}
.me-logout:active { background: #fef2f2; }

/* ===== 备案（手机端专属：替代每页都有的全局底栏） ===== */
.me-icp { display: none; }
@media (max-width: 900px) {
  .me-icp {
    display: flex; align-items: center; justify-content: center;
    flex-wrap: wrap; gap: 4px 6px;
    margin: 2px 0 4px; padding: 6px 8px;
    font-size: 10.5px; line-height: 1.5; color: var(--muted);
  }
  .me-icp img { width: 12px; height: 12px; object-fit: contain; }
  .me-icp a { color: var(--muted); text-decoration: none; }
  .me-icp a:active { text-decoration: underline; }
  .me-icp-sep { opacity: 0.5; }
}

@media (max-width: 560px) {
  .me-stat b { font-size: 16px; }
  .me-row { min-height: 50px; }
}
</style>
