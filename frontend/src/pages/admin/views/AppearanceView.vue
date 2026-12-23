<template>
  <div class="ap-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Appearance</span>
        <h1>外观设置</h1>
        <p>配置<b>新用户首次进站</b>看到的默认主题。已自定义过的用户<b>不受影响</b>。</p>
      </div>
      <button class="btn btn-secondary" :disabled="!dirty || saving" @click="save">
        <svg class="ui-svg ui-spin" v-if="saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
        <svg class="ui-svg" v-else aria-hidden="true"><use href="/icons/nav-icons.svg#i-floppy-disk"/></svg>
        {{ saving ? '保存中…' : '保存' }}
      </button>
    </div>

    <div v-if="loading" class="panel"><div class="panel-body">
      <div class="skeleton" style="height: 260px"></div>
    </div></div>

    <template v-else>
      <!-- 生效范围提示：这是这一页最容易误解的地方，写在最前面 -->
      <div class="panel ap-scope">
        <div class="panel-body ap-scope-body">
          <svg class="ui-svg ap-scope-ico" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg>
          <div>
            <p class="ap-scope-title">生效范围</p>
            <p class="ap-scope-desc">
              这里的设置是<b>初始值</b>，只作用于还没在「设置 → 外观」里动过的用户。
              用户一旦自己选过，就以他自己那份为准 —— 这里的改动不会覆盖、也不会清空他的选择。
              当前站点：<code>{{ site }}</code>
              <span v-if="!configured" class="tag tag-gray" style="margin-left: 6px">未配置 · 走代码默认</span>
            </p>
          </div>
        </div>
      </div>

      <div class="ap-grid">
        <!-- 左：可配置项 -->
        <div class="ap-col">
          <!-- 主题颜色 -->
          <div class="panel">
            <div class="panel-body">
              <h3 class="ap-h3">主题颜色</h3>
              <p class="ap-sub">全站强调色：按钮、选中态、链接、聚焦光圈</p>
              <div class="ap-colors">
                <button
                  v-for="c in colorOptions" :key="c.hex"
                  class="ap-color" :class="{ on: form.themeColor === c.hex }"
                  :style="{ background: c.hex }"
                  :title="c.name" @click="form.themeColor = c.hex"
                ><svg class="ui-svg" v-if="form.themeColor === c.hex" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg></button>
              </div>
            </div>
          </div>

          <!-- 欢迎区配色 -->
          <div class="panel">
            <div class="panel-body">
              <h3 class="ap-h3">欢迎区配色</h3>
              <p class="ap-sub">只管<b>首页顶部那张欢迎卡</b>的底色。与下面「渐变背景」是两件事，可以各选各的（含 VIP 专属项，VIP 项对普通用户自动回落到默认）</p>
              <div class="ap-heroes">
                <button
                  v-for="t in heroOptions" :key="t.key"
                  class="ap-hero" :class="{ on: form.heroTheme === t.key, locked: t.vip }"
                  :style="{ background: t.css }"
                  :title="t.name" @click="pickAdminTheme(t.key)"
                >
                  <span>{{ t.name }}</span>
                  <svg class="ui-svg ap-hero-crown" v-if="t.vip" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg>
                </button>
              </div>
            </div>
          </div>

          <!-- 背景 -->
          <div class="panel">
            <div class="panel-body">
              <h3 class="ap-h3">渐变背景</h3>
              <p class="ap-sub">管<b>全站每一页的底层底色</b>（卡片后面的那张渐变色纸），不影响上面欢迎卡。上面选「欢迎区」、这里选「背景」，经常是同一套才协调</p>
              <div class="ap-grads">
                <button
                  v-for="g in gradOptions" :key="g.key"
                  class="ap-grad" :class="{ on: form.gradientBg === g.key }"
                  :style="{ background: g.css }"
                  @click="pickAdminTheme(g.key)"
                >{{ g.label }}</button>
              </div>
            </div>
          </div>

          <!-- 数值项 -->
          <div class="panel">
            <div class="panel-body">
              <h3 class="ap-h3">显示参数</h3>
              <div class="ap-rows">
                <div class="ap-row">
                  <div class="ap-row-label">
                    <span>正文字号</span>
                    <span class="ap-row-val">{{ form.fontSize }}px</span>
                  </div>
                  <input class="ap-range" type="range" :min="bounds.fontMin" :max="bounds.fontMax" step="1"
                    :value="form.fontSize" @input="form.fontSize = Number($event.target.value)" />
                </div>
                <div class="ap-row">
                  <div class="ap-row-label">
                    <span>界面透明度</span>
                    <span class="ap-row-val">{{ form.uiOpacity }}%</span>
                  </div>
                  <input class="ap-range" type="range" min="30" max="100" step="1"
                    :value="form.uiOpacity" @input="form.uiOpacity = Number($event.target.value)" />
                </div>
                <div class="ap-row">
                  <div class="ap-row-label"><span>磨砂质感</span></div>
                  <div class="ap-seg">
                    <button v-for="v in [0, 1, 2]" :key="v" class="ap-seg-btn"
                      :class="{ on: form.glassTexture === v }" @click="form.glassTexture = v">
                      {{ ['无', '温和', '强烈'][v] }}
                    </button>
                  </div>
                </div>
                <div class="ap-row ap-row-inline">
                  <div class="ap-row-label">
                    <span>专注模式</span>
                    <span class="ap-row-hint">默认隐藏侧边栏等干扰元素</span>
                  </div>
                  <button class="vip-switch" :class="{ on: form.focusMode }"
                    :aria-pressed="form.focusMode" @click="form.focusMode = !form.focusMode">
                    <span class="vip-switch-knob"></span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="ap-actions">
            <button class="btn btn-link danger" :disabled="!configured" @click="clearAll">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-left"/></svg>清空本站点配置（回落代码默认）
            </button>
          </div>
        </div>

        <!-- 右：实时预览 -->
        <div class="ap-col ap-col-preview">
          <div class="panel ap-preview-panel">
            <div class="panel-body">
              <h3 class="ap-h3">实时预览</h3>
              <p class="ap-sub">下面的样子就是新用户进站第一眼看到的</p>

              <!-- 用 iframe 隔离样式，避免预览污染后台自身的 CSS 变量 -->
              <div class="ap-frame" :style="{ background: previewPageBg }">
                <div class="ap-frame-hero" :style="previewHeroStyle">
                  <span class="ap-frame-eyebrow">欢迎回来</span>
                  <span class="ap-frame-title">今天也要好好学</span>
                  <span class="ap-frame-desc">距考试还有 63 天 · 已连续 7 天</span>
                </div>
                <div class="ap-frame-body">
                  <div class="ap-frame-card">
                    <span class="ap-frame-card-title">课程学习</span>
                    <div class="ap-frame-bar"><i :style="{ width: '62%', background: form.themeColor }"></i></div>
                  </div>
                  <div class="ap-frame-card">
                    <span class="ap-frame-card-title">任务清单</span>
                    <span class="ap-frame-pill" :style="previewPillStyle">3 项待办</span>
                  </div>
                  <div class="ap-frame-card">
                    <span class="ap-frame-card-title">设置</span>
                    <span class="ap-frame-link" :style="{ color: form.themeColor }">外观 →</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import http, { toast, confirmDialog } from '../api.js';
import { useSiteStore } from '../stores/site.js';

const siteStore = useSiteStore();

const loading = ref(true);
const saving = ref(false);
const site = ref('');
const configured = ref(false);
const options = ref({ fields: [], themeColors: [], heroThemes: [], gradients: [] });

const form = reactive({
  themeColor: '#4338ca',
  heroTheme: 'sky',
  gradientBg: 'sky',
  fontSize: 16,
  uiOpacity: 70,
  glassTexture: 2,
  focusMode: false,
});

const bounds = computed(() => {
  const f = (options.value.fields || []).find((x) => x.key === 'fontSize');
  return { fontMin: (f && f.min) || 14, fontMax: (f && f.max) || 22 };
});

/* ---------- 可选值：**全部来自后端**，此处不硬编码清单 ---------- */
// 后端只给 key 列表；名称与预览色在后台页本地补，因为那是纯展示信息。
const COLOR_NAMES = {
  '#4338ca': '靛蓝', '#6d28d9': '紫罗兰', '#0369a1': '湖蓝', '#047857': '松绿',
  '#4d6b26': '橄榄', '#b45309': '琥珀', '#be123c': '玫红',
};
// ⚠️ 名称和预览色来自 frontend/src/theme.js 的 12 套主题配色（同名同序，背景+欢迎区成对）。
//    探针会比对 key 列表；这里补的 from/to/css 只用于后台缩略预览，改动配色时同步更新。
const HERO_PREVIEW = {
  white: { name: '默认', from: '#eef2f7', to: '#dde5ee' },
  sky: { name: '晴空蓝', from: 'hsl(210, 54.6%, 93%)', to: 'hsl(210, 63.2%, 76%)' },
  azure: { name: '天青', from: 'hsl(188, 48.4%, 93%)', to: 'hsl(188, 56.1%, 76%)' },
  tiffany: { name: '蒂芙尼', from: 'hsl(174, 45.8%, 93%)', to: 'hsl(174, 53%, 76%)' },
  mint: { name: '薄荷', from: 'hsl(158, 44%, 93%)', to: 'hsl(158, 51%, 76%)' },
  lime: { name: '青柠', from: 'hsl(82, 48.4%, 93%)', to: 'hsl(82, 56.1%, 76%)' },
  sunny: { name: '暖阳', from: 'hsl(40, 59.8%, 93%)', to: 'hsl(40, 69.4%, 76%)', vip: true },
  peach: { name: '蜜桃', from: 'hsl(18, 59.8%, 93%)', to: 'hsl(18, 69.4%, 76%)', vip: true },
  sakura: { name: '樱粉', from: 'hsl(340, 51%, 93%)', to: 'hsl(340, 59.2%, 76%)', vip: true },
  mauve: { name: '藕紫', from: 'hsl(285, 29.9%, 93%)', to: 'hsl(285, 34.7%, 76%)', vip: true },
  frost: { name: '霜白', from: 'hsl(210, 8.8%, 93%)', to: 'hsl(210, 10.2%, 76%)' },
  rainbow: { name: '柔彩', from: 'hsl(200, 72%, 88%)', to: 'hsl(22, 72%, 87%)', vip: true },
};
const GRAD_PREVIEW = {
  white: { label: '默认', css: 'linear-gradient(150deg,#eef2f7,#dde5ee)' },
  sky: { label: '晴空蓝', css: 'linear-gradient(135deg,hsl(210, 38.4%, 95%),hsl(210, 50.8%, 80%))' },
  azure: { label: '天青', css: 'linear-gradient(135deg,hsl(188, 34.1%, 95%),hsl(188, 45.1%, 80%))' },
  tiffany: { label: '蒂芙尼', css: 'linear-gradient(135deg,hsl(174, 32.2%, 95%),hsl(174, 42.6%, 80%))' },
  mint: { label: '薄荷', css: 'linear-gradient(135deg,hsl(158, 31%, 95%),hsl(158, 41%, 80%))' },
  lime: { label: '青柠', css: 'linear-gradient(135deg,hsl(82, 34.1%, 95%),hsl(82, 45.1%, 80%))' },
  sunny: { label: '暖阳', css: 'linear-gradient(135deg,hsl(40, 42.2%, 95%),hsl(40, 55.8%, 80%))' },
  peach: { label: '蜜桃', css: 'linear-gradient(135deg,hsl(18, 42.2%, 95%),hsl(18, 55.8%, 80%))' },
  sakura: { label: '樱粉', css: 'linear-gradient(135deg,hsl(340, 36%, 95%),hsl(340, 47.6%, 80%))' },
  mauve: { label: '藕紫', css: 'linear-gradient(135deg,hsl(285, 21.1%, 95%),hsl(285, 27.9%, 80%))' },
  frost: { label: '霜白', css: 'linear-gradient(135deg,hsl(210, 6.2%, 95%),hsl(210, 8.2%, 80%))' },
  rainbow: { label: '柔彩', css: 'linear-gradient(135deg,hsl(200, 78%, 91%),hsl(256, 62%, 90%),hsl(322, 64%, 91%),hsl(20, 78%, 92%))' },
};

const colorOptions = computed(() => (options.value.themeColors || []).map((hex) => ({
  hex, name: COLOR_NAMES[hex] || hex,
})));
const heroOptions = computed(() => (options.value.heroThemes || []).map((key) => {
  const p = HERO_PREVIEW[key] || { name: key, from: '#eee', to: '#ddd' };
  return { key, name: p.name, vip: !!p.vip, css: `linear-gradient(135deg, ${p.from}, ${p.to})` };
}));
const gradOptions = computed(() => (options.value.gradients || []).map((key) => ({
  key, label: (GRAD_PREVIEW[key] || {}).label || key,
  css: (GRAD_PREVIEW[key] || {}).css || 'linear-gradient(135deg, #eee, #ddd)',
})));

/* ---------- 预览 ---------- */
const heroOpt = computed(() => heroOptions.value.find((h) => h.key === form.heroTheme) || heroOptions.value[0]);
const gradOpt = computed(() => gradOptions.value.find((g) => g.key === form.gradientBg) || gradOptions.value[0]);
const previewPageBg = computed(() => (gradOpt.value && gradOpt.value.css) || '#eef1f5');
const previewHeroStyle = computed(() => ({
  background: (heroOpt.value && heroOpt.value.css) || '#dbeafe',
}));
const previewPillStyle = computed(() => ({
  background: form.themeColor + '1f', color: form.themeColor,
}));

/* ---------- 脏值检测 ---------- */
const snapshot = ref('');
const dirty = computed(() => JSON.stringify(form) !== snapshot.value);

// 站点默认也保持 12 套配对：点任一栏两处同时设成同一个 key
function pickAdminTheme(key) {
  form.gradientBg = key;
  form.heroTheme = key;
}

function applyForm(d) {
  Object.assign(form, {
    themeColor: d.themeColor || '#4338ca',
    // 两处同名同序：站点默认也强制成对，以 gradientBg 为准，保证用户首次进入看到配对配色
    gradientBg: d.gradientBg || 'sky',
    heroTheme: d.gradientBg || 'sky',
    fontSize: d.fontSize !== undefined ? d.fontSize : 16,
    uiOpacity: d.uiOpacity !== undefined ? d.uiOpacity : 70,
    glassTexture: d.glassTexture !== undefined ? d.glassTexture : 2,
    focusMode: !!d.focusMode,
  });
}

async function load() {
  loading.value = true;
  try {
    // 站点 key 取当前全局站点（顶栏可切）；与其它视图一致的单一来源
    const key = siteStore.currentSite || (siteStore.sites[0] && siteStore.sites[0].key) || '';
    const data = await http('/api/admin/appearance?site=' + encodeURIComponent(key));
    site.value = data.site;
    configured.value = !!data.configured;
    options.value = data.options || {};
    applyForm(data.defaults || {});
    snapshot.value = JSON.stringify(form);
  } catch (e) {
    if (e && e.status !== 401) toast(e.message || '加载外观配置失败', 'error');
  }
  loading.value = false;
}

async function save() {
  saving.value = true;
  try {
    const data = await http('/api/admin/appearance', {
      method: 'PUT',
      body: { site: site.value, defaults: { ...form } },
    });
    configured.value = !!data.configured;
    applyForm(data.defaults || {});
    snapshot.value = JSON.stringify(form);
    toast('站点默认外观已保存，新用户进站即生效');
  } catch (e) {
    toast(e.message || '保存失败', 'error');
  }
  saving.value = false;
}

async function clearAll() {
  const ok = await confirmDialog({
    title: '清空站点默认外观',
    message: `确定清空「${site.value}」的默认外观吗？新用户将回落到代码里的默认值（用户自己的选择不受影响）。`,
    danger: true,
  });
  if (!ok) return;
  try {
    await http('/api/admin/appearance', {
      method: 'PUT',
      body: { site: site.value, defaults: {} },
    });
    configured.value = false;
    applyForm({});
    snapshot.value = JSON.stringify(form);
    toast('已清空，回落代码默认');
  } catch (e) {
    toast(e.message || '清空失败', 'error');
  }
}

onMounted(load);
defineExpose({ load });
</script>

<style scoped>
.ap-view { display: flex; flex-direction: column; }

.ap-scope { margin-bottom: 16px; border-left: 3px solid var(--teal); }
.ap-scope-body { display: flex; gap: 12px; align-items: flex-start; }
.ap-scope-ico { color: var(--teal); font-size: 15px; margin-top: 2px; flex-shrink: 0; }
.ap-scope-title { font-size: 12.5px; font-weight: 700; margin: 0 0 3px; color: var(--ink); }
.ap-scope-desc { font-size: 12.5px; line-height: 1.75; color: var(--muted); margin: 0; }
.ap-scope-desc b { color: var(--ink); }
.ap-scope-desc code {
  font-family: ui-monospace, Consolas, monospace;
  background: var(--bg); padding: 1px 6px; border-radius: 5px; font-size: 11.5px;
}

.ap-grid { display: grid; grid-template-columns: minmax(0, 1fr) 400px; gap: 16px; align-items: start; }
.ap-col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }

.ap-h3 { font-size: 14px; font-weight: 700; margin: 0 0 3px; color: var(--ink); }
.ap-sub { font-size: 11.5px; color: var(--muted); margin: 0 0 13px; }

/* 主题色 */
.ap-colors { display: flex; flex-wrap: wrap; gap: 9px; }
.ap-color {
  width: 34px; height: 34px; border-radius: 50%;
  border: 2.5px solid #fff; box-shadow: 0 1px 5px rgba(21, 34, 56, 0.22);
  display: grid; place-items: center; color: #fff; font-size: 12px;
  transition: transform 130ms;
}
.ap-color:hover { transform: scale(1.1); }
.ap-color.on { outline: 2.5px solid var(--ink); outline-offset: 2px; }

/* 欢迎区 */
.ap-heroes { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 9px; }
.ap-hero {
  position: relative;
  height: 58px; border-radius: 10px;
  border: 2px solid transparent;
  display: flex; align-items: flex-end; padding: 7px 9px;
  font-size: 11.5px; font-weight: 700; color: #1e293b;
  cursor: pointer; transition: all 150ms;
}
.ap-hero:hover { transform: translateY(-1px); }
.ap-hero.on { border-color: var(--ink); box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.1); }
.ap-hero-crown {
  position: absolute; top: 6px; right: 7px;
  font-size: 10px; color: #b45309;
}

/* 渐变背景 */
.ap-grads { display: grid; grid-template-columns: repeat(auto-fill, minmax(88px, 1fr)); gap: 8px; }
.ap-grad {
  height: 44px; border-radius: 9px; border: 2px solid transparent;
  font-size: 11.5px; font-weight: 600; color: #1e293b;
  cursor: pointer; transition: all 150ms;
}
.ap-grad:hover { transform: translateY(-1px); }
.ap-grad.on { border-color: var(--ink); }

/* 数值项 */
.ap-rows { display: flex; flex-direction: column; gap: 16px; }
.ap-row-label {
  display: flex; align-items: center; gap: 8px;
  font-size: 12.5px; font-weight: 600; color: var(--ink); margin-bottom: 8px;
}
.ap-row-val { font-size: 12px; color: var(--teal); font-weight: 700; }
.ap-row-hint { font-size: 11px; color: var(--muted); font-weight: 400; }
.ap-row-inline { display: flex; align-items: center; justify-content: space-between; }
.ap-row-inline .ap-row-label { margin-bottom: 0; flex-direction: column; align-items: flex-start; gap: 2px; }
.ap-range { width: 100%; accent-color: var(--teal); }
.ap-seg { display: inline-flex; border: 1px solid var(--line-soft); border-radius: 8px; overflow: hidden; }
.ap-seg-btn {
  padding: 6px 16px; font-size: 12.5px; font-weight: 600;
  background: #fff; color: var(--muted); border: none; cursor: pointer;
}
.ap-seg-btn + .ap-seg-btn { border-left: 1px solid var(--line-soft); }
.ap-seg-btn.on { background: var(--teal); color: #fff; }

.ap-actions { display: flex; justify-content: flex-end; padding-top: 2px; }

/* 预览 */
.ap-col-preview { position: sticky; top: 0; }
.ap-preview-panel .panel-body { padding-bottom: 18px; }
.ap-frame {
  border-radius: 12px; padding: 14px; border: 1px solid var(--line-soft);
  transition: background 200ms;
}
.ap-frame-hero {
  border-radius: 11px; padding: 16px 15px;
  display: flex; flex-direction: column; gap: 3px;
  margin-bottom: 11px; transition: background 200ms;
}
.ap-frame-eyebrow { font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: rgba(15, 39, 64, 0.55); }
.ap-frame-title { font-family: var(--font-serif); font-size: 17px; font-weight: 700; color: #0f2740; }
.ap-frame-desc { font-size: 11px; color: rgba(15, 39, 64, 0.62); }
.ap-frame-body { display: flex; flex-direction: column; gap: 8px; }
.ap-frame-card {
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.9);
  border-radius: 9px; padding: 10px 12px;
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  backdrop-filter: blur(6px);
}
.ap-frame-card-title { font-size: 12.5px; font-weight: 600; color: #1e293b; }
.ap-frame-bar {
  flex: 1; max-width: 130px; height: 6px; border-radius: 99px;
  background: rgba(15, 23, 42, 0.08); overflow: hidden;
}
.ap-frame-bar i { display: block; height: 100%; border-radius: 99px; transition: background 200ms; }
.ap-frame-pill {
  font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 99px;
}
.ap-frame-link { font-size: 11.5px; font-weight: 700; }

@media (max-width: 1180px) {
  .ap-grid { grid-template-columns: 1fr; }
  .ap-col-preview { position: static; }
}
</style>
