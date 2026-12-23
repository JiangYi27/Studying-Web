<template>
  <!-- ========== 手机：照小程序 pages/extension 列表页（桌面 DOM 完全不动） ========== -->
  <div v-if="isMobile" class="ext-mobile">
    <div class="mx-head">
      <button
        type="button" class="mx-fav" :class="{ on: mobileOnlyFav }"
        :title="mobileOnlyFav ? '显示全部资料' : '只看收藏'"
        @click="mobileOnlyFav = !mobileOnlyFav"
      ><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-star"/></svg><b>{{ mobileFavCount }}</b></button>
      <h2 class="mx-title">拓展知识</h2>
    </div>

    <div class="mx-search">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
      <input v-model="mobileKeyword" type="search" placeholder="搜索资料标题或简介" />
      <button v-if="mobileKeyword" type="button" class="mx-search-clear" title="清空" @click="mobileKeyword = ''">
        <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg>
      </button>
    </div>

    <!-- 阅读态：沿用 H5 的正文渲染与 VIP 试读遮罩，只把壳换成小程序式 -->
    <div v-if="reading" class="ext-content reading mx-read">
      <div class="mx-read-head">
        <button type="button" @click="backToList"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回</button>
        <span>{{ currentTitle }}</span>
      </div>
      <div class="mx-readbar"><i :style="{ width: readPct + '%' }"></i></div>
      <div v-if="loadingContent" class="mx-loading">加载中…</div>
      <template v-else>
        <article class="markdown-body" v-html="contentHtml"></article>
        <div v-if="previewLocked" class="ext-preview-lock">
          <div class="ext-preview-fade"></div>
          <div class="ext-preview-card">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg>
            <p class="ext-preview-title">试读结束</p>
            <p class="ext-preview-desc">普通账号每篇可试读前 {{ previewPercent }}%，开通 VIP 后即可阅读全文。</p>
          </div>
        </div>
        <div class="mx-read-nav">
          <button type="button" :disabled="!prevDoc" @click="open(prevDoc)">上一篇</button>
          <button type="button" :disabled="!nextDoc" @click="open(nextDoc)">下一篇</button>
        </div>
      </template>
    </div>

    <template v-else>
      <div v-if="loadingList" class="mx-loading">资料加载中…</div>
      <template v-else>
        <!-- 继续阅读：只记当前站点的最后一类+最后一篇，跟小程序 ext_last_read 同口径 -->
        <button v-if="mobileLast && !mobileSearching" type="button" class="mx-last" @click="openMobileLast">
          <span class="mx-last-lbl">继续阅读</span>
          <span class="mx-last-row"><b>{{ mobileLast.title }}</b><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></span>
        </button>
        <div v-if="mobileSearching" class="mx-meta">找到 {{ mobileResultCount }} 篇</div>

        <section v-for="cat in mobileCats" :key="cat.key" class="mx-cat">
          <button type="button" class="mx-cat-head" @click="toggleMobileCat(cat.key)">
            <span class="mx-cat-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg></span>
            <b>{{ cat.label }}</b>
            <em>{{ cat.docs.length }} 篇</em>
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(mobileSearching || mobileExpanded[cat.key] ? 'chevron-up' : 'chevron-down')"/></svg>
          </button>
          <div v-if="mobileSearching || mobileExpanded[cat.key]" class="mx-cat-body">
            <div v-for="doc in cat.docs" :key="doc.id" class="mx-doc" @click="openMobileDoc(doc, cat.key)">
              <span class="mx-doc-ic"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-lines"/></svg></span>
              <span class="mx-doc-body">
                <b>{{ doc.title }}</b>
                <small>{{ doc.sub || cardNote(doc) }}</small>
              </span>
              <button
                type="button" class="mx-doc-fav" :class="{ on: doc.fav }"
                :title="doc.fav ? '取消收藏' : '收藏'" @click.stop="toggleMobileFav(doc.id)"
              ><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-star"/></svg></button>
            </div>
          </div>
        </section>

        <div v-if="!mobileCats.length" class="mx-empty">
          <span v-if="mobileSearching">没有匹配「{{ mobileKeyword }}」的资料</span>
          <span v-else-if="mobileOnlyFav">还没有收藏任何资料</span>
          <span v-else>暂无拓展资料</span>
        </div>
      </template>
    </template>
  </div>

  <div v-else class="ext-view">
    <!-- 卡片式首页（默认视图） -->
    <div v-if="!reading" class="ext-home">
      <!-- 顶部：返回 + 分类 Tab + 搜索 -->
      <div class="ext-topbar">
        <button class="ext-back" @click="goBack"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回</button>
        <div v-if="categories.length > 1" class="ext-tabs">
          <button
            v-for="cat in categories" :key="cat.key"
            class="ext-tab" :class="{ active: activeKey === cat.key }"
            @click="switchCategory(cat)"
          >
            {{ cat.label }}
            <span v-if="cat.docs.length" class="ext-tab-count">{{ cat.docs.length }}篇</span>
          </button>
        </div>
        <div class="ext-search">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
          <input v-model="searchQuery" placeholder="搜索文档" />
        </div>
      </div>

      <div v-if="loadingList" class="ext-placeholder center">加载中…</div>
      <template v-else>
        <!-- 继续阅读：上次读到的那篇。手机上原来就有这条，桌面补齐。
             注意现在**不会自动跳进去**（见 loadList），点一下才进。 -->
        <button
          v-if="mobileLast && !isSearching"
          type="button" class="ext-resume" @click="openMobileLast"
        >
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-bookmark"/></svg>
          <span class="ext-resume-lbl">继续阅读</span>
          <span class="ext-resume-title">{{ mobileLast.title }}</span>
          <svg class="ui-svg ext-resume-caret" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
        </button>

        <!-- 搜索结果计数：告诉用户当前筛出多少篇；清除按钮便于一键回全部 -->
        <div v-if="isSearching" class="ext-result-bar">
          <span>找到 <b>{{ filteredDocs.length }}</b> 篇相关资料</span>
          <button type="button" @click="clearSearch"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg> 清除搜索</button>
        </div>

        <!-- 分类导览：给新手一个「从哪开始」的入口（数据来自 config/extension-categories.json 的 guide，
             没有 guide 的分类不渲染，搜索时不显示，避免挡搜索结果） -->
        <div v-if="activeGuide && !isSearching" class="ext-guide">
          <div class="ext-guide-head">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-compass"/></svg>
            <div class="ext-guide-headtext">
              <strong>{{ activeGuide.title }}</strong>
              <span>{{ activeGuide.sub }}</span>
            </div>
            <button class="ext-guide-start" @click="startLearning">
              <span>从第 1 篇开始</span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg>
            </button>
          </div>
          <ul class="ext-guide-stages">
            <li v-for="st in activeGuide.stages" :key="st.name">
              <span class="ext-guide-name">{{ st.name }}</span>
              <span class="ext-guide-range">{{ st.range }}</span>
            </li>
          </ul>
        </div>

        <template v-if="filteredDocs.length">
          <div v-if="categories.length <= 1" class="ext-section-title">{{ activeCatLabel }}</div>
          <!-- 篇数少时按实际数量定列并居中，避免 3 篇卡挤在左侧、右边空一大片 -->
          <div class="ext-cards" :class="cardGridClass">
            <button
              v-for="doc in filteredDocs" :key="doc.id"
              class="ext-card" :class="{ 'has-cover': !!coverOf(doc.id) }" @click="open(doc)"
              :title="cardNote(doc) || doc.title"
            >
              <!-- 封面（口语表达等已配置封面的文档才有）。
                   ⚠️ SVG 走 v-html 塞进 .ext-cover-art —— 「推荐」角标必须放在它**外面**，
                      放里面会被 v-html 的内容整个覆盖掉。 -->
              <div v-if="coverOf(doc.id)" class="ext-cover" :class="[coverOf(doc.id).theme, { 'is-img': !!coverOf(doc.id).img }]">
                <img v-if="coverOf(doc.id).img" class="ext-cover-art" :src="coverOf(doc.id).img" alt="" loading="lazy">
                <span v-else class="ext-cover-art" v-html="coverOf(doc.id).svg"></span>
                <span v-if="coverOf(doc.id).img" class="ext-badge">{{ docTypeLabel(doc.id) }}</span>
                <span v-if="coverOf(doc.id).img" class="ext-cover-blur" aria-hidden="true"></span>
                <span v-if="isRecommended(doc.id)" class="ext-rec">
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>推荐
                </span>
              </div>
              <div class="ext-card-body">
                <div class="ext-card-top">
                  <svg class="ui-svg ext-card-icon" aria-hidden="true"><use :href="iconHref(fileIcon(doc.id))"/></svg>
                  <span class="ext-card-title">{{ doc.title }}</span>
                  <span class="ext-card-badge">{{ docTypeLabel(doc.id) }}</span>
                </div>
                <span v-if="cardNote(doc)" class="ext-card-desc">{{ cardNote(doc) }}</span>
              </div>
            </button>
          </div>
        </template>
        <div v-else-if="isSearching" class="ext-placeholder center">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
          <p>未找到匹配的文档</p>
        </div>
        <div v-else class="ext-placeholder center">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-box-open"/></svg>
          <p>该分类下暂无文档</p>
        </div>
      </template>
    </div>

    <!-- 阅读模式 -->
    <div v-else class="ext-content reading">
      <div class="ext-reading-head">
        <button class="ext-back" @click="backToList"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 返回列表</button>
        <span class="ext-doc-name">{{ currentTitle }}</span>
        <div class="ext-head-actions">
          <span v-if="docSeq" class="ext-doc-seq">{{ docSeq }}</span>
          <!-- 本篇已收藏条数：收藏原来只有图标变色，点完没有任何"收藏了几条"的反馈 -->
          <span v-if="favAllowed && favCount" class="ext-fav-count" :title="`本篇已收藏 ${favCount} 条`">
            <svg viewBox="0 0 20 26" aria-hidden="true"><path d="M4 2h12a2 2 0 0 1 2 2v18.5l-8-5.2-8 5.2V4a2 2 0 0 1 2-2z"/></svg>
            <span>{{ favCount }}</span>
          </span>
          <button
            v-if="isFavDoc"
            class="ext-self-test" :class="{ on: selfTest }"
            @click="toggleSelfTest" title="自测模式：遮住中文释义，看着英文回忆中文"
          >
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(selfTest ? 'eye' : 'eye-slash')"/></svg>
            <span>{{ selfTest ? '退出自测' : '自测模式' }}</span>
          </button>
          <div class="ext-auto-nav">
            <button class="nav-btn" :disabled="!prevDoc" @click="open(prevDoc)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg></button>
            <button class="nav-btn" :disabled="!nextDoc" @click="open(nextDoc)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg></button>
          </div>
        </div>
      </div>
      <div class="ext-progress"><div class="ext-progress-fill" :style="{ width: readPct + '%' }"></div></div>
      <div v-if="loadingContent" class="ext-placeholder center">加载内容中…</div>
      <template v-else>
        <!-- 左侧章节目录：仅桌面显示、标题≥2 即出现（旧口径≥4 让多数短文没有目录），点标题跳到对应位置 -->
        <div v-if="!isMobile && toc.length >= 2" class="ext-toc">
          <div class="ext-toc-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-ul"/></svg> 目录</div>
          <div class="ext-toc-list">
            <button
              v-for="(item, i) in toc" :key="item.id"
              type="button" class="ext-toc-item"
              :class="{ active: activeToc === item.id, sub: item.level === 3 }"
              :title="item.full || item.text" @click="goToc(item)"
            >
              <span v-if="item.level !== 3" class="ext-toc-num">{{ item.num || item.seq }}</span>
              <span class="ext-toc-text">{{ item.text }}</span>
            </button>
          </div>
        </div>
        <div class="ext-article" :class="{ 'with-toc': !isMobile && toc.length >= 2 }">
          <article class="markdown-body" v-html="contentHtml"></article>
          <!-- VIP 试读遮罩：普通档只能看前 N%，底部覆盖并提示升级 -->
          <div v-if="previewLocked" class="ext-preview-lock">
            <div class="ext-preview-fade"></div>
            <div class="ext-preview-card">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-crown"/></svg>
              <p class="ext-preview-title">试读结束</p>
              <p class="ext-preview-desc">普通账号每篇可试读前 {{ previewPercent }}%，开通 VIP 后即可阅读全文。</p>
            </div>
          </div>
          <div class="ext-nav">
            <button class="nav-btn" :disabled="!prevDoc" @click="open(prevDoc)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 上一篇</button>
            <button class="nav-btn" :disabled="!nextDoc" @click="open(nextDoc)">下一篇 <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg></button>
          </div>
        </div>
      </template>
      <!-- 返回顶部不在这里实现：AppShell 已全局挂 <BackToTop>（监听 .shell-content），
           本页再放一个就会出现两个同色同尺寸的按钮（右下角上下各一个）。 -->
    </div>

    <!-- 全空兜底 -->
    <div v-if="!loadingList && !categories.length" class="ext-placeholder center">
      <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-folder-open"/></svg>
      <p>暂无拓展知识</p>
    </div>
  </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import http from '@/api/http';
import { useSiteStore } from '@/stores/siteStore';
import { useUserStore } from '@/stores/userStore';
import { readPref, writePref } from '@/lib/userPrefs';
import { enhanceMarkdown } from '@/lib/mdEnhance';
import { getExtCover } from './ext-covers';
import {
  isFavoriteDoc, initExtFavorites, applyFavorites,
  loadExtFavorites, saveExtFavorite, detachFavClicks, markChineseForSelfTest,
} from '@/lib/extFavorite';
import '@/markdown.css';
import './extension.css';

export default {
  name: 'ExtensionView',
  setup() {
    const siteStore = useSiteStore();
    const userStore = useUserStore();
    const router = useRouter();
    const categories = ref([]);
    const activeKey = ref('');
    const reading = ref(false);
    const currentId = ref('');
    const contentHtml = ref('');
    const loadingList = ref(true);
    const loadingContent = ref(false);
    const searchQuery = ref('');
    const readPct = ref(0);
    const favMap = ref({}); // 当前文档的收藏集合 {itemKey: true}
    // 「推荐」篇目由管理员在后台勾选，服务端下发 id 列表；静态封面 rec 只作接口失败兜底。
    const recommendedIds = ref([]);
    const recommendedLoaded = ref(false);
    const isFavDoc = ref(false); // 当前是否为支持收藏/自测的英语文档
    const selfTest = ref(false); // 自测模式：遮住中文释义
    // 桌面阅读态的左侧章节目录：[{id, text, level}]；标题≥4 才显示（长文才值得配目录）
    const toc = ref([]);
    const activeToc = ref('');

    /* ===== 手机端：照小程序 pages/extension 的列表结构 =====
       桌面逻辑一行不改；这里只额外派生一份「分类手风琴 + 收藏 + 搜索」的视图数据。 */
    const isMobile = ref(typeof window !== 'undefined' && window.innerWidth <= 900);
    const mobileKeyword = ref('');
    const mobileOnlyFav = ref(false);
    const mobileExpanded = reactive({});
    const mobileFavIds = ref(readPref('extDocFavV1', {}) || {});
    function syncMobile() { isMobile.value = window.innerWidth <= 900; }

    function mobileSub(doc) {
      const c = getExtCover(doc.id);
      return doc.description || (c && c.meta) || '';
    }
    /**
     * 是否为推荐篇目。权威来源 = 后台勾选后服务端下发的 id 列表；
     * 只有接口没拿到（网络失败/配置损坏）时才回落到封面里的静态 rec 标记。
     */
    function isRecommended(id) {
      if (recommendedLoaded.value) return recommendedIds.value.includes(id);
      const c = getExtCover(id);
      return !!(c && c.rec);
    }
    /**
     * 推荐篇目前排。
     * ⚠️ 只在展示层排序，**不改文件名**：文件名就是文档 id，也是收藏的存储键，
     *    改名会让线上收藏整体失联。服务端返回的数组保持原顺序（文件名数字序）。
     * 组内仍按原顺序（Array.sort 稳定），只把勾选为推荐的提到前面。
     */
    function sortByRecommended(docs) {
      const list = Array.isArray(docs) ? docs.slice() : [];
      return list.sort((a, b) => (isRecommended(b.id) ? 1 : 0) - (isRecommended(a.id) ? 1 : 0));
    }
    const mobileCats = computed(() => {
      const kw = mobileKeyword.value.trim().toLowerCase();
      return categories.value.map((cat) => {
        const docs = sortByRecommended(cat.docs)
          // 小程序不做 PDF 预览：直接从列表摘掉，免得点进去是死链
          .filter((d) => !/\.pdf$/i.test((d && d.id) || ''))
          .filter((d) => !mobileOnlyFav.value || mobileFavIds.value[d.id])
          .filter((d) => !kw
            || String(d.title || '').toLowerCase().includes(kw)
            || mobileSub(d).toLowerCase().includes(kw))
          .map((d) => ({ ...d, sub: mobileSub(d), fav: !!mobileFavIds.value[d.id] }));
        return { ...cat, docs };
      }).filter((c) => c.docs.length > 0);
    });
    const mobileFavCount = computed(() => Object.values(mobileFavIds.value).filter(Boolean).length);
    const mobileSearching = computed(() => !!mobileKeyword.value.trim());
    const mobileResultCount = computed(() => mobileCats.value.reduce((n, c) => n + c.docs.length, 0));
    // 「继续阅读」的目标文档。必须是 ref：readLast() 直接读 localStorage，
    // computed 里放它不是响应式依赖，看完一篇回来「继续阅读」还会指向上一篇。
    const lastRead = ref(readLast());
    const mobileLast = computed(() => {
      const saved = lastRead.value;
      if (!saved || !saved.id) return null;
      for (const cat of categories.value) {
        const doc = cat.docs.find((d) => d.id === saved.id);
        if (doc) return { id: doc.id, title: doc.title, catKey: cat.key };
      }
      return null;
    });
    function toggleMobileCat(key) { mobileExpanded[key] = !mobileExpanded[key]; }
    function toggleMobileFav(id) {
      const next = { ...mobileFavIds.value };
      if (next[id]) delete next[id]; else next[id] = true;
      mobileFavIds.value = next;
      writePref('extDocFavV1', next);
    }
    function openMobileDoc(doc, catKey) {
      activeKey.value = catKey;
      open(doc);
    }
    function openMobileLast() {
      const lr = mobileLast.value;
      if (!lr) return;
      const cat = categories.value.find((c) => c.key === lr.catKey);
      const doc = cat && cat.docs.find((d) => d.id === lr.id);
      if (doc) openMobileDoc(doc, lr.catKey);
    }

    /**
     * 收藏功能是否对该账号开放（VIP 权益 extFavorite）。
     * ⚠️ 读 entitlements（服务端算好的口径），不要自己拼 vip.benefits。
     * ⚠️ entitlements 缺失时 entitlement() 返回 false → 普通档不注入收藏按钮（宁少不多）。
     */
    const favAllowed = computed(() => userStore.entitlement('extFavorite'));
    // 当前文档已收藏条数（favMap 里值为 false 的是「取消后留下的键」，要滤掉）
    const favCount = computed(() => Object.values(favMap.value || {}).filter(Boolean).length);

    /**
     * 试读比例（来自正文接口的 previewRatio；1 = 全文）。
     * 服务端已按档位截断正文，这里只负责渲染底部遮罩。
     */
    const previewRatio = ref(1);
    const previewLocked = computed(() => Number.isFinite(previewRatio.value) && previewRatio.value > 0 && previewRatio.value < 1);
    const previewPercent = computed(() => Math.round((Number(previewRatio.value) || 1) * 100));

    // 返回：优先回上一页，无历史则回主页
    function goBack() {
      if (window.history && window.history.length > 1) window.history.back();
      else router.push('/home');
    }

    const activeCat = computed(() =>
      categories.value.find((c) => c.key === activeKey.value) || categories.value[0] || null
    );
    const activeCatLabel = computed(() => (activeCat.value ? activeCat.value.label : ''));
    // 分类导览（后端 list() 透传 cat.guide）；没有就是 null
    const activeGuide = computed(() => (activeCat.value && activeCat.value.guide) || null);
    const activeDocs = computed(() => (activeCat.value ? activeCat.value.docs : []));
    // 桌面卡片、上一篇/下一篇、第 N/M 篇都走同一份顺序（推荐在前）
    const orderedDocs = computed(() => sortByRecommended(activeDocs.value));

    // 搜索防抖：输入时 180ms 后才重算列表，避免每敲一个字符就重排整页卡片
    const debouncedQuery = ref('');
    let searchTimer = null;
    // ⚠️ watch 必须在 setup 顶层注册；此处用 import 的 watch（见文件头）
    watch(searchQuery, (v) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { debouncedQuery.value = v; }, 180);
    });
    // 搜索过滤（封面卡片的 meta 也参与匹配，否则"1000""219"这类关键词搜不到）
    const filteredDocs = computed(() => {
      const q = debouncedQuery.value.trim().toLowerCase();
      if (!q) return orderedDocs.value;
      return orderedDocs.value.filter((d) => {
        if (d.title.toLowerCase().includes(q)) return true;
        if (d.description && d.description.toLowerCase().includes(q)) return true;
        const c = getExtCover(d.id);
        return !!(c && c.meta && c.meta.toLowerCase().includes(q));
      });
    });
    const isSearching = computed(() => !!debouncedQuery.value.trim());
    // 列表只有 1~3 篇时按实际数量定列 + 居中，避免「作文 3 篇」只占左侧一小块
    const cardGridClass = computed(() => {
      const n = filteredDocs.value.length;
      if (n === 1) return 'single';
      if (n >= 2 && n <= 3) return 'few cols-' + n;
      return '';
    });
    function clearSearch() {
      searchQuery.value = '';
      clearTimeout(searchTimer);
      debouncedQuery.value = '';
    }

    const currentIdx = computed(() => orderedDocs.value.findIndex((d) => d.id === currentId.value));
    const prevDoc = computed(() => (currentIdx.value > 0 ? orderedDocs.value[currentIdx.value - 1] : null));
    const nextDoc = computed(() =>
      (currentIdx.value >= 0 && currentIdx.value < orderedDocs.value.length - 1)
        ? orderedDocs.value[currentIdx.value + 1] : null
    );
    const currentTitle = computed(() => {
      const d = orderedDocs.value.find((x) => x.id === currentId.value);
      return d ? d.title : '';
    });
    // 阅读位置「第 N / 共 M 篇」：顺序学的时候让人知道走到哪了
    const docSeq = computed(() => (
      currentIdx.value < 0 ? '' : `第 ${currentIdx.value + 1} / ${orderedDocs.value.length} 篇`
    ));

    // 导览里「从第 1 篇开始」：按当前分类的排序打开第一篇，之后靠正文底部「下一篇」一路往下
    function startLearning() {
      const first = orderedDocs.value[0];
      if (first) open(first);
    }


    function fileIcon(id) {
      return /\.docx?$/i.test(id) ? 'file-word' : 'file-lines';
    }
    // 卡片右上角的徽章：**优先显示篇目序号**（文件名里的 01 / 02…），
    // 和「必背知识 14 篇」这类编号呼应，方便对着编号找；
    // 没有编号的文件才回落到文件类型。
    // ⚠️ 原来一律显示 "MD" —— 对所有 .md 都一样，不传达任何信息。
    function docTypeLabel(id) {
      const m = String(id).match(/^(\d{1,2})[-_]/);
      if (m) return m[1].padStart(2, '0');
      return /\.docx?$/i.test(id) ? 'DOCX' : 'MD';
    }
    // 封面配置查询（无封面返回 null）
    function coverOf(id) {
      return getExtCover(id);
    }
    // 卡片副标题：有封面且配了 meta 时用 meta（各篇口径统一），否则回落到后端抽的简介
    function cardNote(doc) {
      const c = getExtCover(doc.id);
      if (c && c.meta) return c.meta;
      return doc.description || '';
    }

    // 窄列表格（作文的「部位 / 步骤」列）：表格 auto 布局会把它压成 40~56px，
    // 中文就变成「中/间/1」竖排单字。渲染后按表头文字识别并锁最小宽度。
    // ⚠️ 收藏列插在最左，所以「部位」实际是第 2 个格子 → nth-child(2)。
    function markNarrowColTables(article) {
      if (!article) return;
      const catKey = activeCat.value && activeCat.value.key;
      const isWriting = catKey === 'writing';
      // 题型技巧是长讲义：单元格里有整句英文/整段译文，markdown.css 的 nowrap
      // 会把表撑到 1400px 只能横滚。放开换行让它贴合容器（01/02 篇同样受益）。
      const isQuestionTypes = catKey === 'question-types';
      article.querySelectorAll('table').forEach((t) => {
        // 收藏列是 enhanceMarkdown 之后才插进来的，md-enhance 数到的列数少一列，
        // 手机端按 --cols 算表格最小宽度（每列保底 5 个汉字）会偏窄 —— 这里按
        // 最终 DOM 重算一次。收藏列只有 34~44px，不能按数据列的 87px 算，
        // 否则整表凭空多出 50px 没必要的横向滚动。
        const firstRow = t.querySelector('tr');
        const finalCols = firstRow ? firstRow.children.length : 0;
        const favCols = t.querySelectorAll('thead th.ext-fav-th').length;
        if (finalCols) {
          t.style.setProperty('--cols', String(Math.max(finalCols - favCols, 1)));
          t.style.setProperty('--fav', String(favCols));
        }

        const heads = [...t.querySelectorAll('thead th, tr:first-child th')].map((th) => (th.textContent || '').trim());
        if (heads.includes('部位') || heads.includes('步骤')) t.classList.add('ext-tbl-narrow');
        // 作文类表格列多（部位 + 两版句子 + 中文），手机上必须给最小宽度横向滚动，
        // 否则五列被压到 60px，中文竖排、英文断成碎片。
        if (isWriting) t.classList.add('ext-tbl-writing');
        if (isQuestionTypes) {
          t.classList.add('ext-tbl-flow');
          // 手机上 4 列表格（差异对比）压到 390 会把首列挤成竖排，
          // 按列数给个最小宽度走横向滚动。
          const cols = (t.querySelector('tr') ? t.querySelector('tr').children.length : 0);
          if (cols >= 4) t.classList.add('ext-tbl-c4');
          else if (cols === 3) t.classList.add('ext-tbl-c3');
        }
      });
    }

    // ===== 左侧章节目录 =====
    // 只在桌面长文显示。给正文 h2/h3 补稳定 id（按出现顺序 ext-sec-N），
    // 再从 DOM 抽取目录；不依赖后端给锚点，任何已有 md 都能用。
    /**
     * 正文标题 → 目录显示名。原文直接当目录名会出现「九、 myth：中间段别踩的坑」
     * 「一、万能中间句式【背】」「四、日期序数词（1st-31st）」这类不像导航的混搭。
     * 目录是 216px 窄栏，名字必须短 —— 这里的口径是「只留能认路的中文主干」：
     *   1) 剥开头的中文序号（一、/ 二、），单独做成左侧序号 num
     *   2) 去掉拼写残留 `myth：` 与【背】之类的角标
     *   3) 去掉**英文/数字**补充说明的括号：月份（Months）→ 月份、（1st-31st）→ 删；
     *      纯中文括号（如「（续）」）保留 —— 那是内容不是译名
     *   4) 超过 16 字截断加省略号，完整标题仍在按钮 title 里
     * 正文 h2 本身不动，只改目录里的显示。
     */
    function tocLabel(raw) {
      let s = String(raw || '').trim();
      let num = '';
      const n = s.match(/^([一二三四五六七八九十百]+)、\s*/);
      if (n) { num = n[1]; s = s.slice(n[0].length); }
      s = s.replace(/^\s*myth\s*[:：]\s*/i, '');
      s = s.replace(/【[^】]*】/g, '').replace(/\[[^\]]*\]/g, '').trim();
      s = s.replace(/[（(]([^（）()]*)[）)]/g, (m, inner) => {
        const hasEn = /[A-Za-z]/.test(inner);
        const isNum = /^[\d\s\-–—./]+$/.test(inner);
        return hasEn || isNum ? '' : m;
      });
      s = s.replace(/[\s、，,·]+$/, '').replace(/\s+/g, ' ').trim();
      // 还是太长：先摘掉句尾的中文补充说明（「高频词族速查（词性转换的硬功夫）」→「高频词族速查」），
      // 摘完仍有 4 字才采用 —— 否则宁可保留原文再截断
      if (s.length > 14) {
        const bare = s.replace(/[（(][^（）()]*[）)]\s*$/, '').trim();
        if (bare.length >= 4) s = bare;
      }
      return { text: s.length > 16 ? s.slice(0, 15) + '…' : s, num };
    }
    function buildToc() {
      toc.value = [];
      activeToc.value = '';
      const article = document.querySelector('.ext-content.reading .markdown-body');
      if (!article) return;
      // 文章 H1 已经是顶部大标题，目录里不再重复一行；只收 H2/H3
      const heads = Array.from(article.querySelectorAll('h2, h3'));
      if (heads.length < 2) return;
      const list = [];
      // 没有中文序号（「一、二、」）时，序号回落到「第几个 H2」。
      // ⚠️ 2026-12-02 修：原来回落用 `i + 1`，i 是**所有标题**（含 h3）的下标 ——
      //    一篇里 h3 一多，二级标题的序号就跳成 01 / 02 / 06 / 11 / 16 / 20，
      //    读者会以为漏了两节。改成只数 h2。
      let h2seq = 0;
      heads.forEach((h, i) => {
        const id = 'ext-sec-' + i;
        h.id = id;
        const { text, num } = tocLabel(h.textContent || '');
        const full = String(h.textContent || '').replace(/\s+/g, ' ').trim();
        const level = h.tagName === 'H3' ? 3 : 2;
        if (level === 2) h2seq += 1;
        list.push({ id, text: text || '小节', full, num, level, seq: String(h2seq).padStart(2, '0') });
      });
      toc.value = list;
      activeToc.value = list.length ? list[0].id : '';
    }
    // 点目录项：滚到对应标题。
    // ⚠️ 站点实际滚动容器是 .shell-content（window 不滚），必须用 scrollIntoView；
    //    直接 window.scrollTo 看着"高亮变了但页面没动"（踩过）。block:'start' 会把标题
    //    顶到容器顶部，被吸顶头部挡住，所以滚完再回退约 80px 留白。
    function goToc(item) {
      const el = document.getElementById(item.id);
      if (!el) return;
      activeToc.value = item.id;
      const box = document.querySelector('.shell-content');
      if (box) {
        // ⚠️ 只滚容器一次：同时调 el.scrollIntoView + box.scrollTo 会两次 smooth 打架，
        //    实测落点不稳。76px 是吸顶头的高度留白。
        const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 76;
        box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      } else {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    // 阅读进度 + 返回顶部：正文随页面整体滚动，故监听 window 的滚动态势
    let scrollHandler = null;
    let scrollTarget = null;
    function startScrollWatch() {
      if (scrollHandler) return;
      let ticking = false;
      const sync = () => {
        // 滚动容器是 .shell-content（window 不滚），进度读它
        const box = document.querySelector('.shell-content');
        const y = box ? box.scrollTop : (window.scrollY || document.documentElement.scrollTop || 0);
        const h = box ? (box.scrollHeight - box.clientHeight) : (document.documentElement.scrollHeight - window.innerHeight);
        if (h <= 0) { readPct.value = 100; return; }
        readPct.value = Math.round((Math.min(y, h) / h) * 100);
        // 目录高亮：滚动容器是 .shell-content（window 不滚），所以标题位置要相对它算。
        // 节流 + 只读一次布局（几个标题，实测无卡顿；变慢再换 IntersectionObserver）。
        if (toc.value.length && !ticking) {
          ticking = true;
          requestAnimationFrame(() => {
            const box = document.querySelector('.shell-content');
            const boxTop = box ? box.getBoundingClientRect().top : 0;
            let cur = toc.value[0].id;
            for (const t of toc.value) {
              const el = document.getElementById(t.id);
              if (el && el.getBoundingClientRect().top - boxTop <= 110) cur = t.id;
            }
            activeToc.value = cur;
            ticking = false;
          });
        }
      };
      scrollHandler = sync;
      // ⛔ 本站滚动容器是 .shell-content（overflow-y:auto），window 根本不滚。
      //    绑 window 时手动滚动正文完全不触发 sync：目录高亮、进度条、返回顶部全不动。
      const box = document.querySelector('.shell-content');
      if (box) {
        scrollTarget = box;
        box.addEventListener('scroll', sync, { passive: true });
      } else {
        // 独立页没有外壳时用捕获兜住任意子容器的滚动
        scrollTarget = document;
        document.addEventListener('scroll', sync, { passive: true, capture: true });
      }
      window.addEventListener('resize', sync, { passive: true });
      sync();
    }
    function stopScrollWatch() {
      if (!scrollHandler) return;
      if (scrollTarget === document) document.removeEventListener('scroll', scrollHandler, true);
      else if (scrollTarget) scrollTarget.removeEventListener('scroll', scrollHandler);
      window.removeEventListener('resize', scrollHandler);
      scrollHandler = null;
      scrollTarget = null;
    }

    // 上次读到哪一篇：2026-10-08 起走 userPrefs 双写（本地即时 + 云端同步），
    // 不再是只留在这台机器上的 localStorage。云端字段 `lastExtensionDoc`，
    // 形状 `{ [siteKey]: { cat, id } }` —— 保留站点键，多站点时不会互相顶掉。
    function readLast() {
      const all = readPref('lastExtensionDoc', null);
      return (all && typeof all === 'object') ? (all[siteStore.siteKey] || null) : null;
    }
    function writeLast(v) {
      const all = readPref('lastExtensionDoc', null);
      writePref('lastExtensionDoc', { ...(all && typeof all === 'object' ? all : {}), [siteStore.siteKey]: v });
      lastRead.value = v;
    }

    // 列表滚动位置：进阅读页前记下，返回时还原（否则每次返回都弹回顶部，找不着刚看的那篇）
    let listScrollY = 0;
    function saveListScroll() {
      const box = document.querySelector('.shell-content');
      listScrollY = box ? box.scrollTop : (window.scrollY || 0);
    }
    function restoreListScroll() {
      nextTick(() => {
        const box = document.querySelector('.shell-content');
        if (box) box.scrollTop = listScrollY;
        else window.scrollTo(0, listScrollY);
      });
    }

    function switchCategory(cat) {
      if (!cat) return;
      activeKey.value = cat.key;
      currentId.value = '';
      contentHtml.value = '';
      toc.value = [];
      activeToc.value = '';
      reading.value = false;
      searchQuery.value = '';
      debouncedQuery.value = '';
      clearTimeout(searchTimer);
      writeLast({ cat: cat.key, id: '' });
      restoreListScroll();
    }

    function backToList() {
      closeReading();
      // 进阅读时压过一条 history，这里主动退回去，保证「浏览器后退」和按钮行为一致。
      // popstate 里 reading 已经 false，不会重复处理。
      if (readerInHistory) {
        readerInHistory = false;
        try { history.back(); } catch (_) { /* 忽略 */ }
      }
    }

    // 阅读态清理（按钮返回 / 系统返回键 / Esc 共用一条路径）
    function closeReading() {
      reading.value = false;
      contentHtml.value = '';
      favMap.value = {};
      toc.value = [];
      activeToc.value = '';
      detachFavClicks();
      stopScrollWatch();
      restoreListScroll();
    }

    // ===== 浏览器返回键 / 手机返回手势 =====
    // 阅读态只是组件内状态、没进 URL，所以按系统返回会直接离开整个「拓展知识」页，
    // 用户只能去点页面里那个返回按钮 —— 手机上尤其别扭。
    // 进阅读时压一条历史记录，「返回」先把这条吃掉，于是返回 = 回到列表。
    let readerInHistory = false;
    function syncReaderHistory(isNewEntry) {
      try {
        const state = { ...(history.state || {}), extReading: currentId.value };
        if (isNewEntry) {
          if (!readerInHistory) {
            history.pushState(state, '');
            readerInHistory = true;
          } else {
            history.replaceState(state, '');
          }
        } else if (readerInHistory) {
          // 阅读态里点「上一篇 / 下一篇」：替换而不是再压一条，
          // 否则连看五篇要按五次返回才退得出去。
          history.replaceState(state, '');
        }
      } catch (_) { /* 沙箱 / 特殊环境不支持时忽略 */ }
    }
    function onPopState() {
      if (!reading.value) return;
      readerInHistory = false;   // 栈已经被浏览器退回来了
      closeReading();
    }

    // 键盘翻页：阅读态左右方向键切换上/下篇（输入框里不抢；和 Mac 返回手势不冲突）
    function onKeydown(e) {
      if (!reading.value || loadingContent.value) return;
      const tag = (e.target && e.target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'ArrowLeft' && prevDoc.value) { e.preventDefault(); open(prevDoc.value); }
      else if (e.key === 'ArrowRight' && nextDoc.value) { e.preventDefault(); open(nextDoc.value); }
      else if (e.key === 'Escape') { e.preventDefault(); backToList(); }
    }

    async function loadList() {
      loadingList.value = true;
      try {
        // 推荐名单和文档列表并行取；名单失败不拖累列表（此时用封面静态 rec 兜底）
        const [cats, rec] = await Promise.all([
          http('/api/extension'),
          http('/api/extension/recommended').catch(() => null),
        ]);
        categories.value = cats;
        recommendedIds.value = rec && Array.isArray(rec.ids) ? rec.ids : [];
        recommendedLoaded.value = !!rec;
        categories.value = categories.value.filter((c) => !!(c.docs && c.docs.length));
        // 手机端默认展开第一个分类：小程序同款，首屏不至于全是折叠条
        if (isMobile.value && categories.value.length && !Object.keys(mobileExpanded).length) {
          mobileExpanded[categories.value[0].key] = true;
        }
        // 只记住上次停在哪个分类；**文档不再自动打开**。
        // 以前这里会直接 open(saved.id)，于是不管隔了一周还是一个月，进来都跳回
        // 上次那篇，想换一篇还得先按返回。现在改成列表顶部一条「继续阅读」，
        // 点什么才进什么。
        const saved = readLast();
        activeKey.value = saved && categories.value.some((c) => c.key === saved.cat)
          ? saved.cat : (categories.value[0] ? categories.value[0].key : '');
      } catch (_) {
        categories.value = [];
      } finally {
        loadingList.value = false;
      }
    }

    async function open(doc) {
      if (!doc) return;
      // 只在「从列表进阅读」时记位置；阅读态里点上一篇/下一篇不要覆盖列表位置
      const fromList = !reading.value;
      if (fromList) saveListScroll();
      currentId.value = doc.id;
      reading.value = true;
      readPct.value = 0;
      favMap.value = {};
      detachFavClicks();
      writeLast({ cat: activeKey.value, id: doc.id });
      syncReaderHistory(fromList);
      loadingContent.value = true;
      isFavDoc.value = isFavoriteDoc(doc.id);
      selfTest.value = false; // 新文档默认关闭自测模式
      // 收藏功能开关：普通档没有 extFavorite 权益 → 不请求、不注入 ☆ 按钮。
      // 自测模式不属于 VIP 权益，照常可用（见下方 markChineseForSelfTest）。
      const favDoc = isFavDoc.value && favAllowed.value;
      try {
        // 正文与收藏并行加载；非收藏文档（或无权收藏）跳过收藏请求
        const [data, fav] = await Promise.all([
          http(`/api/extension/${encodeURIComponent(doc.id)}?site=${encodeURIComponent(siteStore.siteKey)}`),
          favDoc ? loadExtFavorites(doc.id) : Promise.resolve({}),
        ]);
        contentHtml.value = data.html || '';
        previewRatio.value = (typeof data.previewRatio === 'number') ? data.previewRatio : 1;
        favMap.value = fav || {};
        // 滚动到顶部（容器是 .shell-content）
        const el = document.querySelector('.ext-content.reading');
        if (el) el.scrollTop = 0;
        const box = document.querySelector('.shell-content');
        if (box) box.scrollTop = 0;
        else window.scrollTo(0, 0);
      } catch (_) {
        contentHtml.value = '<p>加载失败，请重试。</p>';
      } finally {
        loadingContent.value = false;
      }
      // loadingContent 置 false 后正文分支才挂载，须等渲染完成再增强
      await nextTick();
      // 代码高亮 / 复制按钮 / 表格滚动 / 图片放大（共享方案）
      enhanceMarkdown();
      // 英语词/句文档：注入收藏按钮（仅 VIP 档）并按账号收藏状态高亮；
      // 标记中文部分供自测模式隐藏（**所有档位都做** —— 自测不是 VIP 权益）。
      if (isFavDoc.value) {
        const article = document.querySelector('.ext-content.reading .markdown-body');
        if (article) {
          initExtFavorites(article, favMap.value, toggleFav, favAllowed.value);
          markChineseForSelfTest(article);
        }
      }
      // 目录要在正文渲染 + 表格包裹（enhanceMarkdown 会插入 .md-table-wrap）完成后再抽
      markNarrowColTables(document.querySelector('.ext-content.reading .markdown-body'));
      buildToc();
      startScrollWatch();
    }

    // 自测模式开关：给正文加 self-test-active 类，遮住已标记的中文释义
    function toggleSelfTest() {
      selfTest.value = !selfTest.value;
      const article = document.querySelector('.ext-content.reading .markdown-body');
      if (article) article.classList.toggle('self-test-active', selfTest.value);
    }

    // 收藏/取消收藏当前文档某词条（乐观更新，失败回滚）
    async function toggleFav(key) {
      if (!currentId.value) return;
      const cur = !!favMap.value[key];
      const next = !cur;
      favMap.value = { ...favMap.value, [key]: next };
      const article = document.querySelector('.ext-content.reading .markdown-body');
      if (article) applyFavorites(article, favMap.value);
      try {
        await saveExtFavorite(currentId.value, key, next);
      } catch (_) {
        favMap.value = { ...favMap.value, [key]: cur };
        if (article) applyFavorites(article, favMap.value);
      }
    }

    onMounted(() => {
      window.addEventListener('resize', syncMobile);
      window.addEventListener('keydown', onKeydown);
      // 手机返回手势 / 浏览器后退：在阅读态时先回到列表，而不是退出整个页面
      window.addEventListener('popstate', onPopState);
      loadList();
    });
    onBeforeUnmount(() => {
      window.removeEventListener('resize', syncMobile);
      window.removeEventListener('keydown', onKeydown);
      window.removeEventListener('popstate', onPopState);
      clearTimeout(searchTimer);
      detachFavClicks();
      stopScrollWatch();
    });

    return {
      categories, activeKey, reading, currentId, contentHtml,
      loadingList, loadingContent, searchQuery, readPct,
      favMap, isFavDoc, selfTest, favAllowed, favCount,
      previewLocked, previewPercent, toc, activeToc, goToc,
      toggleSelfTest, clearSearch, cardGridClass, isSearching,
      filteredDocs, activeCatLabel, activeGuide, currentTitle, prevDoc, nextDoc,
      docSeq, startLearning,
      fileIcon, docTypeLabel, coverOf, cardNote, isRecommended,
      switchCategory, open, backToList, goBack,
      // 手机端（小程序式列表）
      isMobile, mobileKeyword, mobileOnlyFav, mobileCats, mobileFavCount,
      mobileSearching, mobileResultCount, mobileLast, mobileExpanded,
      toggleMobileCat, toggleMobileFav, openMobileDoc, openMobileLast,
    };
  },
};
</script>