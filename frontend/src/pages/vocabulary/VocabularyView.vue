<template>
  <div class="vocab-app vv2" :class="'layout-' + vocabLayout">
    <!-- 背景彩色光斑：主站的玻璃之所以「真」，靠的是背后有东西可透。
         这个节点平时由 AppShell 渲染，而本页不带 AppShell —— 必须自己补一份，
         否则 applyTheme() 加上的 has-blob-bg 打开了也没东西可显示。 -->
    <div id="shellBgBlobs" aria-hidden="true"><i></i><i></i><i></i></div>

    <!-- ===== 桌面端：侧栏 + 主区（手机端整块让位给下面的小程序式分支） ===== -->
    <template v-if="!isMobile">
    <aside class="vocab-sidebar">
      <div class="vocab-sidebar-logo">
        <span class="logo-mark"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M8 7h7M8 11h5"/></svg></span>
        <span>背单词</span>
      </div>

      <div class="sidebar-scroll">
        <nav ref="vocabNavEl" class="vocab-nav">
          <span class="vocab-nav-slider" :class="{ ready: navSliderReady }" :style="navSliderStyle" aria-hidden="true"></span>
          <button class="nav-btn" :class="{ active: tab === 'learn' }" @click="switchView('learn')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg><span>今天</span>
          </button>
          <button class="nav-btn" :class="{ active: tab === 'review' }" @click="switchView('review')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2M21 12a9 9 0 0 1-15.5 6.2"/><path d="M18 3v4h-4M6 21v-4h4"/></svg><span>复习</span>
            <span class="nav-badge" v-if="reviewDue">{{ reviewDue }}</span>
          </button>
          <button class="nav-btn" :class="{ active: tab === 'words' }" @click="switchView('words')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M4 6.5A2 2 0 0 1 6 4.5h4v15H6a2 2 0 0 1-2-2z"/><path d="M20 6.5a2 2 0 0 0-2-2h-4v15h4a2 2 0 0 0 2-2z"/></svg><span>词库</span>
          </button>
          <button class="nav-btn" :class="{ active: tab === 'favs' }" @click="switchView('favs')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v16l-7-4.6-7 4.6V5a1.5 1.5 0 0 1 1.5-1.5z"/></svg><span>收藏</span>
            <span class="nav-badge fav" v-if="favs.length">{{ favs.length }}</span>
          </button>
          <button class="nav-btn" :class="{ active: tab === 'stats' }" @click="switchView('stats')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 20V10M12 20V4M19 20v-7"/></svg><span>统计</span>
          </button>
          <button class="nav-btn" :class="{ active: tab === 'settings' }" @click="switchView('settings')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/><circle cx="9" cy="7" r="2" fill="#fff"/><circle cx="15" cy="12" r="2" fill="#fff"/><circle cx="8" cy="17" r="2" fill="#fff"/></svg><span>设置</span>
          </button>
        </nav>

        <div class="cur-book">
          <div class="cur-book-label">当前词书</div>
          <button class="cur-book-card" :style="{ '--bk': curAccent }" title="点击更换词书" @click="openPicker">
            <span class="cur-book-cover">
              <img v-if="curBook" :src="curBook.cover" :alt="curBook.name" />
              <svg class="ui-svg" v-else aria-hidden="true"><use href="/icons/nav-icons.svg#i-book"/></svg>
            </span>
            <span class="cur-book-info">
              <span class="cur-book-name">{{ curBook ? curBook.name : '未选择' }}</span>
              <span class="cur-book-stat"><b>{{ curInfo.learned || 0 }}</b><span>/ {{ curInfo.total || 0 }}</span></span>
              <span class="cur-book-bar"><i :style="{ width: curPct + '%' }"></i></span>
            </span>
          </button>
          <button class="cur-book-swap" @click="openPicker">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2M21 12a9 9 0 0 1-15.5 6.2"/><path d="M18 3v4h-4M6 21v-4h4"/></svg><span>更换词书</span>
          </button>
        </div>
      </div>

      <div class="sidebar-foot">
        <button class="back-btn" @click="goBack">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg><span>返回</span>
        </button>
      </div>
    </aside>

    <!-- ===== 主区域 ===== -->
    <main class="vocab-main">
      <!-- 指标带：一条玻璃带承担「在哪本书 / 读到哪 / 三个状态数」。
           取代原来的 顶栏标题 + 4 张统计卡 —— 那四张白卡占着屏幕最贵的位置，
           真背词的时候一个都用不上，整页也因此找不到视觉焦点。
           圆环 r=22 → 周长 138.23；进度按百分比换算 dasharray（不新增暴露键，
           少一个键就少一处「模板用了没 return」的静默失效机会）。 -->
      <div class="vocab-metrics">
        <div class="vm-ring">
          <svg viewBox="0 0 54 54">
            <circle cx="27" cy="27" r="22" fill="none" stroke="var(--brand-surface-3)" stroke-width="5" />
            <circle cx="27" cy="27" r="22" fill="none" stroke="var(--brand-primary)" stroke-width="5"
              stroke-linecap="round" :stroke-dasharray="(curPct * 1.3823).toFixed(1) + ' 138.23'" />
          </svg>
          <div class="vm-ring-txt">{{ Math.round(curPct) }}%</div>
        </div>
        <div class="vm-book">
          <div class="vm-name">{{ curBook ? curBook.name : '未选择词书' }}</div>
          <div class="vm-sub">已学 {{ curInfo.learned || 0 }} / {{ curInfo.total || 0 }} 词</div>
        </div>
        <div class="vm-stats">
          <div class="vm-s">
            <div class="vm-v"><span class="vm-d" style="background:var(--brand-state-error)"></span>{{ dueReviewCount }}</div>
            <div class="vm-l">待复习</div>
          </div>
          <div class="vm-s">
            <div class="vm-v"><span class="vm-d" style="background:var(--brand-state-success)"></span>{{ masteredCount }}</div>
            <div class="vm-l">已掌握</div>
          </div>
          <div class="vm-s">
            <div class="vm-v"><span class="vm-d" style="background:var(--brand-state-warning)"></span>{{ streak }}<span class="vm-u">天</span></div>
            <div class="vm-l">连续打卡</div>
          </div>
        </div>
      </div>

      <!-- ===== 学习 / 复习（v2 卡片，2026-11-28 由静态原型移植） ===== -->
      <div v-if="tab === 'learn' || tab === 'review'" class="vocab-content vv2-session">
        <VocabularyPlay
          v-if="v2Queue.length"
          :key="v2Key"
          :words="v2Queue"
          :mode="tab === 'review' ? 'review' : 'today'"
          :fav-ids="v2FavIds"
          @grade="onV2Grade"
          @done="onV2Done"
          @toggle-fav="toggleFavById"
          @restart="startV2(tab)"
          @exit="goBack"
        />
        <div v-else class="vv2-empty">
          <div class="vv2-empty-inner">
            <span class="vv2-empty-icon" :class="emptyKind">
              <svg v-if="emptyKind === 'review'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2M21 12a9 9 0 0 1-15.5 6.2"/><path d="M18 3v4h-4M6 21v-4h4"/></svg>
              <svg v-else-if="emptyKind === 'done'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.4 12.3l2.5 2.4 4.7-4.9"/></svg>
              <svg v-else-if="emptyKind === 'book'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M4 6.5A2 2 0 0 1 6 4.5h4v15H6a2 2 0 0 1-2-2z"/><path d="M20 6.5a2 2 0 0 0-2-2h-4v15h4a2 2 0 0 0 2-2z"/></svg>
              <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9" stroke-dasharray="4 4"/></svg>
            </span>
            <p class="vv2-empty-title">{{ emptyTitle }}</p>
            <p class="vv2-empty-hint" v-if="emptyHint">{{ emptyHint }}</p>
            <div class="vv2-empty-acts" v-if="!loading">
              <button v-if="!currentList" class="vv2-btn primary" @click="openPickerForce">选一本词书</button>
              <button v-else-if="tab === 'review'" class="vv2-btn primary" @click="switchView('learn')">去背今天的词</button>
              <template v-else>
                <button v-if="reviewDue" class="vv2-btn ghost" @click="goReviewTab">复习到期的词 · {{ reviewDue }}</button>
                <button v-if="freshLeft" class="vv2-btn primary" @click="startV2More">继续学新词 · 剩 {{ freshLeft }}</button>
                <button v-else class="vv2-btn ghost" @click="openPicker">换一本词书</button>
              </template>
            </div>
          </div>
        </div>
      </div>
      <div v-else-if="tab === 'words' && wordsViewMode === 'libraries'" class="vocab-content">
        <div class="list-section">
          <div class="list-header">
            <span class="list-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book"/></svg> 所有词库</span>
            <span class="list-count">{{ lists.length }} 本</span>
          </div>

          <div class="lib-group-tabs">
            <button
              v-for="g in bookGroups" :key="g.name"
              class="lib-group-tab" :class="{ active: activeGroup === g.name }"
              @click="setGroup(g.name)"
            >
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(g.icon)"/></svg>
              <span>{{ g.name }}</span>
              <span class="lib-group-num">{{ g.books.length }}</span>
            </button>
          </div>

          <div class="lib-cover-grid">
            <div
              v-for="l in groupBooks" :key="l.key"
              class="lib-cover-card" :class="{ active: l.key === currentList }"
              @click="enterLibrary(l.key)"
            >
              <div class="lib-cover">
                <img :src="l.cover" :alt="l.name" loading="lazy" />
                <span v-if="l.star" class="lib-rec"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-star"/></svg> 推荐</span>
                <span v-if="l.key === currentList" class="lib-learning">学习中</span>
              </div>
              <div class="lib-cover-name">{{ l.name }}</div>
              <div class="lib-cover-meta">
                <span>{{ l.count }} 词</span>
                <span v-if="libraryInfo(l.key).active" class="lib-cover-learned">已学 {{ libraryInfo(l.key).learned }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== 词库：单词列表 ===== -->
      <div v-else-if="tab === 'words' && wordsViewMode === 'list'" class="vocab-content">
        <div class="list-section">
          <div class="list-header">
            <button class="lib-back-btn" @click="backToLibraries"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg> 全部词库</button>
            <span class="list-title">{{ currentListName() }}</span>
            <span class="list-count">{{ filteredWords.length }} 词</span>
          </div>
          <div class="list-toolbar">
            <div class="word-search">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg>
              <input v-model="wordSearch" type="search" placeholder="搜索单词或释义" />
              <button v-if="wordSearch" class="word-search-clear" @click="wordSearch = ''"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
            </div>
            <div class="filter-tabs">
              <button v-for="fl in wordFilters" :key="fl.key" class="filter-tab" :class="{ active: currentFilter === fl.key }" @click="currentFilter = fl.key">{{ fl.label }} {{ wordFilterCount(fl.key) }}</button>
            </div>
          </div>
          <div class="scrollable-list">
            <div v-if="!filteredWords.length" class="empty-hint">没有匹配的单词</div>
            <template v-else>
              <div v-for="w in visibleWords" :key="w.id" class="list-item">
                <button class="item-main" @click="showWordDetail(w)">
                  <span class="item-word">{{ w.word }}</span>
                  <span class="item-phonetic">/{{ w.phonetic || '' }}/</span>
                  <span class="item-def">{{ formatAllTrans(w) }}</span>
                </button>
                <span class="item-status" :class="statusOf(w).cls">{{ statusOf(w).text }}</span>
                <button class="item-fav" :class="{ active: isFavId(w.id) }" @click.stop="toggleWordFav(w)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg></button>
              </div>
              <div class="list-more">
                <span class="list-more-hint">已显示 {{ visibleWords.length }} / {{ filteredWords.length }}</span>
                <button v-if="hasMoreWords" class="list-more-btn" @click="loadMoreWords">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-down"/></svg> 加载更多
                </button>
              </div>
            </template>
          </div>
        </div>
      </div>

      <!-- ===== 统计 ===== -->
      <div v-else-if="tab === 'stats'" class="vocab-content">
        <div class="stats-view">
          <div class="stats-body">
            <!-- streak hero -->
            <div class="streak-hero">
              <div class="streak-icon"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-fire"/></svg></div>
              <div class="streak-info">
                <div class="streak-num">{{ streak }}<span class="unit">天</span></div>
                <div class="streak-label">连续打卡</div>
              </div>
              <div class="streak-week">
                <div v-for="(d, i) in weekData" :key="i" class="streak-dot" :class="{ today: d.isToday, done: d.checkedIn || d.count > 0 }">
                  <div class="dot"></div><span class="dot-label">{{ d.day }}</span>
                </div>
              </div>
            </div>

            <!-- 智能建议 -->
            <div class="stats-suggestion">
              <div class="stats-suggestion-icon"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-lightbulb"/></svg></div>
              <div class="stats-suggestion-text">
                <div class="stats-suggestion-title">{{ suggestion.title }}</div>
                <div class="stats-suggestion-desc">{{ suggestion.desc }}</div>
              </div>
              <button v-if="suggestion.btn" class="stats-suggestion-btn" @click="switchView(suggestion.view)">{{ suggestion.btn }}</button>
            </div>

            <!-- stat tiles -->
            <div class="stats-cards">
              <div class="stat-tile">
                <div class="stat-tile-icon" style="background:var(--brand-state-info-light);color:var(--brand-primary);"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book-open"/></svg></div>
                <div class="stat-tile-value">{{ stats.learned }}<span class="suffix">{{ unlimitedDaily ? ' / 不限' : '/' + newPerDay }}</span></div>
                <div class="stat-tile-label">今日新学</div>
                <div class="stat-tile-trend" :class="todayVsY > 0 ? 'up' : todayVsY < 0 ? 'down' : 'neutral'">
                  <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(todayVsY > 0 ? 'arrow-trend-up' : todayVsY < 0 ? 'arrow-trend-down' : 'minus')"/></svg>
                  {{ todayVsY > 0 ? '+' : '' }}{{ todayVsY }} vs 昨日
                </div>
              </div>
              <div class="stat-tile">
                <div class="stat-tile-icon" style="background:var(--brand-state-info-light);color:var(--brand-primary);"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-trend-up"/></svg></div>
                <div class="stat-tile-value">{{ avgPerDay }}</div>
                <div class="stat-tile-label">日均学习</div>
                <div class="stat-tile-trend neutral">本周 {{ weekTotal }} 词</div>
              </div>
              <div class="stat-tile">
                <div class="stat-tile-icon" style="background:var(--brand-state-success-light);color:var(--brand-state-success);"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trophy"/></svg></div>
                <div class="stat-tile-value">{{ masteredCount }}</div>
                <div class="stat-tile-label">已掌握</div>
                <div class="stat-tile-trend neutral">共 {{ wordData.length }} 词</div>
              </div>
              <div class="stat-tile">
                <div class="stat-tile-icon" style="background:var(--brand-state-success-light);color:var(--brand-state-success);"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-percent"/></svg></div>
                <div class="stat-tile-value">{{ accuracy }}<span class="suffix">%</span></div>
                <div class="stat-tile-label">今日正确率</div>
                <div class="stat-tile-trend neutral">{{ totalAns }} 次答题</div>
              </div>
            </div>

            <!-- 近7天趋势 -->
            <div class="stats-block">
              <div class="stats-block-header">
                <span class="stats-block-title">近7天学习趋势</span>
                <span class="stats-block-sub">本周 {{ weekTotal }} 词</span>
              </div>
              <div class="bar-chart">
                <div v-for="(d, i) in weekData" :key="i" class="bar-col">
                  <span class="bar-value">{{ d.count > 0 ? d.count : ' ' }}</span>
                  <div class="bar-wrap">
                    <div class="bar" :class="[(d.isToday ? 'today' : 'other'), (d.count > 0 ? 'has-data' : '')]" :style="{ height: barHeight(d.count) + 'px' }"></div>
                  </div>
                  <span class="bar-label" :class="d.isToday ? 'today' : 'other'">{{ d.day }}</span>
                </div>
              </div>
            </div>

            <!-- 热力图 -->
            <div class="stats-block">
              <div class="stats-block-header">
                <span class="stats-block-title">学习日历</span>
                <span class="stats-block-sub">近30天</span>
              </div>
              <div class="heatmap-grid">
                <div v-for="(c, i) in heatmapCells" :key="i" class="heatmap-cell" :class="'l' + c.level" :title="c.date + ': ' + c.count + ' 词'"></div>
              </div>
              <div class="heatmap-legend">
                <span>少</span>
                <span class="swatch" style="background:var(--brand-surface-3);"></span>
                <span class="swatch" style="background:#c7d2fe;"></span>
                <span class="swatch" style="background:#a5b4fc;"></span>
                <span class="swatch" style="background:#818cf8;"></span>
                <span class="swatch" style="background:var(--brand-primary);"></span>
                <span>多</span>
              </div>
            </div>

            <!-- 掌握度 + 进度 -->
            <div class="stats-detail-grid">
              <div class="stats-block">
                <div class="stats-block-header"><span class="stats-block-title">掌握度分布</span></div>
                <div class="mastery-ring-wrap">
                  <div class="mastery-ring">
                    <svg viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="var(--brand-surface-3)" stroke-width="8"/>
                      <circle cx="50" cy="50" r="42" fill="none" stroke="var(--brand-state-success)" stroke-width="8" :stroke-dasharray="masteredArc + ' ' + ringC" stroke-linecap="round"/>
                      <circle cx="50" cy="50" r="42" fill="none" stroke="var(--brand-state-warning)" stroke-width="8" :stroke-dasharray="learningArc + ' ' + ringC" :stroke-dashoffset="-masteredArc" stroke-linecap="round"/>
                    </svg>
                    <div class="mastery-ring-center">
                      <div class="mastery-ring-pct">{{ Math.round(masteredPct) }}%</div>
                      <div class="mastery-ring-label">已掌握</div>
                    </div>
                  </div>
                  <div class="mastery-legend">
                    <div class="mastery-legend-row"><span class="dot" style="background:var(--brand-state-success);"></span><span class="label">已掌握</span><span class="count">{{ masteredCount }}</span></div>
                    <div class="mastery-legend-row"><span class="dot" style="background:var(--brand-state-warning);"></span><span class="label">学习中</span><span class="count">{{ learningCount }}</span></div>
                    <div class="mastery-legend-row"><span class="dot" style="background:var(--brand-surface-3);"></span><span class="label">未开始</span><span class="count">{{ newCount }}</span></div>
                  </div>
                </div>
              </div>
              <div class="stats-block">
                <div class="stats-block-header">
                  <span class="stats-block-title">{{ currentListName() }} 进度</span>
                  <span class="stats-block-sub">{{ libraryInfo(currentList).learned }} / {{ wordData.length }}</span>
                </div>
                <div style="height:10px;background:var(--brand-surface-3);border-radius:5px;overflow:hidden;display:flex;margin-bottom:10px;">
                  <div :style="{ width: masteredPct + '%', background: 'var(--brand-state-success)' }"></div>
                  <div :style="{ width: learningPct + '%', background: 'var(--brand-state-warning)' }"></div>
                </div>
                <div style="font-size:12px;color:var(--brand-ink-2);line-height:1.8;">
                  剩余 <span style="font-weight:700;color:var(--brand-ink);">{{ remainingWords }}</span> 词待学
                  <span v-if="daysLeft !== '--'"><br>按当前速度约 <span style="font-weight:700;color:var(--brand-primary);">{{ daysLeft }}</span> 天完成</span>
                </div>
              </div>
            </div>

            <!-- 今日答题分布 -->
            <div class="stats-block">
              <div class="stats-block-header">
                <span class="stats-block-title">今日答题分布</span>
                <span class="stats-block-sub">{{ totalAns }} 次答题</span>
              </div>
              <div v-for="(r, i) in ansRows" :key="i" class="answer-row">
                <span class="dot" :style="{ background: r.color }"></span>
                <span class="label">{{ r.label }}</span>
                <div class="bar-track"><div class="bar-fill" :style="{ width: r.pct + '%', background: r.color }"></div></div>
                <span class="num">{{ r.count }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== 收藏生词本（favs 是全局一份、跨书共享） ===== -->
      <div v-else-if="tab === 'favs'" class="vocab-content">
        <div class="fav-view">
          <div class="fv-head">
            <div class="fv-icon"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg></div>
            <div class="fv-headtxt">
              <div class="fv-title">收藏生词本</div>
              <div class="fv-sub">
                共 <b>{{ favs.length }}</b> 个词<span v-if="favBookCount"> · 来自 <b>{{ favBookCount }}</b> 本词书</span>
              </div>
            </div>
            <button class="fv-start" v-if="favs.length" @click="startFavCram">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-play"/></svg>背这些收藏的词
            </button>
          </div>

          <div class="fv-panel" v-if="favs.length">
            <div class="fv-list">
              <div v-for="f in favWordRows" :key="f.id" class="fv-row">
                <span class="fv-w">{{ f.word }}</span>
                <span class="fv-pos">{{ f.pos }}</span>
                <span class="fv-def">{{ f.definition }}</span>
                <span class="fv-book" v-if="f.bookName">{{ f.bookName }}</span>
                <button class="fv-del" title="取消收藏" @click="toggleFavById(f.id)">
                  <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg>
                </button>
              </div>
            </div>
          </div>

          <div class="fv-empty" v-else>
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg>
            <div class="fv-empty-t">还没有收藏的词</div>
            <div class="fv-empty-d">
              背单词时点卡片右上角的心形，或在词库列表里点某一行右侧的心形，就会收进这里。
              收藏是跨词书的 —— 换书之后它们仍然在这儿。
            </div>
          </div>
        </div>
      </div>

      <!-- ===== 设置 ===== -->
      <div v-else-if="tab === 'settings'" class="vocab-content">
        <div class="settings-view">
          <div class="settings-block">
            <div class="settings-block-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-gauge-high"/></svg> 学习量</div>
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">每轮新词数</div>
                <div class="settings-hint">一次坐下来背多少个新词，背完这一轮会给出「继续学下一轮」的入口</div>
              </div>
              <div class="settings-stepper">
                <button @click="updateSetting('batchSize', settings.batchSize - settingStep('batchSize'))" :disabled="settings.batchSize <= settingMin('batchSize')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-minus"/></svg></button>
                <span>{{ settings.batchSize }}</span>
                <button @click="updateSetting('batchSize', settings.batchSize + settingStep('batchSize'))" :disabled="settings.batchSize >= settingMax('batchSize')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg></button>
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">每日新词上限</div>
                <div class="settings-hint">每天最多学多少个新词；继续往下调到底就是「不限量」，想背多少背多少</div>
              </div>
              <div class="settings-stepper">
                <button @click="updateSetting('newPerDay', settings.newPerDay <= settingMin('newPerDay') ? 0 : settings.newPerDay - settingStep('newPerDay'))" :disabled="settings.newPerDay === 0"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-minus"/></svg></button>
                <span>{{ settings.newPerDay === 0 ? '不限' : settings.newPerDay }}</span>
                <button @click="updateSetting('newPerDay', settings.newPerDay === 0 ? settingMin('newPerDay') : settings.newPerDay + settingStep('newPerDay'))" :disabled="settings.newPerDay >= settingMax('newPerDay')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg></button>
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">每轮复习上限</div>
                <div class="settings-hint">一次复习最多铺开多少个到期词，剩下的下一轮再来</div>
              </div>
              <div class="settings-stepper">
                <button @click="updateSetting('reviewBatch', settings.reviewBatch - settingStep('reviewBatch'))" :disabled="settings.reviewBatch <= settingMin('reviewBatch')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-minus"/></svg></button>
                <span>{{ settings.reviewBatch }}</span>
                <button @click="updateSetting('reviewBatch', settings.reviewBatch + settingStep('reviewBatch'))" :disabled="settings.reviewBatch >= settingMax('reviewBatch')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg></button>
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">打卡最低答题数</div>
                <div class="settings-hint">当日答题达到这个数量才算打卡，避免打开页面就点亮</div>
              </div>
              <div class="settings-stepper">
                <button @click="updateSetting('checkinMin', settings.checkinMin - settingStep('checkinMin'))" :disabled="settings.checkinMin <= settingMin('checkinMin')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-minus"/></svg></button>
                <span>{{ settings.checkinMin }}</span>
                <button @click="updateSetting('checkinMin', settings.checkinMin + settingStep('checkinMin'))" :disabled="settings.checkinMin >= settingMax('checkinMin')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-plus"/></svg></button>
              </div>
            </div>
            <div class="settings-row">
              <div class="settings-info">
                <div class="settings-label">自动发音</div>
                <div class="settings-hint">翻到新词时自动朗读，关掉后只能手动点发音</div>
              </div>
              <button class="settings-switch" :class="{ on: settings.autoSpeak }" @click="updateSetting('autoSpeak', !settings.autoSpeak)">
                <span class="knob"></span>
              </button>
            </div>
          </div>

          <div class="settings-block">
            <div class="settings-block-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-flag-checkered"/></svg> 怎样才算「背完」</div>
            <div class="settings-note">
              <div class="note-row"><span class="note-key">一轮</span><span class="note-val">每轮新词数决定一次背多少；本轮没记住的词会留在本轮里，可以「再来一轮」清掉</span></div>
              <div class="note-row"><span class="note-key">今日目标</span><span class="note-val">当天新学的词数达到「每日新词上限」即算完成；额度用完仍可「超额继续学」或做巩固</span></div>
              <div class="note-row"><span class="note-key">整本词库</span><span class="note-val">这本书所有词都学过至少一遍；之后可以「只背没掌握的」或「整本重过一遍」，随时都能再背</span></div>
              <div class="note-row"><span class="note-key">一轮复习</span><span class="note-val">到期词里答「认识」才会出队，队列清空即本轮复习完成；答「模糊/不认识」的词会回到队尾再来一遍</span></div>
            </div>
          </div>

          <div class="settings-block">
            <div class="settings-block-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-info"/></svg> 掌握标准</div>
            <div class="settings-note">
              <div class="note-row"><span class="note-key">已掌握</span><span class="note-val">连续答对 4 次，复习间隔从 1 天逐步拉长到 14 天，之后不再占用复习队列</span></div>
              <div class="note-row"><span class="note-key">熟悉</span><span class="note-val">答对 3 次，仍然留在复习队列里</span></div>
              <div class="note-row"><span class="note-key">学习中</span><span class="note-val">答对过 1 到 2 次</span></div>
              <div class="note-row"><span class="note-key">答错</span><span class="note-val">降 2 档，不清零</span></div>
            </div>
          </div>

          <button class="settings-reset" @click="resetSettings"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-rotate-left"/></svg> 恢复默认设置</button>
        </div>
      </div>

    </main>
    </template>

    <!-- ===== 手机端：照小程序 pages/vocab（首页 / 会话 / 词库 / 收藏 / 记录 / 设置） ===== -->
    <template v-else>
      <div class="vmobile">
        <!-- ---------- 首页 ---------- -->
        <template v-if="mView === 'home'">
          <div class="vm-top">
            <button type="button" class="vm-back" title="返回" @click="goBack"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg></button>
            <div class="vm-top-txt">
              <h2>{{ curBook ? curBook.name : '背单词' }}</h2>
              <p>{{ mCheckedIn ? '今日已打卡，连续 ' + streak + ' 天' : '今日还没打卡' }}</p>
            </div>
          </div>

          <div class="vm-entries">
            <button type="button" @click="mOpen('library')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-layers"/></svg><span>词库</span></button>
            <button type="button" @click="mOpen('records')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-simple"/></svg><span>记录</span></button>
            <button type="button" @click="openPicker"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book"/></svg><span>换书</span></button>
            <!-- 图标统一走 FontAwesome：原来「设置」是自绘 SVG，没有 .vm-entries i 的
                 30×30 圆角底，和其余四个图标大小/风格都不一致。 -->
            <button type="button" @click="mOpen('settings')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-sliders"/></svg><span>设置</span></button>
            <button type="button" @click="mOpen('favs')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg><span>收藏</span></button>
          </div>

          <div v-if="mTodayWord" class="vm-today" @click="showWordDetail(mTodayWord)">
            <div class="vm-today-lbl">TODAY'S WORD</div>
            <div class="vm-today-word">{{ mTodayWord.word }}</div>
            <div v-if="mTodayWord.phonetic" class="vm-today-phon">{{ mTodayWord.phonetic }}</div>
            <div class="vm-today-def"><em v-if="mTodayWord.pos">{{ mTodayWord.pos }}</em>{{ mTodayWord.definition }}</div>
            <div v-if="mTodayWord.example" class="vm-today-ex">{{ mTodayWord.example }}</div>
          </div>
          <div v-else class="vm-empty-card">这本词书还没有词</div>

          <div class="vm-actions">
            <button type="button" class="primary" @click="mStartToday">今天</button>
            <button type="button" @click="mStartReview">只复习<b v-if="dueReviewCount">{{ dueReviewCount }}</b>{{ dueReviewCount ? ' 词' : '' }}</button>
          </div>
          <div class="vm-progress">
            <i><b :style="{ width: dailyPct + '%' }"></b></i>
            <span>{{ unlimitedDaily ? '今日已学 ' + stats.learned : '今日 ' + (stats.learned || 0) + ' / ' + newPerDay }}</span>
          </div>
        </template>

        <!-- ---------- 学习 / 复习会话 ---------- -->
        <template v-else-if="mView === 'session'">
          <div class="vm-subhead">
            <button type="button" class="vm-back" @click="mHome"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg></button>
            <b>{{ mSessionTitle }}</b>
            <button v-if="currentWord" type="button" class="vm-head-btn" title="收藏" :class="{ on: isFav }" @click="toggleFav"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg></button>
            <button v-if="currentWord" type="button" class="vm-head-btn" title="发音" @click="speak"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-volume-high"/></svg></button>
          </div>

          <div v-if="sessionPlan.show && currentWord" class="vm-plan">
            <span :class="{ on: sessionStage === 'review' }">复习 {{ sessionPlan.review }}</span>
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg>
            <span :class="{ on: sessionStage !== 'review' }">新词 {{ sessionPlan.learn }}</span>
            <button v-if="sessionStage === 'review' && sessionPlan.review > 0" type="button" @click="skipReview">跳过复习</button>
          </div>

          <template v-if="currentWord">
            <div class="vm-session">
              <div class="vm-session-prog">
                <span>{{ (tab === 'review' || (tab === 'learn' && sessionStage === 'review')) ? '待复习 ' + reviewQueue.length : '新词 ' + roundValue }}</span>
                <i><b :style="{ width: roundPct + '%' }"></b></i>
              </div>
              <div class="vm-card" @click="flip">
                <div class="vm-card-word">{{ currentWord.word }}</div>
                <div v-if="currentWord.phonetic" class="vm-card-phon">{{ currentWord.phonetic }}</div>
                <template v-if="isFlipped">
                  <div v-if="currentWord.definition" class="vm-card-def">
                    <em v-if="currentWord.pos">{{ currentWord.pos }}</em>{{ currentWord.definition }}
                  </div>
                  <div v-if="currentWord.example" class="vm-card-ex">
                    <p>{{ currentWord.example }}</p>
                    <p v-if="currentWord.exampleCn">{{ currentWord.exampleCn }}</p>
                  </div>
                  <!-- 只列「首条之外」的词性释义：首条已经由上面的 definition 显示，
                       原先 v-for 整份 allTrans 会把第一行重复一遍（卡片里同一句出现两次）。 -->
                  <div v-if="allTrans.length > 1" class="vm-card-detail">
                    <div v-for="(t, i) in allTrans.slice(1)" :key="i"><em>{{ t.pos }}</em>{{ t.def }}</div>
                  </div>
                </template>
                <div v-else class="vm-card-hint">轻触卡片查看释义</div>
              </div>
              <div class="vm-dock">
                <template v-if="isFlipped">
                  <button type="button" class="ignore" @click="answer('ignore')">不认识</button>
                  <button type="button" class="fuzzy" @click="answer('fuzzy')">模糊</button>
                  <button type="button" class="know" @click="answer('know')">认识</button>
                </template>
                <button v-else type="button" class="know wide" @click="flip">显示释义</button>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="vm-done">
              <h3>{{ completeTitle }}</h3>
              <p>{{ completeDesc }}</p>
              <div v-if="completeStats" class="vm-done-stats">
                <span><b>{{ stats.correct }}</b>认识</span>
                <span><b>{{ stats.fuzzy }}</b>模糊</span>
                <span><b>{{ stats.wrong }}</b>不认识</span>
              </div>
              <button v-if="primaryAction" type="button" class="vm-main-btn" @click="primaryAction.run()">{{ primaryAction.label }}</button>
              <div v-if="todayWordRows.length" class="vm-done-list">
                <div v-for="r in todayWordRows" :key="r.id" @click="showWordDetail({ word: r.word, definition: r.definition, pos: r.pos })">
                  <b>{{ r.word }}</b><span>{{ r.definition }}</span>
                </div>
              </div>
              <button type="button" class="vm-more-toggle" @click="moreOpen = !moreOpen">{{ moreOpen ? '收起更多练习' : '更多练习' }}</button>
              <div v-if="moreOpen" class="vm-more-list">
                <button v-for="a in moreActions" :key="a.key" type="button" @click="a.run()">{{ a.label }}</button>
              </div>
            </div>
          </template>
        </template>

        <!-- ---------- 词库 ---------- -->
        <template v-else-if="mView === 'library'">
          <div class="vm-subhead"><button type="button" class="vm-back" @click="mHome"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg></button><b>词库</b></div>
          <div class="vm-search"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-search"/></svg><input v-model="wordSearch" placeholder="搜索单词或释义" /></div>
          <div class="vm-chips">
            <button v-for="f in wordFilters" :key="f.key" type="button" :class="{ on: currentFilter === f.key }" @click="currentFilter = f.key">{{ f.label }} {{ f.n }}</button>
          </div>
          <div class="vm-list">
            <div v-for="w in visibleWords" :key="w.id" class="vm-row" @click="showWordDetail(w)">
              <span class="vm-row-main"><b>{{ w.word }}</b><small>{{ w.pos }} {{ w.definition }}</small></span>
              <button type="button" class="vm-row-fav" :class="{ on: isFavId(w.id) }" @click.stop="toggleWordFav(w)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg></button>
            </div>
            <div v-if="!visibleWords.length" class="vm-empty-card">没有匹配的单词</div>
            <button v-if="hasMoreWords" type="button" class="vm-more-btn" @click="loadMoreWords">加载更多</button>
          </div>
        </template>

        <!-- ---------- 收藏生词本 ---------- -->
        <template v-else-if="mView === 'favs'">
          <div class="vm-subhead"><button type="button" class="vm-back" @click="mHome"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg></button><b>收藏生词本</b></div>
          <p class="vm-sub-note">共 {{ favs.length }} 词 · 来自 {{ favBookCount }} 本词书</p>
          <button v-if="favs.length" type="button" class="vm-main-btn" @click="mFavCram">从收藏起背</button>
          <div class="vm-list">
            <div v-for="r in favWordRows" :key="r.id" class="vm-row" @click="showWordDetail({ word: r.word, definition: r.definition, pos: r.pos })">
              <span class="vm-row-main"><b>{{ r.word }}</b><small>{{ r.definition }}</small><em>{{ r.bookName }}</em></span>
              <button type="button" class="vm-row-fav on" @click.stop="toggleFavById(r.id)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-heart"/></svg></button>
            </div>
            <div v-if="!favWordRows.length" class="vm-empty-card">还没有收藏的词</div>
          </div>
        </template>

        <!-- ---------- 学习记录 ---------- -->
        <template v-else-if="mView === 'records'">
          <div class="vm-subhead"><button type="button" class="vm-back" @click="mHome"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg></button><b>学习记录</b></div>
          <div class="vm-stat-grid">
            <div><b>{{ stats.learned || 0 }}</b><span>今日已学</span></div>
            <div><b>{{ streak }}</b><span>连续打卡</span></div>
            <div><b>{{ accuracy }}%</b><span>正确率</span></div>
            <div><b>{{ dueReviewCount }}</b><span>待复习</span></div>
          </div>
          <div class="vm-week">
            <div v-for="d in weekData" :key="d.dateStr" class="vm-week-col">
              <i :class="{ today: d.isToday }" :style="{ height: Math.max(4, barHeight(d.count)) + 'px' }"></i>
              <span>{{ d.day }}</span>
            </div>
          </div>
          <p class="vm-sub-note">近 7 天共学 {{ weekTotal }} 词，日均 {{ avgPerDay }} 词。</p>
        </template>

        <!-- ---------- 设置 ---------- -->
        <template v-else-if="mView === 'settings'">
          <div class="vm-subhead"><button type="button" class="vm-back" @click="mHome"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-left"/></svg></button><b>学习设置</b></div>
          <div v-for="s in mSettingLabels" :key="s.key" class="vm-setting">
            <span>{{ s.label }}</span>
            <button type="button" :disabled="mSettingDownDisabled(s.key)" @click="mSettingDown(s.key)">−</button>
            <b>{{ settings[s.key] === 0 ? '不限' : settings[s.key] }}</b>
            <button type="button" :disabled="mSettingUpDisabled(s.key)" @click="mSettingUp(s.key)">＋</button>
          </div>
          <button type="button" class="vm-setting auto" @click="updateSetting('autoSpeak', !settings.autoSpeak)">自动发音 <b>{{ settings.autoSpeak ? '开' : '关' }}</b></button>
          <button type="button" class="vm-more-btn" @click="resetSettings">恢复默认设置</button>
        </template>
      </div>
    </template>

    <!-- 单词详情弹窗 -->
    <div class="word-modal" :class="{ show: modalOpen }" @click.self="modalOpen = false">
      <div class="modal-backdrop" @click="modalOpen = false"></div>
      <div class="modal-card">
        <div class="modal-header">
          <span class="modal-title">单词详情</span>
          <button class="modal-close" @click="modalOpen = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body" v-if="modalWord">
          <div class="modal-word">{{ modalWord.word }}</div>
          <div class="modal-phonetic">/{{ modalWord.phonetic || '' }}/ <svg class="ui-svg" @click="speakWord(modalWord.word)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-volume-high"/></svg></div>
          <!-- 有 allTrans 时不要单独再显示词性：释义区第一条本来就带同一个词性标签，
               页面里会出现两遍「adj.」（2026-11-30 实测）。精简词条（无 allTrans）才用这行兜底。 -->
          <div v-if="modalWord.pos && !(modalWord.allTrans && modalWord.allTrans.length)" style="font-size:13px;color:var(--brand-primary);margin-bottom:16px;">{{ modalWord.pos }}</div>

          <div class="modal-section">
            <div class="modal-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-book"/></svg> 释义</div>
            <div class="modal-def-box">
              <div v-if="modalWord.allTrans && modalWord.allTrans.length">
                <div v-for="(t, i) in modalWord.allTrans" :key="i" style="margin-bottom:6px;"><span style="color:var(--brand-primary);font-weight:600;font-size:13px;margin-right:6px;">{{ t.pos }}</span>{{ t.def }}</div>
              </div>
              <div v-else>{{ modalWord.definition }}</div>
            </div>
          </div>

          <div v-if="modalWord.example" class="modal-section">
            <div class="modal-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-quote-left"/></svg> 例句</div>
            <div class="modal-example-box">
              <div class="modal-example-en" v-html="highlightExample(modalWord.example)"></div>
              <div class="modal-example-cn">{{ modalWord.exampleCn }}</div>
            </div>
          </div>

          <div v-if="modalWord.phrases && modalWord.phrases.length" class="modal-section">
            <div class="modal-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-link"/></svg> 词组</div>
            <div v-for="(p, i) in modalWord.phrases" :key="i" class="modal-phrase">
              <span class="modal-phrase-word">{{ p.phrase }}</span><span class="modal-phrase-mean">{{ p.meaning }}</span>
            </div>
          </div>

          <div v-if="modalWord.synonyms && modalWord.synonyms.length" class="modal-section">
            <div class="modal-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-left"/></svg> 同义词</div>
            <span v-for="(s, i) in modalWord.synonyms" :key="i" class="modal-synonym">{{ s }}</span>
          </div>

          <div v-if="modalWord.remMethod" class="modal-section">
            <div class="modal-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-lightbulb"/></svg> 记忆法</div>
            <div class="modal-memory">{{ modalWord.remMethod }}</div>
          </div>

          <div v-if="modalWord.wordFamily && modalWord.wordFamily.length" class="modal-section">
            <div class="modal-section-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-code-branch"/></svg> 词性转化</div>
            <div v-for="(fam, i) in modalWord.wordFamily" :key="i" style="display:flex;gap:8px;margin-bottom:8px;">
              <span style="flex-shrink:0;width:32px;font-size:12px;font-weight:700;color:var(--brand-primary);">{{ fam.pos }}</span>
              <div style="flex:1;">
                <div v-for="(fw, j) in fam.words" :key="j" style="margin-bottom:4px;">
                  <span style="font-weight:600;color:#1e293b;">{{ fw.word }}</span>
                  <span v-if="fw.def" style="color:#64748b;font-size:13px;margin-left:4px;">{{ fw.def }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 选书层：首次进入必须选（needPick）/ 侧栏「更换词书」主动打开（pickerOpen） ===== -->
    <div v-if="needPick || pickerOpen" class="pick-overlay">
      <div class="pick-panel">
        <div class="pick-head">
          <button v-if="!needPick" class="pick-close" title="关闭" @click="closePicker"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
          <div class="pick-title">{{ needPick ? '先选一本词书，开始背单词' : '更换词书' }}</div>
          <div class="pick-sub" v-if="needPick && legacyHint">
            你原来在背《{{ legacyHint.name }}》。词书已换新（22 本精选），请重新挑一本 ——
            你之前的进度还安全地存在云端，只是新旧单词编号对不上，无法自动接着算。
          </div>
          <div class="pick-sub" v-else-if="needPick">22 本常用词书，按学段挑一本顺手的。</div>
          <div class="pick-sub" v-else>当前在背《{{ curBook ? curBook.name : '' }}》。进度按单词记账，换书后已学过的词不会丢。</div>
        </div>

        <div class="lib-group-tabs pick-tabs">
          <button
            v-for="g in bookGroups" :key="g.name"
            class="lib-group-tab" :class="{ active: activeGroup === g.name }"
            @click="setGroup(g.name)"
          >
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(g.icon)"/></svg>
            <span>{{ g.name }}</span>
            <span class="lib-group-num">{{ g.books.length }}</span>
          </button>
        </div>

        <div class="pick-grid">
          <button v-for="l in groupBooks" :key="l.key" class="pick-card" @click="switchBook(l.key)">
            <img :src="l.cover" :alt="l.name" loading="lazy" />
            <span v-if="l.star" class="lib-rec"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-star"/></svg> 推荐</span>
            <span class="pick-card-name">{{ l.name }}</span>
            <span class="pick-card-count">{{ l.count }} 词</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { kGet, kSet, vocabLoad, vocabFlushOnLeave } from '@/api/vocabSync';
import { readPref, writePref } from '@/lib/userPrefs';
import './vocabulary.css';
import './vocab-v2.css';
import VocabularyPlay from './VocabularyPlay.vue';
import {
  VOCAB_INDEX_URL, VOCAB_BOOK_URL, GROUP_ORDER, GROUP_ICON, LEGACY_BOOKS,
  WORD_CACHE_MAX, wordCache, MASTERY_LEVEL, FAMILIAR_LEVEL, SRS_INTERVALS,
  WRONG_DROP, UNLIMITED, MAX_REQUEUE, DEFAULT_SETTINGS, SETTING_RANGE,
  QUEUE_SETTINGS, VISIBLE_STEP, CRAM_LABELS, CRAM_DONE_LABELS,
  stepFor, clampNum, dateKey, today,
} from './vocabConfig';


export default {
  name: 'VocabularyView',
  components: { VocabularyPlay },
  setup() {
    /* ══ 00 · setup() 分区导航 ════════════════════════════════
       这个 setup 有 1700+ 行。改之前先在这里定位，别从头读到尾。

       ⚠️ options API 的 setup() 没有编译期校验：模板用到的每一个标识符
          都必须出现在文件末尾的 return 里，漏一个就是静默 undefined
          （按钮点不动 / 列表渲染成空 / 图标不显示，而构建和 lint 全绿）。
          改完请跑：node tools/check-vue-expose.cjs

       01 手机端独立分支        12 词书索引与换书       23 答题判定
       02 词书元数据与分组      13 视图切换             24 结算页出口动作
       03 主导航与侧栏滑块      14 「今天」会话编排     25 返回上一页
       04 词库视图状态          15 卡面计算属性         26 词库视图
       05 卡片与队列状态        16 掌握度统计           27 统计视图
       06 会话状态              17 额度与进度条         28 例句高亮
       07 学习设置              18 布局 / 点阵 / 标题   29 初始化与全局事件
       08 本地存储读写层        19 巩固题源与结算文案   30 v2 会话（新版卡片）
       09 进度 / 打卡 / 统计写入 20 结算页动作生成       31 模板暴露面 return
       10 词条解析与加载        21 结算页交互
       11 队列构建              22 发音 / 翻转 / 收藏
       ════════════════════════════════════════════════════════════════════════ */

    const router = useRouter();

    /* ══ 01 · 手机端独立分支（照小程序 pages/vocab） ══════
       桌面侧栏 + 主区一行不动；手机上换成「首页 → 五入口 → 今日词卡 → 会话」。
       mView 决定手机端停在哪一屏；mXxx 系列是这一屏上的入口动作。
       ════════════════════════════════════════════════════════════════════════ */

    /* ===== 手机端独立分支：照小程序 pages/vocab =====
       桌面侧栏 + 主区一行不动；手机上换成「首页 → 五入口 → 今日词卡 → 会话」的结构。 */
    const isMobile = ref(typeof window !== 'undefined' && window.innerWidth <= 900);
    const mView = ref('home'); // home / session / library / favs / records / settings
    const mSettingLabels = [
      { key: 'batchSize', label: '每轮新词数' },
      { key: 'newPerDay', label: '每日新词上限' },
      { key: 'reviewBatch', label: '每轮复习上限' },
      { key: 'checkinMin', label: '打卡最低答题数' },
    ];
    function syncMobile() { isMobile.value = window.innerWidth <= 900; }
    function mGo(view) { mView.value = view; }
    function mHome() { mView.value = 'home'; }
    function mOpen(view) {
      const tabOf = { library: 'words', favs: 'favs', records: 'stats', settings: 'settings' };
      if (tabOf[view]) switchView(tabOf[view]);
      mView.value = view;
    }
    function mStartToday() {
      tab.value = 'learn';
      buildTodaySession();
      mView.value = 'session';
    }
    function mStartReview() {
      switchView('review');
      mView.value = 'session';
    }
    function mFavCram() { startFavCram(); mView.value = 'session'; }
    const mCheckedIn = computed(() => hasCheckedIn());
    // 今日词卡：取当前词书里第一个还没掌握的词，整本都掌握了就退到第一个
    const mTodayWord = computed(() => {
      const p = loadProgress();
      const all = wordData.value || [];
      const pending = all.find((w) => {
        const rec = p[w.id];
        return !(rec && (rec.level || 0) >= MASTERY_LEVEL);
      });
      return pending || all[0] || null;
    });
    const mSessionTitle = computed(() => (
      cramActive.value ? '巩固'
        : (tab.value === 'review' ? '复习' : (sessionStarted.value ? '今天' : '背新词'))
    ));

    /* ══ 02 · 词书元数据与分组 ════════════════════════════════════════
       bookMeta 由 loadBookIndex 异步填充（见 12）；lists / bookGroups 是它的派生视图。
       needPick（必须先选书，不能关）与 pickerOpen（侧栏主动打开，可以关）分工不同，别混用。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 词书元数据（异步加载，见 init 里的 loadBookIndex）----
    const bookMeta = ref([]);
    const lists = computed(() => bookMeta.value.map((b) => ({
      key: b.key, name: b.name, group: b.group, star: !!b.star,
      count: b.count, cover: b.cover, color: b.color || '',
      icon: GROUP_ICON[b.group] || 'book',
    })));
    // 按学段分组：换书与词库页都按学段分流（22 本平铺必然糊成一片）
    const bookGroups = computed(() => {
      const g = new Map();
      for (const b of lists.value) {
        if (!g.has(b.group)) g.set(b.group, []);
        g.get(b.group).push(b);
      }
      const names = [...g.keys()].sort((a, b) => {
        const ia = GROUP_ORDER.indexOf(a), ib = GROUP_ORDER.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      return names.map((name) => ({ name, books: g.get(name), icon: GROUP_ICON[name] || 'book' }));
    });
    const activeGroup = ref('');
    const groupBooks = computed(() => {
      const g = bookGroups.value.find((x) => x.name === activeGroup.value);
      return g ? g.books : [];
    });
    // 新用户 / 老用户引导：currentList 无效时必须先选一本才能开始背
    const needPick = ref(false);
    const legacyHint = ref(null);          // { name, group } → 提示「你原来在背《X》」
    // 侧栏「更换词书」主动打开的选书层。与 needPick 的区别：这个可以关，needPick 不能
    const pickerOpen = ref(false);

    const currentList = ref('');
    // 当前词书：侧栏书卡 / 翻转卡身份标签 / 统计主卡都用它
    const curBook = computed(() => lists.value.find((x) => x.key === currentList.value) || null);
    const curInfo = computed(() => libraryInfo(currentList.value));
    const curPct = computed(() => {
      const i = curInfo.value;
      return (i.active && i.total) ? Math.min(100, (i.learned / i.total) * 100) : 0;
    });
    // 书封主色（由脚本从封面 SVG 抽出写进 index.json）→ 翻转卡顶部细线，换书即变
    const curAccent = computed(() => (curBook.value && curBook.value.color) || '#4f46e5');

    /* ══ 03 · 主导航与侧栏滑块 ════════════════════════════════════════
       tab = learn / review / words / stats / settings，是整个页面的第一级状态。
       ⚠️ tab 有多个 watch 在监听（滑块、v2 重建队列），改它会牵动多处。
       ════════════════════════════════════════════════════════════════════════ */

    const tab = ref('learn');

    // 侧栏选中滑块：一枚小卡片随 今天/复习/词库/收藏/统计/设置 平滑滑动，
    // 而不是每项各自换白底（那种是"闪一下"，不是"滑过去"）。
    const vocabNavEl = ref(null);
    const navSliderReady = ref(false);
    const navSliderStyle = ref({ transform: 'translateY(0px)', height: '0px', left: '0px', width: '0px', opacity: 0 });
    function syncVocabSlider() {
      const root = vocabNavEl.value;
      if (!root) return;
      const active = root.querySelector('.nav-btn.active');
      if (!active) { navSliderStyle.value = { ...navSliderStyle.value, opacity: 0 }; return; }
      navSliderStyle.value = {
        transform: `translateY(${active.offsetTop}px)`,
        height: `${active.offsetHeight}px`,
        left: `${active.offsetLeft}px`,
        width: `${active.offsetWidth}px`,
        opacity: 1,
      };
    }
    watch(tab, () => nextTick(syncVocabSlider));
    onMounted(() => {
      nextTick(() => {
        syncVocabSlider();
        requestAnimationFrame(() => { navSliderReady.value = true; });
      });
    });

    /* ══ 04 · 词库视图状态 ════════════════════════════════════════════
       wordsViewMode（书列表 / 书内词表）+ 筛选 + 搜索 + visibleLimit 增量渲染上限。
       ⚠️ visibleLimit 是「一本 4000+ 词不全量渲染」的唯一闸门，换筛选时会被 watch 打回第一批。
       ════════════════════════════════════════════════════════════════════════ */

    const wordsViewMode = ref('libraries');
    const currentFilter = ref('all');
    const wordSearch = ref('');
    const visibleLimit = ref(VISIBLE_STEP);
    const loading = ref(true);

    /* ══ 05 · 卡片与队列状态 ══════════════════════════════════════════
       wordData 是当前这本词书的全部词条；learnQueue / reviewQueue 是本轮要过的词。
       curRec 读的是 localStorage 的 progress（非响应式）—— 必须 void dataVersion 建依赖。
       ════════════════════════════════════════════════════════════════════════ */

    const wordData = ref([]);
    const learnQueue = ref([]);
    const reviewQueue = ref([]);
    const currentIndex = ref(0);
    const reviewIdx = ref(0);
    const currentWord = ref(null);
    // 卡面「本词记录」：数据源是 localStorage 的 progress（非响应式），必须读 dataVersion 建依赖
    const curRec = computed(() => {
      void dataVersion.value;
      return currentWord.value ? loadProgress()[currentWord.value.id] || null : null;
    });
    const isFlipped = ref(false);
    const modalOpen = ref(false);
    const modalWord = ref(null);

    /* ══ 06 · 会话状态（今天 / 巩固） ══════════════════════════════
       sessionXxx 是「今天」这一次会话的账；cramXxx 是巩固模式的账，两套并行互不覆盖。
       ⚠️ 分母类字段（sessionReviewTotal）必须是「建队那刻的全部到期词」，不能是批长，
          否则 refill 补队时进度条会显得像在倒退。
       ════════════════════════════════════════════════════════════════════════ */

    const sessionMastered = ref(0);
    const sessionTotal = ref(0);
    const sessionMasteredIds = ref({});
    const sessionReviewTotal = ref(0);
    const sessionRoundDone = ref(false);
    // ---- 「今天」会话（2026-10-05）----
    // 旧结构是「学习」「复习」两个平行 tab：学习队列只装没见过的词、复习队列装到期词，
    // 每天得用户自己决定点哪个，两边的结算页也互不相干 —— 一天的账从来对不上。
    // 现在「今天」是主入口：一次建好两条队列，先清到期复习、再学新词，走完统一出总结。
    //   sessionStarted 区分「今天还没开始」和「今天已经走完一轮」（后者停在结算页）。
    //   sessionStage 只在「今天」里有效：'review' = 正在清到期词，'learn' = 正在学新词。
    // 独立「复习」tab 保留（只想清复习时的捷径），走的是老路径，不读 sessionStage。
    const sessionStarted = ref(false);
    const sessionStage = ref('learn');
    // 复习进度 = 已清数 / 今天到期总数。
    // ⚠️ 分母（sessionReviewTotal）必须是「建队那一刻的全部到期词」，不能是「这一批的长度」——
    //    超出一批要靠 refill 接着清，若分母是批长，每补一批分母就跳一次（40 → 60 → 80），
    //    进度条会显得像在倒退。所以 cleared 用显式计数，不能再用「分母 - 队列长度」反推。
    const sessionReviewCleared = ref(0);
    const sessionLearnPlanned = ref(0);
    // 复习阶段已经进过队列的词（含已清掉的）。
    // 到期词超过一批（reviewBatch，默认 40）时要接着清下一批，靠它避免同一个词被重复填回来。
    const reviewSeen = ref({});
    const cramMode = ref(null);   // null | 'all' | 'unmastered' | 'today' | 'fav' | 'wrong'
    const extraStudy = ref(false);
    const cramCovered = ref({});  // 巩固模式本轮已经铺开过的词，用于「下一批」不重复

    /* ══ 07 · 学习设置 ════════════════════════════════════════════════
       settings 走 kGet / kSet 持久化；loadSettings 负责把脏数据夹回 SETTING_RANGE。
       updateSetting 改完会按新规模重排队列（仅当屏幕上没有卡片时）。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 设置 ----
    const settings = ref(loadSettings());
    function loadSettings() {
      const s = kGet('settings', null) || {};
      const pick = (key) => {
        const r = SETTING_RANGE[key];
        if (key === 'newPerDay' && Number(s[key]) === UNLIMITED) return UNLIMITED;
        return clampNum(s[key], r.lo, r.hi, DEFAULT_SETTINGS[key]);
      };
      return {
        batchSize: pick('batchSize'),
        newPerDay: pick('newPerDay'),
        reviewBatch: pick('reviewBatch'),
        checkinMin: pick('checkinMin'),
        autoSpeak: s.autoSpeak !== false,
      };
    }
    function updateSetting(key, value) {
      const next = Object.assign({}, settings.value, { [key]: value });
      kSet('settings', next);
      settings.value = loadSettings();
      // 队列规模类设置：当前没有卡片在展示时立刻按新规模重排，改完马上生效
      if (QUEUE_SETTINGS[key] && !currentWord.value) {
        if (tab.value === 'review') { extraStudy.value = false; renderReview(); }
        // 「今天」重开会话（设置没变时不重建也没事，重建保证额度/批量立刻生效）
        else buildTodaySession();
      }
      bumpData();
    }
    function resetSettings() {
      kSet('settings', Object.assign({}, DEFAULT_SETTINGS));
      settings.value = loadSettings();
      bumpData();
    }
    // 步进器的上下限/步长统一从 SETTING_RANGE 取，避免模板里散落硬编码数字
    function settingMin(key) { return SETTING_RANGE[key].lo; }
    function settingMax(key) { return SETTING_RANGE[key].hi; }
    function settingStep(key) { return stepFor(key, settings.value[key]); }

    /* 手机端设置页的加减（2026-11-30）：
       原来直接写 `settings[s.key] - settingStep(...)`，没有下限、也不处理「不限」，
       点到底会静默无反应；newPerDay 从「不限」再点减还会算出负数。
       这里和桌面按钮同一套规则：减到 lo 就停，newPerDay 的 0 表示不限（减到 0 后减号禁用）。 */
    function mSettingDown(key) {
      const cur = settings.value[key];
      if (key === 'newPerDay') {
        updateSetting(key, cur <= settingMin(key) ? UNLIMITED : cur - settingStep(key));
        return;
      }
      updateSetting(key, Math.max(settingMin(key), cur - settingStep(key)));
    }
    function mSettingUp(key) {
      const cur = settings.value[key];
      if (key === 'newPerDay') {
        updateSetting(key, cur === UNLIMITED ? settingMin(key) : Math.min(settingMax(key), cur + settingStep(key)));
        return;
      }
      updateSetting(key, Math.min(settingMax(key), cur + settingStep(key)));
    }
    const mSettingDownDisabled = (key) => (key === 'newPerDay'
      ? settings.value[key] === UNLIMITED
      : settings.value[key] <= settingMin(key));
    const mSettingUpDisabled = (key) => settings.value[key] >= settingMax(key);

    /* ══ 08 · 本地存储读写层 ══════════════════════════════════════════
       全部经 kGet / kSet 适配层（本地 + 云端同步），不要绕过它直接碰 localStorage。
       键名口径：progress / checkins / favs / settings / todayStats / dayStats_<date>。
       ════════════════════════════════════════════════════════════════════════ */

    // 读全局数据；首次访问时把旧版"按词库分散存储"的数据合并迁移过来
    function loadGlobal(k, fallback, merge) {
      const g = kGet(k, null);
      if (g) return g;
      let acc = fallback;
      for (const bk of Object.keys(LEGACY_BOOKS)) {
        const per = kGet(bk + '_' + k, null);
        if (per) acc = merge(acc, per);
      }
      kSet(k, acc);
      return acc;
    }
    // 学习进度是全局一份、key 就是单词本身 —— 换书后同一个词的状态跟着走
    function loadProgress() { return kGet('progress', {}); }
    function loadCheckins() { return loadGlobal('checkins', {}, (a, b) => Object.assign(a, b)); }
    function loadDayStats(dateStr) {
      return loadGlobal('dayStats_' + dateStr, { learned: 0 }, (a, b) => ({ learned: (a.learned || 0) + (b.learned || 0) }));
    }
    function loadStats() {
      const s = kGet('todayStats', null);
      if (s && s.date === today()) return s;
      // 全局 key 不存在（旧版分库数据）→ 迁移合并同日期数据
      let merged = null;
      for (const bk of Object.keys(LEGACY_BOOKS)) {
        const per = kGet(bk + '_todayStats', null);
        if (per && per.date === today()) {
          merged = merged || { date: today(), learned: 0, reviewed: 0, correct: 0, fuzzy: 0, wrong: 0 };
          merged.learned += per.learned || 0; merged.reviewed += per.reviewed || 0;
          merged.correct += per.correct || 0; merged.fuzzy += per.fuzzy || 0; merged.wrong += per.wrong || 0;
        }
      }
      if (merged) { kSet('todayStats', merged); return merged; }
      return { learned: 0, reviewed: 0, correct: 0, fuzzy: 0, wrong: 0 };
    }
    function saveStats(s) { s.date = today(); kSet('todayStats', s); }
    function loadFavs() { return kGet('favs', []); }

    /* ══ 09 · 进度 / 打卡 / 统计写入 ════════════════════════════
       ⚠️ dataVersion 是「非响应式存储数据」的刷新开关：任何读 progress / checkins /
          dayStats 的 computed 都必须先 void dataVersion.value 建依赖，
          否则数据写进去了界面不动 —— 这是本文件最容易漏的一处。
       打卡有门槛（当日答题数达标才点亮），避免「打开页面就打卡」。
       ════════════════════════════════════════════════════════════════════════ */

    // 词汇数据经 vocabSync 存取：写后 bump 版本号，让依赖它的 computed 重算
    const dataVersion = ref(0);
    function bumpData() { dataVersion.value++; }

    const stats = ref(loadStats());
    const favs = ref(loadFavs());
    // 连续打卡由全局打卡记录派生（今天没打卡不断签，从昨天回溯）
    function getStreak() {
      const cs = loadCheckins();
      const d = new Date();
      if (!cs[dateKey(d)]) d.setDate(d.getDate() - 1);
      let days = 0;
      while (cs[dateKey(d)]) { days++; d.setDate(d.getDate() - 1); }
      return days;
    }
    const streak = ref(getStreak());
    function saveProgress(id, level, correctCount, extra) {
      const p = loadProgress();
      if (!p[id]) p[id] = { level: 0, correctCount: 0, wrongCount: 0, lapses: 0, seenCount: 0, lastReview: null, nextReview: null };
      const r = p[id];
      r.level = level;
      r.correctCount = correctCount || 0;
      r.seenCount = (r.seenCount || 0) + 1;
      r.lastReview = today();
      const next = new Date(); next.setDate(next.getDate() + (SRS_INTERVALS[level] || 1));
      r.nextReview = dateKey(next);
      if (extra) for (const k in extra) r[k] = extra[k];
      kSet('progress', p);
      bumpData();
    }
    function doCheckin() {
      const t = today();
      const cs = loadCheckins();
      if (cs[t]) return false;
      cs[t] = true; kSet('checkins', cs);
      streak.value = getStreak();
      bumpData();
      return true;
    }
    function hasCheckedIn() { return !!loadCheckins()[today()]; }
    // 打卡门槛：当日答题数达标才点亮，避免"打开页面就打卡"
    function maybeCheckin() {
      if (hasCheckedIn()) return;
      if (totalAns.value < settings.value.checkinMin) return;
      doCheckin();
    }
    // 跨天后重置今日答题统计，避免把昨天的正确率累计进今天
    function ensureStatsFresh() {
      if (!stats.value || stats.value.date !== today()) {
        stats.value = { date: today(), learned: 0, reviewed: 0, correct: 0, fuzzy: 0, wrong: 0 };
      }
    }

    /* ══ 10 · 词条解析与加载 ══════════════════════════════════════════
       parseWord 与后端 routes/mpRouter.js 的 parseVocabWord 是同一套字段口径；
       id 统一用小写单词本身 —— 换书后同一个词的进度 / 收藏可以共享。
       loadWordData 带 LRU 缓存（wordCache），换书回来不重新拉整本。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 解析词条 ----
    // 统一词条解析（与后端 routes/mpRouter.js 的 parseVocabWord 是同一套字段）
    // id 用单词本身：换书后同一个词的学习进度/收藏可以共享
    function parseWord(w) {
      if (!w || !w.w) return null;
      const defs = Array.isArray(w.defs) ? w.defs : [];

      // 词书 JSON 里混着 HTML 实体（如 achieve one&#39;s goals），
      // 不解码会原样显示成 "&#39;"。只解实体，不动标签。
      const decode = (v) => String(v == null ? '' : v)
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
      const allTrans = defs
        .filter((d) => Array.isArray(d) && d[1])
        .map((d) => ({ pos: d[0] || '', def: decode(d[1]) }));
      const first = allTrans[0] || { pos: w.pos || '', def: '' };

      // 例句带 <em> 标目标词，但卡片已有 highlightExample 自己高亮，这里剥掉标签
      const ex = w.ex || {};
      const stripEm = (v) => decode(String(v || '').replace(/<\/?em>/g, ''));

      // 短语是「英文 中文」整条字符串，按第一个汉字切开（英文短语本身可能含空格）
      const phrases = (Array.isArray(w.phrases) ? w.phrases : [])
        .slice(0, 5)
        .map((v) => {
          const t = decode(String(v || '')).trim();
          const m = /[\u3400-\u9fff]/.exec(t);
          if (!m) return { phrase: t, meaning: '' };
          return { phrase: t.slice(0, m.index).trim(), meaning: t.slice(m.index).trim() };
        })
        .filter((p) => p.phrase);

      const synonyms = (Array.isArray(w.syn) ? w.syn : [])
        .filter((v) => typeof v === 'string' && v).slice(0, 6);

      // 词族是 [[词, 释义]] 扁平数组，包成一组以兼容旧的按词性分组结构
      const fam = (Array.isArray(w.family) ? w.family : []).filter((f) => Array.isArray(f) && f[0]);
      const wordFamily = fam.length
        ? [{ pos: '', words: fam.map((f) => ({ word: f[0], def: f[1] || '' })) }]
        : [];

      return {
        id: String(w.w).toLowerCase(),
        word: w.w,
        phonetic: String(w.ph || '').replace(/^\/|\/$/g, ''),
        phoneticUs: String(w.phUs || '').replace(/^\/|\/$/g, ''),
        definition: first.def,
        allTrans,
        pos: first.pos || w.pos || '',
        example: stripEm(ex.en),
        exampleCn: stripEm(ex.cn),
        phrases,
        synonyms,
        remMethod: w.mem || '',
        wordFamily,
      };
    }

    async function loadWordData() {
      const key = currentList.value;
      if (!key) { wordData.value = []; loading.value = false; return; }
      if (wordCache.has(key)) {
        const hit = wordCache.get(key);
        wordCache.delete(key); wordCache.set(key, hit);   // 提到队尾＝最近用过
        wordData.value = hit;
        loading.value = false;
        return;
      }
      loading.value = true;
      try {
        const res = await fetch(VOCAB_BOOK_URL(key));
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const raw = await res.json();
        const parsed = (Array.isArray(raw && raw.words) ? raw.words : []).map(parseWord).filter(Boolean);
        wordData.value = parsed;
        if (parsed.length) {
          wordCache.set(key, parsed);
          while (wordCache.size > WORD_CACHE_MAX) wordCache.delete(wordCache.keys().next().value);
        }
      } catch (_) { wordData.value = []; }
      loading.value = false;
    }

    /* ══ 11 · 队列构建 ════════════════════════════════════════════════
       cramPool 按 mode 筛题源；buildQueues 按「巩固 / 正常学习」两条路分别建队。
       巩固模式忽略到期时间、也不消耗今日新词额度。
       ════════════════════════════════════════════════════════════════════════ */

    function shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

    // 巩固 / 自由练习的题源（'today' 用「今天练过的词」判定，刷新页面也不会丢）
    function cramPool(mode) {
      const m = mode || cramMode.value;
      const p = loadProgress();
      const favIds = new Set(favs.value.map((f) => f.id));
      const t = today();
      return wordData.value.filter((w) => {
        if (!w || !w.id) return false;
        const rec = p[w.id];
        if (m === 'unmastered') return !(rec && (rec.level || 0) >= MASTERY_LEVEL);
        if (m === 'today') return !!(rec && rec.lastReview === t);
        if (m === 'fav') return favIds.has(w.id);
        if (m === 'wrong') return !!(rec && ((rec.lapses || 0) > 0 || ((rec.level || 0) === 0 && (rec.seenCount || 0) > 0)));
        return true;
      });
    }

    function buildQueues() {
      const p = loadProgress();
      const t = today();
      const nw = [], rw = [];
      for (const w of wordData.value) {
        if (!w || !w.id) continue;
        const rec = p[w.id];
        if (!rec) nw.push(w);
        else if (rec.nextReview && rec.nextReview <= t && rec.level < MASTERY_LEVEL) rw.push(w);
      }
      shuffle(nw);
      const batch = settings.value.batchSize;
      if (cramMode.value) {
        // 巩固 / 重过：忽略到期时间，按题源筛词，也不消耗今日新词额度。
        // 已经铺开过的词不再重复，「下一批」优先把剩下没碰过的过完。
        // 全部铺开后不再自动重置：留空队列交给结算页显示「整本已过完一遍」，由用户决定是否重开
        const pool = shuffle(cramPool());
        const fresh = pool.filter((w) => !cramCovered.value[w.id]);
        learnQueue.value = fresh.slice(0, batch);
        reviewQueue.value = [];
      } else {
        // 超额继续学时忽略当日额度；每日额度为「不限量」时同样不设限
        const quota = settings.value.newPerDay === UNLIMITED
          ? Infinity
          : Math.max(0, settings.value.newPerDay - (loadDayStats(t).learned || 0));
        const take = extraStudy.value ? batch : Math.min(batch, quota);
        learnQueue.value = nw.slice(0, take);
        shuffle(rw);
        reviewQueue.value = rw.slice(0, settings.value.reviewBatch);
      }
      sessionMastered.value = 0;
      sessionTotal.value = learnQueue.value.length;
      sessionMasteredIds.value = {};
      sessionRoundDone.value = false;
      roundRequeued.value = {};
      currentIndex.value = 0;
    }

    function currentListName() {
      const b = lists.value.find((x) => x.key === currentList.value);
      return b ? b.name : '';
    }

    /* ══ 12 · 词书索引与换书 ══════════════════════════════════════════
       indexPromise 保证索引只拉一次（并发调用共用同一个 Promise）。
       applyBook 是换书的唯一入口：切 currentList → 拉词 → 重建队列。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 词书元数据 ----
    let indexPromise = null;
    function loadBookIndex() {
      if (indexPromise) return indexPromise;
      indexPromise = fetch(VOCAB_INDEX_URL)
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then((raw) => {
          bookMeta.value = (Array.isArray(raw && raw.books) ? raw.books : []).map((b) => ({
            key: b.id,
            name: b.title || b.id,
            group: b.group || '其他',
            star: !!b.star,
            count: Number(b.count) || 0,
            cover: '/wordbooks/covers/' + b.id + '.svg',
            color: b.color || '',
          }));
          return bookMeta.value;
        })
        .catch(() => { indexPromise = null; bookMeta.value = []; return []; });
      return indexPromise;
    }
    function hasBook(key) { return !!key && lists.value.some((b) => b.key === key); }
    function setGroup(name) {
      activeGroup.value = name;
      visibleLimit.value = VISIBLE_STEP;
    }

    // 选书的统一收口：写 currentList、重置会话状态、重新加载词库
    async function applyBook(key) {
      if (!hasBook(key)) return;
      currentList.value = key;
      kSet('currentList', key);
      const meta = lists.value.find((x) => x.key === key);
      if (meta) activeGroup.value = meta.group;
      needPick.value = false;
      legacyHint.value = null;
      pickerOpen.value = false;
      currentIndex.value = 0;
      isFlipped.value = false;
      currentFilter.value = 'all';
      wordSearch.value = '';
      visibleLimit.value = VISIBLE_STEP;
      extraStudy.value = false;
      cramMode.value = null;
      cramCovered.value = {};
      sessionRoundDone.value = false;
      stats.value = loadStats();
      favs.value = loadFavs();
      streak.value = getStreak();
      await loadWordData();
      // 换书 = 重开「今天」的会话：复习队列里的词来自旧书，必须整份重建
      buildTodaySession();
    }

    // 换书 / 关闭选书层。在弹层里点「当前这本书」= 只关弹层，不重载词库
    function switchBook(key) {
      pickerOpen.value = false;
      if (key === currentList.value) return;
      if (tab.value === 'words') wordsViewMode.value = 'list';
      applyBook(key);
    }
    function openPicker() { if (currentList.value) pickerOpen.value = true; }
    function closePicker() { pickerOpen.value = false; }

    /* ══ 13 · 视图切换 ════════════════════════════════════════════════
       switchView 切 tab 并负责各 tab 的入场副作用；renderFirstLearnCard 铺第一张卡。
       ════════════════════════════════════════════════════════════════════════ */

    function switchView(view) {
      tab.value = view;
      moreOpen.value = false;   // 换视图时收起「更多练习」，免得下次进来是展开的
      // 词库直达当前在背的这本书，不再每次先展示 22 本封面让用户挑；
      // 要换书走侧栏「更换词书」，或列表头「全部词库」。
      if (view === 'words' && currentList.value) {
        wordsViewMode.value = 'list';
        currentFilter.value = 'all';
        wordSearch.value = '';
        visibleLimit.value = VISIBLE_STEP;
      }
      if (view === 'review') {
        // 「今天」会话正卡在复习阶段：直接接管会话里那条队列，**不要**用 renderReview() 重建 ——
        // 重建会把会话的复习进度和 reviewSeen 一起洗掉，切回「今天」后计划条与实际队列对不上，
        // 而且 refill 会把刚清过的词又填回来。
        if (!cramActive.value && sessionStarted.value && sessionStage.value === 'review' && reviewQueue.value.length > 0) {
          currentWord.value = reviewQueue.value[0];
          isFlipped.value = false;
        } else {
          renderReview();
        }
      }
      if (view === 'learn') {
        // 本轮已结束就停在结算页，别把队列里的词又翻出来
        if (sessionRoundDone.value) { currentWord.value = null; }
        // 有卡片就保持不动（⚠️ 旧写法这里还会校验「当前词在不在 learnQueue 里」——
        // 「今天」的复习阶段当前词本来就不在 learnQueue 里，那个校验会把复习词顶掉）
        else if (!currentWord.value) { resumeToday(); }
      }
      ensureStatsFresh();
      bumpData();
      // 内容区是几个视图共用的同一个滚动容器，不复位的话
      // 从长页面（统计 / 词库列表）切过来会停在上一屏的中段 —— 一进来就"半路开场"。
      nextTick(() => {
        const el = document.querySelector('.vocab-content');
        if (el) el.scrollTop = 0;
      });
    }

    // 学习渲染：取当前词；队列为空时交给 complete 页判定原因
    function renderFirstLearnCard() {
      while (currentIndex.value < learnQueue.value.length && sessionMasteredIds.value[learnQueue.value[currentIndex.value].id]) currentIndex.value++;
      if (currentIndex.value >= learnQueue.value.length || learnQueue.value.length === 0) { currentWord.value = null; return; }
      const w = learnQueue.value[currentIndex.value];
      currentWord.value = w;
      isFlipped.value = false;
      autoSpeak(w.word, 500);
    }

    /* ══ 14 · 「今天」会话编排 ════════════════════════════════════════
       一次建好「先清到期复习、再学新词」两条队列，走完统一出结算页。
       setStage / refillReviewQueue / skipReview / resumeToday 都是这段编排的零件。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 「今天」会话：建队 / 阶段渲染 / 阶段衔接 ----
    // 两套队列语义刻意保留，不在这里统一：
    //   复习 = 必须答「认识」才出队（reviewQueue，队列清空才算这一阶段走完）；
    //   学习 = 答「认识」即掌握出队，答模糊/不认识本轮末尾再出现一次（learnQueue + currentIndex）。
    // 本层只负责「什么时候走哪条队列」。
    function buildTodaySession() {
      cramMode.value = null;
      extraStudy.value = false;
      cramCovered.value = {};
      // buildQueues 在非巩固模式下会把 learnQueue 与 reviewQueue 一起填好 —— 直接复用
      buildQueues();
      sessionStarted.value = true;
      // 分母 = 建队这一刻的**全部**到期词（不是这一批的长度）——
      // 超出一批由 refill 接着清，分母必须一开始就是总数，否则每补一批就跳一次。
      sessionReviewTotal.value = dueReviewCount.value;
      sessionReviewCleared.value = 0;
      sessionLearnPlanned.value = learnQueue.value.length;
      sessionRoundDone.value = false;
      reviewSeen.value = {};
      for (const w of reviewQueue.value) reviewSeen.value[w.id] = true;
      setStage(reviewQueue.value.length ? 'review' : 'learn');
    }

    function setStage(stage) {
      sessionStage.value = stage;
      if (stage === 'review') {
        const w = reviewQueue.value[0] || null;
        currentWord.value = w;
        isFlipped.value = false;
        if (w) autoSpeak(w.word, 300);
      } else {
        currentIndex.value = 0;
        renderFirstLearnCard();
      }
    }

    // 到期的词超过一批（reviewBatch，默认 40）时，清完一批**自动补下一批**。
    // 旧行为是「只铺前 40 个、剩下的留到下一轮」—— 用户以为今天的复习做完了，
    // 其实后面还压着几百个，还得自己再点一次复习才会出现。
    // 返回 true = 补上了（调用方接着往下问），false = 今天真的没有别的到期词了。
    function refillReviewQueue() {
      const p = loadProgress();
      const t = today();
      const pool = [];
      for (const w of wordData.value) {
        if (!w || !w.id || reviewSeen.value[w.id]) continue;
        const rec = p[w.id];
        if (rec && rec.nextReview && rec.nextReview <= t && rec.level < MASTERY_LEVEL) pool.push(w);
      }
      if (!pool.length) return false;
      shuffle(pool);
      const batch = pool.slice(0, settings.value.reviewBatch);
      for (const w of batch) reviewSeen.value[w.id] = true;
      reviewQueue.value = batch;
      // 分母已经含了它们（建队时取的就是今天的到期总数），这里只补队列
      return true;
    }

    // 计划条上的逃生口：到期词太多时别把人困在复习里（今天的新词还没开始呢）
    function skipReview() {
      reviewQueue.value = [];
      // 分母收成「已清数」：进度条不虚报「复习全清」，也不把跳过的词算成欠账
      sessionReviewTotal.value = sessionReviewCleared.value;
      setStage('learn');
    }

    // 从别的视图切回「今天」：接着当前阶段继续，不重开会话
    function resumeToday() {
      if (sessionStage.value === 'review' && reviewQueue.value.length > 0) setStage('review');
      else setStage('learn');
    }

    // 判定走哪条队列的唯一入口。
    // ⚠️ 必须排除巩固模式：sessionStage 可能在进入巩固前残留 'review'，
    //    不排除的话巩固里答一次就会被当成复习（不消耗新词、还走复习的出队规则）。
    function isReviewStage() {
      if (tab.value === 'review') return true;
      return tab.value === 'learn' && !cramActive.value && sessionStage.value === 'review';
    }

    /* ══ 15 · 卡面计算属性 ════════════════════════════════════════════
       只做「当前词 → 卡面要显示什么」的派生，不写数据。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- computed ----
    const allTrans = computed(() => (currentWord.value && currentWord.value.allTrans) || []);
    const defList = computed(() => ((currentWord.value && currentWord.value.definition) || '').split(/[；;]/).filter((d) => d.trim()));
    const hasDetails = computed(() => {
      const w = currentWord.value; if (!w) return false;
      return (w.phrases && w.phrases.length) || (w.synonyms && w.synonyms.length) || !!w.remMethod;
    });
    const isFav = computed(() => currentWord.value ? favs.value.some((f) => f.id === currentWord.value.id) : false);
    function isFavId(id) { return favs.value.some((f) => f.id === id); }
    function formatAllTrans(w) {
      if (w.allTrans && w.allTrans.length) return w.allTrans.map((t) => (t.pos ? t.pos + ' ' : '') + t.def).join('；');
      return w.definition || '';
    }

    /* ══ 16 · 掌握度统计 ══════════════════════════════════════════════
       levelToState / STATE_META 定义档位口径；stateCounts 一次性数完各状态。
       下面的 count / pct 全是 stateCounts 的拆解，模板里的环和条都读这里。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- stats computed ----
    // 注意：这些 computed 的数据源是词汇镜像（非响应式），必须读 dataVersion 建立依赖，否则答题后数字不更新
    // 状态判定唯一入口：徽标、筛选、计数三处都从这里取，避免口径不一致
    function levelToState(level) {
      const lv = level || 0;
      if (lv >= MASTERY_LEVEL) return 'mastered';
      if (lv >= FAMILIAR_LEVEL) return 'familiar';
      if (lv > 0) return 'learning';
      return 'pending';
    }
    const STATE_META = {
      new: { text: '新词', cls: 'new' },
      pending: { text: '待巩固', cls: 'pending' },
      learning: { text: '学习中', cls: 'learning' },
      familiar: { text: '熟悉', cls: 'familiar' },
      mastered: { text: '已掌握', cls: 'mastered' },
    };
    const stateCounts = computed(() => {
      void dataVersion.value;
      const p = loadProgress();
      let mastered = 0, familiar = 0, learning = 0, pending = 0, recorded = 0;
      // 进度表是全局的（跨书共享）→ 统计必须限定在当前这本书的词上，
      // 否则「已学/已掌握」会跟着别的书的进度一起涨
      for (const w of wordData.value) {
        const rec = p[w.id];
        if (!rec) continue;
        recorded++;
        const st = levelToState(rec.level);
        if (st === 'mastered') mastered++;
        else if (st === 'familiar') familiar++;
        else if (st === 'learning') learning++;
        else pending++;
      }
      return { mastered, familiar, learning, pending, recorded, newCount: Math.max(0, wordData.value.length - recorded) };
    });
    const learnedCount = computed(() => stateCounts.value.recorded);
    const masteredCount = computed(() => stateCounts.value.mastered);
    const familiarCount = computed(() => stateCounts.value.familiar);
    const pendingCount = computed(() => stateCounts.value.pending);
    const learningCount = computed(() => stateCounts.value.learning);
    const newCount = computed(() => stateCounts.value.newCount);
    const totalWords = computed(() => wordData.value.length || 1);
    const masteredPct = computed(() => (masteredCount.value / totalWords.value) * 100);
    const learningPct = computed(() => (learningCount.value / totalWords.value) * 100);
    const familiarPct = computed(() => (familiarCount.value / totalWords.value) * 100);
    const pendingPct = computed(() => (pendingCount.value / totalWords.value) * 100);
    const remainingWords = computed(() => newCount.value);
    const totalAns = computed(() => stats.value.correct + stats.value.fuzzy + stats.value.wrong);
    // 正确率 = 认识 / 总答题次数（含复习），用"新学数"作分母会在复习多时超过 100%
    const accuracy = computed(() => (totalAns.value > 0 ? Math.round((stats.value.correct / totalAns.value) * 100) : 0));

    // 进度：顶栏同时给出「本轮」和「今日新词」两条，两者口径分开不混用
    // 「待复习」的真实口径：到期且未掌握的词数。它和「本轮复习队列剩余」是两件事 ——
    // 旧实现直接展示 reviewQueue.length，而那个队列只装得下 reviewBatch（默认 40）个词，
    // 超出的词根本不在数里；一进复习页这个数又随答对递减，语义漂成了「本轮剩余」。
    const dueReviewCount = computed(() => {
      void dataVersion.value;
      const p = loadProgress();
      const t = today();
      let n = 0;
      for (const w of wordData.value) {
        if (!w || !w.id) continue;
        const rec = p[w.id];
        if (rec && rec.nextReview && rec.nextReview <= t && (rec.level || 0) < MASTERY_LEVEL) n++;
      }
      return n;
    });
    /* ══ 17 · 额度与进度条 ════════════════════════════════════════════
       今日额度（quotaLeft）与本轮进度（roundDone / roundTotal）是两套独立的进度。
       ⚠️ roundTotal 用「本轮实际要过的词数」，别用「当前队列长度」—— 队列会被重排 / 出队。
       ════════════════════════════════════════════════════════════════════════ */

    const newPerDay = computed(() => settings.value.newPerDay);
    const unlimitedDaily = computed(() => newPerDay.value === UNLIMITED);
    const quotaLeft = computed(() => (unlimitedDaily.value ? Infinity : Math.max(0, newPerDay.value - (stats.value.learned || 0))));
    // 本轮进度：本轮记住的词数 / 本轮铺开的词数
    // 「今天」在跑会话时用会话口径（复习 + 新词一把算），进度条才配得上「一天的闭环」。
    const roundTotal = computed(() => {
      if (tab.value === 'review') return sessionReviewTotal.value;
      if (!cramActive.value && sessionStarted.value) return sessionReviewTotal.value + sessionLearnPlanned.value;
      return sessionTotal.value;
    });
    const roundDone = computed(() => {
      if (tab.value === 'review') return sessionReviewCleared.value;
      if (!cramActive.value && sessionStarted.value) return sessionReviewCleared.value + sessionMastered.value;
      return sessionMastered.value;
    });
    // 会话计划条的数据源：一眼看清「今天要做的是什么」
    const sessionPlan = computed(() => {
      const rev = sessionReviewTotal.value;
      const lrn = sessionLearnPlanned.value;
      return { review: rev, learn: lrn, total: rev + lrn, show: !cramActive.value && sessionStarted.value && rev + lrn > 0 };
    });
    const roundValue = computed(() => roundDone.value + '/' + roundTotal.value);
    const roundPct = computed(() => (roundTotal.value > 0 ? Math.min(100, Math.round((roundDone.value / roundTotal.value) * 100)) : 0));
    const dailyValue = computed(() => (unlimitedDaily.value ? (stats.value.learned || 0) + ' / 不限' : (stats.value.learned || 0) + ' / ' + newPerDay.value));
    const dailyPct = computed(() => (unlimitedDaily.value ? 100 : Math.min(100, Math.round(((stats.value.learned || 0) / newPerDay.value) * 100))));

    /* ══ 18 · 布局 / 点阵 / 标题 ════════════════════════════════
       vocabLayout（A 专注 / B 进度）是用户自选的两套界面布局，默认 B。
       ⚠️ vocabLayout、setLayout、roundDots 都必须出现在 return 里，否则布局类名会渲染成
          layout-undefined、点阵遍历 undefined（一排空隙，看着像没数据）。
       ════════════════════════════════════════════════════════════════════════ */

    /* ---- 学习界面布局：A 专注 / B 进度（用户自选，默认 B） ----
       2026-10-08 起走 userPrefs 双写（本地即时 + 云端同步），换设备后版式一致。
       仍然**不走 vocabSync**：那是学习数据通道，界面偏好混进去会被后端白名单挡掉。 */
    function readLayout() {
      return readPref('vocabLayout', 'b') === 'a' ? 'a' : 'b';
    }
    const vocabLayout = ref(readLayout());
    function setLayout(v) {
      vocabLayout.value = v === 'a' ? 'a' : 'b';
      writePref('vocabLayout', vocabLayout.value);
    }
    /* 右侧点阵：把「本轮 N 词」压成最多 40 个点，第 done 个是当前词 */
    const roundDots = computed(() => {
      const total = roundTotal.value || 0;
      const done = roundDone.value || 0;
      const n = Math.min(total, 40);
      const out = [];
      for (let i = 0; i < n; i++) {
        const at = Math.floor((i * total) / n);
        out.push(at < done ? 'done' : (at === done ? 'cur' : ''));
      }
      return out;
    });

    const viewTitle = computed(() => ({ learn: '今天', review: '复习单词', words: '我的词库', stats: '学习统计', settings: '设置' })[tab.value] || '背单词');

    /* ══ 19 · 巩固题源与结算文案 ══════════════════════════════════════
       前半段是各题源的规模（只背没掌握的 / 只背答错过的 / 今天练过的 …）。
       后半段 completeReason → Title / Desc 是结算页文案的唯一来源；
       文案和「能继续背什么」必须对得上，不能出现自相矛盾的按钮。
       ════════════════════════════════════════════════════════════════════════ */

    // complete 页：区分「本轮有没记住的 / 本轮完成 / 今日额度用完 / 整本学完 / 复习完成」，
    // 每种情况都必须留至少一条继续背的出口，不允许出现"背完就再也背不了"的死路
    const unrecordedCount = computed(() => stateCounts.value.newCount);
    const cramActive = computed(() => !!cramMode.value);
    const cramLabel = computed(() => CRAM_LABELS[cramMode.value] || '巩固练习');
    const roundPendingCount = computed(() => {
      const seen = {};
      let n = 0;
      for (const w of learnQueue.value) {
        if (sessionMasteredIds.value[w.id] || seen[w.id]) continue;
        seen[w.id] = true; n++;
      }
      return n;
    });
    // 今天练过的词（含复习），用来支持「立刻巩固刚学的」
    const todayPracticedWords = computed(() => { void dataVersion.value; return cramPool('today'); });

    // 结算页的「今天背过的词」：词 + 当天判定 + 是否已收藏。
    // 判定取自 dayStats_<date>.words（markDayWord 写的）；
    // 今天之前的老数据没有这个字段 → mark 为空字符串，前端不画标记（不假装知道）。
    const todayWordRows = computed(() => {
      void dataVersion.value;
      const marks = (kGet('dayStats_' + today(), null) || {}).words || {};
      const favSet = new Set(favs.value.map((f) => f.id));
      return cramPool('today').map((w) => ({
        id: w.id,
        word: w.word,
        pos: (w.pos || '').split('/')[0].trim(),
        definition: w.definition || '',
        mark: marks[w.id] || '',
        fav: favSet.has(w.id),
      }));
    });

    // 收藏生词本：favs 是全局一份（跨书共享），这里补「来自哪本书」用于展示。
    // 最近收藏的排前面。
    const favWordRows = computed(() => {
      void dataVersion.value;
      return favs.value.map((f) => {
        const b = lists.value.find((x) => x.key === f.bookId);
        return {
          id: f.id,
          word: f.word,
          pos: (f.pos || '').split('/')[0].trim(),
          definition: f.definition || '',
          bookName: b ? b.name : '',
          addedAt: f.addedAt || '',
        };
      }).reverse();
    });
    const favBookCount = computed(() => new Set(favs.value.map((f) => f.bookId).filter(Boolean)).size);
    const unmasteredPoolSize = computed(() => { void dataVersion.value; return cramPool('unmastered').length; });
    const wrongPoolSize = computed(() => { void dataVersion.value; return cramPool('wrong').length; });
    const cramRemaining = computed(() => {
      void dataVersion.value;
      if (!cramActive.value) return 0;
      return cramPool().filter((w) => !cramCovered.value[w.id]).length;
    });

    const completeReason = computed(() => {
      if (tab.value === 'review') return sessionReviewTotal.value > 0 ? 'review-done' : 'review-empty';
      if (sessionRoundDone.value && roundPendingCount.value > 0) return 'round-pending';
      if (cramActive.value) return 'cram-done';
      if (sessionRoundDone.value) return 'round-done';
      if (unrecordedCount.value === 0) return 'book-done';
      if (quotaLeft.value === 0) return 'daily-done';
      return 'round-done';
    });
    const completeTitle = computed(() => {
      switch (completeReason.value) {
        case 'round-pending': return '本轮结束，还有 ' + roundPendingCount.value + ' 个词没记住';
        case 'round-done': return '本轮完成';
        case 'cram-done': return cramRemaining.value > 0 ? '这一批过完了' : (CRAM_DONE_LABELS[cramMode.value] || '这一组已过完一遍');
        case 'book-done': return '《' + currentListName() + '》的词都学过了';
        case 'daily-done': return '今日新词额度已用完';
        case 'review-done': return '本轮复习完成';
        default: return '暂时没有到期要复习的词';
      }
    });
    const completeDesc = computed(() => {
      const r = completeReason.value;
      if (r === 'round-pending') return '记住的已经出队，没记住的留在本轮里，再来一轮就能清掉';
      if (r === 'round-done') return '今天学了 ' + (stats.value.learned || 0) + ' 个新词'
        + (sessionReviewCleared.value ? ' · 复习了 ' + sessionReviewCleared.value + ' 个' : '')
        + ' · 连续打卡 ' + streak.value + ' 天';
      if (r === 'cram-done') {
        return cramRemaining.value > 0
          ? '还剩 ' + cramRemaining.value + ' 个词没铺开，接着下一批就能继续'
          : '这本词库已经完整过完一遍，可以重新开始，也可以退出巩固';
      }
      if (r === 'book-done') return '这本词库的词都至少学过一遍了。可以只背没掌握的，或整本重过一遍';
      if (r === 'daily-done') return '今天已学满 ' + newPerDay.value + ' 个新词。可以超额继续，也可以去做巩固或复习';
      if (r === 'review-done') return '本轮复习 ' + sessionReviewCleared.value + ' 个词走完一遍 · 连续打卡 ' + streak.value + ' 天';
      return '今天没有到期该复习的词，但你可以随时自己挑词来练';
    });
    // 「今天」会话里即使一个新词都没学（额度用光 / 只剩复习），
    // 只要清过到期词，这三个数字也该显示 —— 否则结算页上半截空一半
    const completeStats = computed(() => tab.value === 'learn'
      && (sessionTotal.value > 0 || sessionReviewTotal.value > 0));
    const nextBatchCount = computed(() => Math.min(settings.value.batchSize, Math.max(0, cramRemaining.value)));
    const moreCount = computed(() => (unlimitedDaily.value
      ? Math.min(settings.value.batchSize, unrecordedCount.value)
      : Math.min(quotaLeft.value, unrecordedCount.value)));

    /* ══ 20 · 结算页动作生成 ══════════════════════════════════════════
       ⚠️ completeActions 是「任何情况下都至少留一条出路」的唯一实现处 ——
          删任何一个 push 之前先确认兜底还在，不允许出现死路。
       primaryAction / moreActions 只是把同一份出口重新摆成「1 主 + 折叠」，没有删项。
       ════════════════════════════════════════════════════════════════════════ */

    // 结算页动作：按「能继续背什么」动态生成，保证永远至少有一条出路
    const completeActions = computed(() => {
      const acts = [];
      const push = (key, kind, icon, label, run) => acts.push({ key, kind, icon, label, run });
      const todayN = todayPracticedWords.value.length;
      const idle = roundPendingCount.value === 0;
      if (tab.value === 'review') {
        if (todayN > 0) push('today', 'primary', 'clock-rotate-left', '复习今天练过的词 (' + todayN + ')', () => startCram('today'));
        push('learn', 'primary', 'book-open', '去学新词', () => switchView('learn'));
        push('stats', 'ghost', 'chart-simple', '看统计', () => switchView('stats'));
        return acts;
      }
      if (!idle) push('redo', 'primary', 'rotate-right', '再来一轮 (' + roundPendingCount.value + ')', redoRound);
      // ⚠️ moreCount 为 0 时不要出这个按钮：原来会显示「超额继续学 (0)」——
      //    按下去没有词可学，文案也自相矛盾。此时让其它出口顶上（下面有 secondary 兜底）。
      if (!cramActive.value && unrecordedCount.value > 0 && idle && moreCount.value > 0) {
        if (quotaLeft.value > 0) push('more', 'primary', 'book-open', '继续学新词 (' + moreCount.value + ')', () => learnMore(false));
        else push('extra', 'primary', 'bolt', '超额继续学 (' + moreCount.value + ')', () => learnMore(true));
      }
      if (cramActive.value && idle && cramRemaining.value > 0) push('next', 'primary', 'forward', '下一批 (' + nextBatchCount.value + ')', nextCramBatch);
      if (!cramActive.value && idle && todayN > 0) push('today', 'secondary', 'clock-rotate-left', '立刻巩固刚学的 (' + todayN + ')', () => startCram('today'));
      if (idle && unmasteredPoolSize.value > 0) push('unmastered', 'secondary', 'filter', '只背没掌握的 (' + unmasteredPoolSize.value + ')', () => startCram('unmastered'));
      if (idle && wrongPoolSize.value > 0) push('wrong', 'secondary', 'triangle-exclamation', '只背答错过的 (' + wrongPoolSize.value + ')', () => startCram('wrong'));
      if (idle && favs.value.length > 0) push('fav', 'secondary', 'heart', '只背收藏的 (' + favs.value.length + ')', () => startCram('fav'));
      if (cramActive.value) {
        push('all', 'secondary', 'repeat', '整本重新过一遍', () => startCram('all'));
        push('exit', 'secondary', 'right-from-bracket', '退出巩固', exitCram);
      } else if (idle && wordData.value.length > 0) {
        push('all', 'secondary', 'repeat', '整本重过一遍', () => startCram('all'));
      }
      if (dueReviewCount.value > 0) push('review', 'secondary', 'rotate', '去复习 (' + dueReviewCount.value + ')', () => switchView('review'));
      push('stats', 'ghost', 'chart-simple', '看统计', () => switchView('stats'));
      return acts;
    });

    /* 结算页把上面那份出口重新摆成「1 个主按钮 + 折叠起来的更多练习」。
       ⚠️ 只是重新摆放，**没有删掉任何一个出口** ——
          既有约束：每种情况都必须留至少一条继续背的出路，不允许出现死路。
       兜底：万一没有 kind==='primary' 的项，就把第一个当主按钮
       （宁可主按钮语义弱一点，也不能出现「一个按钮都没有」的结算页）。 */
    const primaryAction = computed(() => {
      const a = completeActions.value;
      return a.find((x) => x.kind === 'primary') || a[0] || null;
    });
    const moreActions = computed(() => {
      const p = primaryAction.value;
      return completeActions.value.filter((x) => x !== p);
    });
    const moreOpen = ref(false);
    // 本轮还有词没记住时不打勾（改沙漏 + 琥珀），别给一个假的「完成」
    const doneOk = computed(() => completeReason.value !== 'round-pending');

    /* ══ 21 · 结算页交互 ══════════════════════════════════════════════
       结算页点单词看详情：先从当前书里找完整词条，找不到（收藏是跨书的）用精简字段兜底，
       保证「点了有反应」，而不是看起来能点却没动静。
       ════════════════════════════════════════════════════════════════════════ */

    // 结算页点单词看详情：先从当前书里找完整词条；
    // 找不到（该词属于别的书 —— favs 是跨书的）就用当天记录里的精简字段兜底，
    // 保证「点了有反应」，而不是看起来能点却没动静。
    function openWordRow(r) {
      const w = wordData.value.find((x) => x.id === r.id);
      if (w) { showWordDetail(w); return; }
      modalWord.value = {
        id: r.id, word: r.word, phonetic: '', pos: r.pos,
        definition: r.definition, allTrans: [], phrases: [], synonyms: [], wordFamily: [],
      };
      modalOpen.value = true;
    }

    // 从收藏生词本起背：startCram 自己**不动 tab**（它的既有调用方本来就都在学习页），
    // 所以这里必须先切到学习页，否则队列建好了、界面还停在收藏页上。
    function startFavCram() {
      switchView('learn');
      startCram('fav');
    }

    /* ══ 22 · 发音 / 翻转 / 收藏 ════════════════════════════════
       toggleFavById 是收藏的唯一入口（翻转卡、词库列表、结算页、生词本四处都走它），
       免得再出现「某个入口漏写字段」的口径分叉。
       ⚠️ favs 是全局一份、跨书共享，所以额外记 bookId 用来标「这个词来自哪本」。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 发音 / 翻转 ----
    function speak(word) {
      const w = word || (currentWord.value && currentWord.value.word);
      if (w && 'speechSynthesis' in window) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(w);
        u.lang = 'en-US'; u.rate = 0.85;
        speechSynthesis.speak(u);
      }
    }
    function speakWord(w) { speak(w); }
    // 自动发音受设置控制，关掉后只在手动点发音时才读
    function autoSpeak(word, delay) {
      if (!settings.value.autoSpeak) return;
      setTimeout(() => speak(word), delay || 400);
    }
    function flip() { isFlipped.value = !isFlipped.value; }
    // 收藏统一入口：翻转卡、词库列表、结算页总结、收藏生词本四处都走这里，
    // 免得再出现「某个入口漏写字段」的口径分叉。
    // ⚠️ favs 是**全局一份**（跨书共享），所以额外记 bookId ——
    //    换书后收藏还在，但生词本上要能标出「这个词来自哪本」。
    //    老数据没有 bookId / pos 字段，渲染时容错（显示不出来就不显示）。
    function toggleFavById(id) {
      if (!id) return;
      const i = favs.value.findIndex((f) => f.id === id);
      if (i >= 0) {
        favs.value.splice(i, 1);
      } else {
        const w = wordData.value.find((x) => x.id === id);
        if (!w) return;
        favs.value.push({
          id: w.id,
          word: w.word,
          phonetic: w.phonetic,
          pos: w.pos || '',
          definition: w.definition,
          addedAt: today(),
          bookId: currentList.value,
        });
      }
      kSet('favs', favs.value);
    }
    function toggleFav() {
      const w = currentWord.value; if (!w) return;
      toggleFavById(w.id);
    }
    function toggleWordFav(w) { if (w) toggleFavById(w.id); }

    /* ══ 23 · 答题判定 ════════════════════════════════════════════════
       answer 是唯一入口，按 isReviewStage() 分流到 answerLearn / answerReview。
       ⚠️ 不能再用 tab 判断阶段：「今天」会话里复习阶段也是 tab === 'learn'。
       requeueThisRound 是「答错挪队尾」的实现，靠移动而不是追加副本保持队列长度恒定。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 答题 ----
    // 判定不再要求先翻面。
    // 旧写法 if (!isFlipped) { flip(); return; } 会把"翻面"当成判定按钮的拦截器：
    // 用户点「认识」只看到卡片翻过去，什么都没发生 —— 这是"按钮没有用"的来源。
    // 判定后 renderFirstLearnCard / renderReview 会把 isFlipped 复位，不会留翻面残留。
    // 记下「今天对这个词的判定」——结算页要按词展示 ✓/~/✗。
    // 口径：当天最后一次判定（一天可能背好几轮，后一轮覆盖前一轮）。
    // 只写 dayStats_<date> 这一个键，不碰 progress；小程序端不读这个字段，互不影响。
    function markDayWord(id, type) {
      if (!id) return;
      const key = 'dayStats_' + today();
      const ds = kGet(key, null) || { learned: 0 };
      if (!ds.words) ds.words = {};
      ds.words[id] = type === 'know' ? 'ok' : (type === 'fuzzy' ? 'fuzzy' : 'wrong');
      kSet(key, ds);
    }

    function answer(type) {
      ensureStatsFresh();
      const w = currentWord.value;
      if (w) markDayWord(w.id, type);
      // ⚠️ 不能再用 tab 判断：「今天」会话里复习阶段也是 tab==='learn'
      if (isReviewStage()) answerReview(type);
      else answerLearn(type);
      maybeCheckin();
      bumpData();
    }

    // 首学判定：没记录，或记录还停在 0 档且没答对过；巩固模式不算新学
    function isFirstLearnOf(rec) {
      if (cramMode.value) return false;
      return !rec || ((rec.level || 0) === 0 && !(rec.correctCount || 0));
    }
    // 今日新学 +1（stats 与 dayStats 两处口径同步）
    function bumpLearned() {
      const ds = loadDayStats(today());
      ds.learned = (ds.learned || 0) + 1;
      kSet('dayStats_' + today(), ds);
    }

    // 本轮重排：答模糊 / 不认识的词挪到队尾，等这一轮剩下的走完再回来。
    // 两个约束：
    //  1) 同一个词最多重排 MAX_REQUEUE 次（再答错就本轮放行，留到结算页的「再来一轮」）；
    //  2) **移动而不是追加副本** —— 队列长度恒定。
    //     最早那版每答一次 push 一个副本，队列随点击无限增长（「怎么老也背不完」）；
    //     上一版只重排一次，虽然不涨了，但第二次答错就直接不问，用户觉得「明明没记住」。
    // 返回值：true = 已挪到队尾（当前索引不用动，后面的词会顶上来）；
    //        false = 机会用完，按正常出队处理（调用方 currentIndex++）。
    const roundRequeued = ref({});
    function requeueThisRound(w) {
      const n = roundRequeued.value[w.id] || 0;
      if (n >= MAX_REQUEUE) return false;
      const i = learnQueue.value.findIndex((x) => x.id === w.id);
      if (i < 0) return false;
      roundRequeued.value[w.id] = n + 1;
      learnQueue.value.splice(i, 1);
      learnQueue.value.push(w);
      return true;
    }

    function answerLearn(type) {
      const w = currentWord.value; if (!w) return;
      const p = loadProgress();
      const rec = p[w.id];
      const level = (rec && rec.level) || 0;
      const correctCount = (rec && rec.correctCount) || 0;
      const s = stats.value;

      if (type === 'know') {
        s.correct++;
        const first = isFirstLearnOf(rec);
        if (first) s.learned++;
        saveStats(s);
        saveProgress(w.id, Math.min(level + 1, MASTERY_LEVEL), correctCount + 1);
        if (first) bumpLearned();
        if (!sessionMasteredIds.value[w.id]) { sessionMasteredIds.value[w.id] = true; sessionMastered.value++; }
        currentIndex.value++;
      } else if (type === 'fuzzy') {
        // 模糊：挪到队尾再问一遍，不消耗新词额度；已有记录则保留档位
        s.fuzzy++; saveStats(s);
        // 挪走了就不用动索引（后面的词会顶到当前位置）；机会用完才按出队处理
        if (!requeueThisRound(w)) currentIndex.value++;
      } else {
        // 不认识：降 2 档但不清零（与设置页写的「答错降 2 档，不清零」一致）。
        // 关键修复：新词也必须落库。旧实现是 if (rec) 才写，新词一条记录都没有 →
        // 「今日新学」永远是 0；而 cramPool('wrong') 靠 lapses / seenCount 判定，
        // 「只背答错过的」永远收不到这些词。
        s.wrong++; saveStats(s);
        saveProgress(w.id, Math.max(0, level - WRONG_DROP), correctCount, { lapses: ((rec && rec.lapses) || 0) + 1 });
        if (!requeueThisRound(w)) currentIndex.value++;
      }
      isFlipped.value = false;
      advanceLearn();
    }

    function advanceLearn() {
      while (currentIndex.value < learnQueue.value.length && sessionMasteredIds.value[learnQueue.value[currentIndex.value].id]) currentIndex.value++;
      if (currentIndex.value >= learnQueue.value.length) {
        // 本轮走完一遍：把已记住的剔掉、同一词的重排副本合并，剩下的留到「再来一轮」
        const seenIds = {};
        const remaining = [];
        for (const x of learnQueue.value) {
          if (sessionMasteredIds.value[x.id] || seenIds[x.id]) continue;
          seenIds[x.id] = true;
          remaining.push(x);
        }
        learnQueue.value = remaining;
        currentIndex.value = 0;
        sessionRoundDone.value = true;
        currentWord.value = null;
      } else {
        const w = learnQueue.value[currentIndex.value];
        currentWord.value = w;
        isFlipped.value = false;
        autoSpeak(w.word, 400);
      }
    }

    function answerReview(type) {
      const w = currentWord.value; if (!w) return;
      ensureStatsFresh();
      const p = loadProgress();
      const rec = p[w.id] || { level: 0 };
      const level = rec.level || 0;
      const correctCount = rec.correctCount || 0;
      const s = stats.value;
      s.reviewed++;
      let nl = level, nc = correctCount, extra = null;
      if (type === 'know') { s.correct++; nc++; nl = Math.min(level + 1, MASTERY_LEVEL); }
      else if (type === 'fuzzy') { s.fuzzy++; }
      else { s.wrong++; nl = Math.max(0, level - WRONG_DROP); extra = { lapses: (rec.lapses || 0) + 1 }; }
      saveStats(s); saveProgress(w.id, nl, nc, extra);

      const idx = reviewQueue.value.findIndex((r) => r.id === w.id);
      if (idx >= 0) reviewQueue.value.splice(idx, 1);
      if (type === 'know') {
        // 「清掉」= 答认识真的出了队。显式计数，不能再用「分母 - 队列长度」反推 ——
        // 补队（refill）会同时改变这两者，反推出来的数会跳。
        if (idx >= 0) sessionReviewCleared.value++;
      } else {
        // 没答「认识」的词回到队尾，本轮再走一遍
        reviewQueue.value.push(w);
      }

      isFlipped.value = false;
      // 本批清完先看今天还有没有别的到期词 —— 有就接着清，不留到「下一轮」。
      // ⚠️ 必须在「切学习阶段」之前判断：旧行为是这里直接接新词，
      //    剩下的到期词就被永久跳过了（得自己再点一次「只复习」才会出现）。
      if (reviewQueue.value.length === 0 && !cramActive.value && refillReviewQueue()) {
        const w2 = reviewQueue.value[0];
        currentWord.value = w2;
        autoSpeak(w2.word, 400);
        return;
      }
      if (reviewQueue.value.length === 0) {
        // 「今天」会话：复习清完 → 直接接上学新词，这才是一天的闭环。
        // （独立「复习」tab 仍然停在复习结算页，由 completeReason 的 review-done 接管。）
        if (tab.value === 'learn' && !cramActive.value) {
          setStage('learn');
          return;
        }
        currentWord.value = null;
      }
      else {
        const w2 = reviewQueue.value[0];
        currentWord.value = w2;
        autoSpeak(w2.word, 400);
      }
    }

    /* ══ 24 · 结算页出口动作 ══════════════════════════════════════════
       再来一轮 / 继续学新词 / 进巩固 / 下一批 / 退出巩固 / 我已经会了。
       每个动作都要保证点完能落到「有卡片可背」的状态。
       ════════════════════════════════════════════════════════════════════════ */

    // 结算页：把本轮没记住的词再来一遍（不重新取词）
    function redoRound() {
      sessionRoundDone.value = false;
      roundRequeued.value = {};
      currentIndex.value = 0;
      sessionStage.value = 'learn';
      renderFirstLearnCard();
    }
    // 结算页：再取一批新词；extra=true 时无视当日额度
    function learnMore(extra) {
      extraStudy.value = !!extra;
      buildQueues();
      // 「继续学新词」= 今天的新一轮：复习阶段已经过去了，
      // 别把进度条又拉回「复习 x/y」，也不把剩下的到期词再塞进会话
      //（它们仍然在结算页的「去复习 (N)」出口上）
      reviewQueue.value = [];
      sessionReviewTotal.value = 0;
      sessionReviewCleared.value = 0;
      sessionLearnPlanned.value = learnQueue.value.length;
      sessionStage.value = 'learn';
      sessionRoundDone.value = false;
      renderFirstLearnCard();
    }
    // 巩固 / 自由练习：all 整本重过一遍、unmastered 只背没掌握的、
    // today 复习今天练过的、fav 只背收藏的、wrong 只背答错过的
    function startCram(mode) {
      cramMode.value = mode;
      extraStudy.value = false;
      cramCovered.value = {};
      // 巩固是「今天」之外的独立练习：退掉会话口径，免得点阵/进度条串味
      sessionStarted.value = false;
      sessionStage.value = 'learn';
      buildQueues();
      renderFirstLearnCard();
      bumpData();
    }
    // 巩固模式分批：把刚过完的这一批记下来，再铺开剩下没碰过的词
    function nextCramBatch() {
      // 「下一批」只在结算页、且本轮全部记住时才出现，此时 learnQueue 已被 advanceLearn 清空，
      // 本轮真正铺开过的词只剩在 sessionMasteredIds 里。
      // 旧实现遍历 learnQueue 来收集 → 那里恒为空数组 → cramCovered 永远不涨，
      // 结果「下一批」反复给同一批词、「整本已过完一遍」也永远到不了。
      for (const id in sessionMasteredIds.value) cramCovered.value[id] = true;
      buildQueues();
      renderFirstLearnCard();
      bumpData();
    }
    function exitCram() {
      // 退出巩固 = 回到「今天」，重开会话（巩固期间没动过复习/新词的账）
      buildTodaySession();
      bumpData();
    }
    // 我已经会了：直接记成"熟悉"，跳过本轮剩下的步骤
    function markKnown() {
      const w = currentWord.value; if (!w) return;
      if (isReviewStage()) { answerReview('know'); maybeCheckin(); bumpData(); return; }
      ensureStatsFresh();
      const p = loadProgress();
      const rec = p[w.id];
      const first = isFirstLearnOf(rec);
      const s = stats.value;
      s.correct++;
      if (first) s.learned++;
      saveStats(s);
      saveProgress(w.id, Math.max(FAMILIAR_LEVEL, (rec && rec.level) || 0), ((rec && rec.correctCount) || 0) + 1);
      if (first) bumpLearned();
      if (!sessionMasteredIds.value[w.id]) { sessionMasteredIds.value[w.id] = true; sessionMastered.value++; }
      currentIndex.value++;
      isFlipped.value = false;
      advanceLearn();
      maybeCheckin();
      bumpData();
    }

    function renderReview() {
      const p = loadProgress();
      const t = today();
      const rw = [];
      for (const w of wordData.value) {
        if (!w || !w.id) continue;
        const rec = p[w.id];
        if (rec && rec.nextReview && rec.nextReview <= t && rec.level < MASTERY_LEVEL) rw.push(w);
      }
      shuffle(rw);
      const batch = rw.slice(0, settings.value.reviewBatch);
      reviewQueue.value = batch;
      // 分母 = 今天到期的**总数**（rw.length），不是这一批的长度 —— refill 接着清时分母才不会跳
      sessionReviewTotal.value = rw.length;
      sessionReviewCleared.value = 0;
      // 记下「这一批里有哪些词」，refill 时靠它避免重复填充
      reviewSeen.value = {};
      for (const x of batch) reviewSeen.value[x.id] = true;
      if (batch.length === 0) { currentWord.value = null; return; }
      const w = batch[0];
      currentWord.value = w;
      isFlipped.value = false;
      autoSpeak(w.word, 300);
    }

    /* ══ 25 · 返回上一页 ══════════════════════════════════════════════
       独立小工具，没有同类分组：优先走浏览器历史，没有历史才回首页。
       ════════════════════════════════════════════════════════════════════════ */

    function goBack() {
      if (window.history && window.history.length > 1) window.history.back();
      else router.push('/home');
    }

    /* ══ 26 · 词库视图 ════════════════════════════════════════════════
       进度按单词全局记账 → 只有「当前在背的这本」算得出已学 / 已掌握，
       其余书只报总词数（算别的书要把整本拉下来，22 本不划算）。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 词库 ----
    // 进度是全局按单词记账 → 只有「当前在背的这本」能算出已学/已掌握
    //（算别的书要把它整本拉下来，22 本不划算），其余书只报总词数
    function libraryInfo(key) {
      void dataVersion.value;
      const meta = lists.value.find((x) => x.key === key);
      const total = (key === currentList.value && wordData.value.length) ? wordData.value.length : ((meta && meta.count) || 0);
      if (key !== currentList.value) {
        return { total, learned: null, mastered: null, learning: null, newCount: total, masteredPct: 0, learningPct: 0, active: false };
      }
      const p = loadProgress();
      let learned = 0, mastered = 0, learning = 0;
      for (const w of wordData.value) {
        const rec = p[w.id];
        if (!rec) continue;
        learned++;
        if ((rec.level || 0) >= MASTERY_LEVEL) mastered++; else learning++;
      }
      return { total, learned, mastered, learning, newCount: Math.max(0, total - learned), masteredPct: total ? (mastered / total * 100) : 0, learningPct: total ? (learning / total * 100) : 0, active: true };
    }
    async function enterLibrary(key) {
      if (key !== currentList.value) await applyBook(key);
      const meta = lists.value.find((x) => x.key === key);
      if (meta) activeGroup.value = meta.group;
      wordsViewMode.value = 'list';
      currentFilter.value = 'all';
      wordSearch.value = '';
      visibleLimit.value = VISIBLE_STEP;
    }
    function backToLibraries() { wordsViewMode.value = 'libraries'; }

    const wordFilters = computed(() => {
      void dataVersion.value;
      const p = loadProgress();
      const favSet = new Set(favs.value.map((f) => f.id));
      let lc = 0, mc = 0, recorded = 0, favInBook = 0;
      for (const w of wordData.value) {
        const rec = p[w.id];
        if (rec) { recorded++; if ((rec.level || 0) >= MASTERY_LEVEL) mc++; else lc++; }
        if (favSet.has(w.id)) favInBook++;
      }
      return [
        { key: 'all', label: '全部', n: wordData.value.length },
        { key: 'new', label: '未学', n: Math.max(0, wordData.value.length - recorded) },
        { key: 'learning', label: '未掌握', n: lc },
        { key: 'mastered', label: '已掌握', n: mc },
        { key: 'fav', label: '收藏', n: favInBook },
      ];
    });
    function wordFilterCount(key) { const f = wordFilters.value.find((x) => x.key === key); return f ? f.n : 0; }
    const filteredWords = computed(() => {
      void dataVersion.value;
      const p = loadProgress();
      let w = wordData.value;
      if (currentFilter.value === 'new') w = w.filter((x) => !p[x.id]);
      else if (currentFilter.value === 'learning') w = w.filter((x) => p[x.id] && (p[x.id].level || 0) < MASTERY_LEVEL);
      else if (currentFilter.value === 'mastered') w = w.filter((x) => p[x.id] && (p[x.id].level || 0) >= MASTERY_LEVEL);
      else if (currentFilter.value === 'fav') { const f = new Set(favs.value.map((x) => x.id)); w = w.filter((x) => f.has(x.id)); }
      const q = wordSearch.value.trim().toLowerCase();
      if (q) {
        w = w.filter((x) => x.word.toLowerCase().indexOf(q) >= 0
          || (x.definition || '').toLowerCase().indexOf(q) >= 0
          || (x.allTrans || []).some((t) => (t.def || '').toLowerCase().indexOf(q) >= 0));
      }
      return w;
    });
    // 一本词库 4000+ 词，全量渲染会让列表卡死，这里按批增量铺开
    const visibleWords = computed(() => filteredWords.value.slice(0, visibleLimit.value));
    const hasMoreWords = computed(() => visibleLimit.value < filteredWords.value.length);
    function loadMoreWords() { visibleLimit.value += VISIBLE_STEP; }
    function statusOf(w) {
      void dataVersion.value;
      const rec = loadProgress()[w.id];
      return STATE_META[levelToState(rec && rec.level)];
    }

    function showWordDetail(w) {
      modalWord.value = w;
      modalOpen.value = true;
    }

    /* ══ 27 · 统计视图 ════════════════════════════════════════════════
       近 7 天柱状、30 天热力图、掌握环、答题分布，全部由 storage 派生，只读不写。
       ════════════════════════════════════════════════════════════════════════ */

    // ---- 统计视图 ----
    const weekData = computed(() => {
      void dataVersion.value;
      const checkins = loadCheckins();
      const out = [];
      for (let d = 6; d >= 0; d--) {
        const date = new Date(); date.setDate(date.getDate() - d);
        const ds = dateKey(date);
        const dsObj = loadDayStats(ds);
        const names = ['日', '一', '二', '三', '四', '五', '六'];
        out.push({ day: names[date.getDay()], count: dsObj.learned || 0, isToday: d === 0, dateStr: ds, checkedIn: !!checkins[ds] });
      }
      return out;
    });
    const weekTotal = computed(() => weekData.value.reduce((sum, d) => sum + d.count, 0));
    const avgPerDay = computed(() => Math.round(weekTotal.value / 7));
    const maxCount = computed(() => Math.max.apply(null, weekData.value.map((w) => w.count)) || 1);
    function barHeight(count) { return count > 0 ? Math.max(8, (count / maxCount.value) * 72) : 3; }
    const todayVsY = computed(() => {
      void dataVersion.value;
      const y = new Date(); y.setDate(y.getDate() - 1);
      const ys = loadDayStats(dateKey(y));
      return (stats.value.learned || 0) - (ys.learned || 0);
    });
    const suggestion = computed(() => {
      if (dueReviewCount.value > 0) return { title: '有 ' + dueReviewCount.value + ' 个词待复习', desc: '及时复习才能形成长期记忆', btn: '去复习', view: 'review' };
      if (unlimitedDaily.value) {
        if (stats.value.learned === 0) return { title: '今天还没有学习', desc: '每日新词已设为不限量，想背多少都可以', btn: '开始学习', view: 'learn' };
        return { title: '今天已学 ' + stats.value.learned + ' 个新词', desc: '不限量模式，随时可以继续', btn: '继续学习', view: 'learn' };
      }
      if (stats.value.learned === 0) return { title: '今天还没有学习', desc: '完成 ' + newPerDay.value + ' 个新词即达今日目标', btn: '开始学习', view: 'learn' };
      if (stats.value.learned < newPerDay.value) return { title: '还差 ' + (newPerDay.value - stats.value.learned) + ' 个新词', desc: '坚持完成今日目标', btn: '继续学习', view: 'learn' };
      return { title: '今日目标已完成', desc: '还可以超额继续，或做一轮巩固', btn: null, view: null };
    });
    const heatmapCells = computed(() => {
      void dataVersion.value;
      const out = [];
      for (let h = 29; h >= 0; h--) {
        const date = new Date(); date.setDate(date.getDate() - h);
        const ds = dateKey(date);
        const count = loadDayStats(ds).learned || 0;
        let l = 0;
        if (count > 0) l = 1;
        if (count >= 5) l = 2;
        if (count >= 10) l = 3;
        if (count >= 15) l = 4;
        out.push({ date: ds, count, level: l });
      }
      return out;
    });
    const ringC = 2 * Math.PI * 42;
    const masteredArc = computed(() => (masteredPct.value / 100) * ringC);
    const learningArc = computed(() => (learningPct.value / 100) * ringC);
    const daysLeft = computed(() => avgPerDay.value > 0 ? Math.ceil(remainingWords.value / avgPerDay.value) : '--');
    const ansRows = computed(() => {
      const ta = totalAns.value;
      return [
        { label: '认识', count: stats.value.correct, color: 'var(--brand-state-success)', pct: ta > 0 ? (stats.value.correct / ta * 100) : 0 },
        { label: '模糊', count: stats.value.fuzzy, color: 'var(--brand-state-warning)', pct: ta > 0 ? (stats.value.fuzzy / ta * 100) : 0 },
        { label: '不会', count: stats.value.wrong, color: 'var(--brand-state-error)', pct: ta > 0 ? (stats.value.wrong / ta * 100) : 0 },
      ];
    });

    /* ══ 28 · 例句高亮 ════════════════════════════════════════════════
       ⚠️ 返回值是 HTML 字符串（模板用 v-html 渲染），每一段拼接前都必须过 esc，
          否则词库里的原始文本会把标签直接注进页面。
       ════════════════════════════════════════════════════════════════════════ */

    // 例句高亮
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    function highlightExample(text) {
      const w = currentWord.value;
      const word = w ? w.word : '';
      if (!text || !word) return esc(text);
      const pattern = new RegExp('\\b(' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es|ed|ing|d|ly|er|est|ment|ness|tion|able|ible)?)\\b', 'gi');
      return text.split(pattern).map((seg, i) => i % 2 === 1 ? '<span class="target-word">' + esc(seg) + '</span>' : esc(seg)).join('');
    }

    /* ══ 29 · 初始化与全局事件 ════════════════════════════════════════
       init：先同步云端词汇数据 → 拉词书索引 → 校验本地记的书还在不在 → 锚点直达。
       键盘快捷键只在学习 / 复习页生效；方向键不参与判定（主区是可滚动容器）。
       ════════════════════════════════════════════════════════════════════════ */

    // 初始化
    async function init() {
      // 先同步云端词汇数据（拉取或迁移），再据此刷新本地状态
      await vocabLoad();
      stats.value = loadStats();
      favs.value = loadFavs();
      streak.value = getStreak();

      // 词书元数据要先拿到，才判得出「本地记着的这本还在不在」
      await loadBookIndex();

      const saved = kGet('currentList', '') || '';
      if (hasBook(saved)) {
        await applyBook(saved);
      } else {
        // 没选过（新用户）或记的是旧 4 本的 key（老用户）→ 必须先选一本才能开始
        if (LEGACY_BOOKS[saved]) legacyHint.value = LEGACY_BOOKS[saved];
        activeGroup.value = legacyHint.value ? legacyHint.value.group
          : (bookGroups.value[0] ? bookGroups.value[0].name : '');
        needPick.value = true;
        loading.value = false;
      }

      // 支持 #settings / #stats / #words 锚点直达对应视图，方便外链与分享
      const hashTab = window.location.hash.slice(1);
      if (['settings', 'stats', 'words'].includes(hashTab)) switchView(hashTab);
      window.addEventListener('keydown', onKeydown);
    }
    // 换筛选 / 改搜索 / 换词库都要把增量渲染退回第一批，否则会出现"空白但还有更多"
    watch([currentFilter, wordSearch, currentList, wordsViewMode], () => { visibleLimit.value = VISIBLE_STEP; });

    function onKeydown(e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const isLearnOrReview = tab.value === 'learn' || tab.value === 'review';
      if (!isLearnOrReview) return;
      // 结算页没有卡片时，快捷键不该有反应（否则会把翻面状态改乱）
      if (e.code === 'Space') { e.preventDefault(); if (currentWord.value) flip(); }
      // 方向键不参与判定：.vocab-content 是可滚动容器，按 ↓ 想看背面长释义时会被直接判成「模糊」
      else if (e.code === 'Digit1' || e.code === 'Numpad1') { if (currentWord.value) answer('ignore'); }
      else if (e.code === 'Digit2' || e.code === 'Numpad2') { if (currentWord.value) answer('fuzzy'); }
      else if (e.code === 'Digit3' || e.code === 'Numpad3') { if (currentWord.value) answer('know'); }
      else if (e.code === 'KeyP') { if (currentWord.value) speak(); }
    }

    window.addEventListener('resize', syncMobile);
    init();
    onBeforeUnmount(() => {
      window.removeEventListener('resize', syncMobile);
      window.removeEventListener('keydown', onKeydown);
      vocabFlushOnLeave();
    });

    /* ══ 30 · v2 会话（2026-11-28 新版卡片） ════════════
       ⚠️ v2 与上面 11 / 14 / 23 那套旧会话并存，两套都还在跑。
          改动前先确认动的是哪一套：v2 走 v2Queue + onV2Grade，旧套走 learnQueue + answer。
       空态文案（emptyKind / emptyTitle / emptyHint）只服务 v2。
       ════════════════════════════════════════════════════════════════════════ */

    // ===== v2 会话（2026-11-28）=====
    const v2Queue = ref([]);
    const v2Key = ref(0);
    const v2DoneStats = ref(null);
    const v2FavIds = computed(() => favs.value.map((f) => f.id));
    // 复习徽章口径与「复习」页取词完全统一：到期 + 未掌握（isDueForReview）
    const reviewDue = computed(() => {
      void dataVersion.value;
      const p = loadProgress();
      return wordData.value.filter((w) => isDueForReview(p[w.id])).length;
    });

    // 还没学过的词数（进度在 localStorage，非响应式，必须读 dataVersion 建依赖）
    const freshLeft = computed(() => {
      void dataVersion.value;
      const p = loadProgress();
      return wordData.value.filter((w) => !p[w.id]).length;
    });

    // 昨天背了多少新词：用来区分复习空态到底是"昨天没背"还是"昨天的复习完了"
    const yLearned = computed(() => {
      void dataVersion.value;
      return loadDayStats(yesterdayKey()).learned || 0;
    });

    // 空态文案：按 加载中 / 没选书 / 复习 / 今天学完 四种情况区分
    const emptyKind = computed(() => {
      if (loading.value) return 'loading';
      if (!currentList.value) return 'book';
      if (tab.value === 'review') return reviewDue.value ? 'review' : 'done';
      return freshLeft.value ? 'done' : 'book';
    });

    const emptyTitle = computed(() => {
      if (loading.value) return '正在打开词书…';
      if (!currentList.value) return '还没有选词书';
      if (tab.value === 'review') {
        return yLearned.value ? '昨天的词都复习完了' : '今天没有要复习的词';
      }
      return freshLeft.value ? '今天的词已经背完了' : '这本词书的词都背完了';
    });

    const emptyHint = computed(() => {
      if (loading.value) return '';
      if (!currentList.value) return '选一本词书就能开始背';
      if (tab.value === 'review') {
        const p = loadProgress();
        const mastered = wordData.value.filter((w) => p[w.id] && (p[w.id].level || 0) >= MASTERY_LEVEL).length;
        return mastered
          ? `到期的词都复习完了，已掌握 ${mastered} 个词会按间隔继续安排`
          : '还没有到期的复习词，先去背几个新词吧';
      }
      return freshLeft.value
        ? `今日额度已用完，想多背可以直接继续；还剩 ${freshLeft.value} 个新词`
        : '换一本词书可以接着背';
    });

    function yesterdayKey() {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return dateKey(d);
    }

    // 待复习判定（全站唯一口径）：到期 + 未掌握。
    // ⚠️ 不能只看 lastReview===昨天：每次判题都会把 lastReview 刷成今天，
    //    那样昨天的词今天复习后又变成"昨天复习过"，会永远循环；
    //    而且已掌握（level>=4）的词也不该再进复习队列。
    // 与手机端 buildQueues/dueReviewCount 的口径保持一致。
    function isDueForReview(rec) {
      if (!rec) return false;
      const t = today();
      return !!(rec.nextReview && rec.nextReview <= t && (rec.level || 0) < MASTERY_LEVEL);
    }

    function v2BuildQueue(mode) {
      const p = loadProgress();
      if (mode === 'review') {
        return shuffle(wordData.value.filter((w) => isDueForReview(p[w.id])));
      }
      const quota = settings.value.newPerDay === UNLIMITED
        ? Infinity
        : Math.max(0, settings.value.newPerDay - (loadDayStats(today()).learned || 0));
      if (quota <= 0) return [];
      const fresh = wordData.value.filter((w) => !p[w.id]);
      const batch = Number(settings.value.batchSize) || 20;
      // 洗牌后再取，避免每天固定从词书开头取同一批（手机端 buildQueues 也是洗过的）
      return shuffle(fresh).slice(0, Math.min(quota, batch));
    }

    // 还没学过的词（词书顺序）
    function freshWords() {
      const p = loadProgress();
      return wordData.value.filter((w) => !p[w.id]);
    }
    function nextBatch() {
      const batch = Number(settings.value.batchSize) || 20;
      return freshWords().slice(0, batch);
    }

    // 继续学新词：无视当日额度，直接再取一批没学过的词（用户主动要学）
    // 在「复习」页点这个按钮时要先切回「学习」页，否则 mode 还是 review，
    // 背完一轮又会被判定成"没有复习内容"。
    function startV2More() {
      wantMore = true;
      if (tab.value === 'learn') {
        startV2('learn');
      } else {
        tab.value = 'learn';   // 交给 watch(tab) 去重建队列
      }
    }

    function goReviewTab() {
      tab.value = 'review';
    }

    function openPickerForce() {
      pickerOpen.value = true;
    }

    // 「继续学新词」要求跳过当日额度，用一个一次性标记带进 startV2
    let wantMore = false;
    function startV2(mode) {
      const m = mode === 'review' ? 'review' : 'today';
      v2DoneStats.value = null;
      v2Queue.value = wantMore ? nextBatch() : v2BuildQueue(m);
      wantMore = false;
      v2Key.value += 1;
    }

    function onV2Grade({ id, result }) {
      if (!id) return;
      ensureStatsFresh();
      const p = loadProgress();
      const rec = p[id];
      const level = rec ? (rec.level || 0) : 0;
      const correct = rec ? (rec.correctCount || 0) : 0;
      const s = stats.value;
      if (result === 'ok') {
        const first = isFirstLearnOf(rec);
        s.correct = (s.correct || 0) + 1;
        if (first) { s.learned = (s.learned || 0) + 1; bumpLearned(); }
        saveProgress(id, Math.min(level + 1, MASTERY_LEVEL), correct + 1);
        markDayWord(id, 'know');
      } else {
        s.wrong = (s.wrong || 0) + 1;
        saveProgress(id, Math.max(0, level - WRONG_DROP), correct, {
          lapses: ((rec && rec.lapses) || 0) + 1,
        });
        markDayWord(id, 'wrong');
      }
      saveStats(s);
      maybeCheckin();
      bumpData();
    }

    function onV2Done() {
      ensureStatsFresh();
      saveStats(stats.value);
      maybeCheckin();
      bumpData();
    }

    watch(tab, (t) => {
      if (t === 'learn' || t === 'review') startV2(t);
    });
    // ⛔ 监听整份词表引用，不能只听 length：换书后新旧两本恰好一样长时，
    // 旧队列（上一本书的词）会留在卡片上（2026-11-29 换书 bug）。
    watch(wordData, (list) => {
      if (!list || !list.length) return;
      if (tab.value === 'learn' || tab.value === 'review') startV2(tab.value);
    });
    // 首屏：init() 可能在 watch 注册之前就把词库读完了，这时 length 不会再变化，
    // 必须自己补一次构建，否则第一眼是空卡片。
    nextTick(() => {
      if (tab.value === 'learn' || tab.value === 'review') startV2(tab.value);
    });

    /* ══ 31 · 模板暴露面 return ════════════════════════════════
       ⚠️ 这是全文件最要紧的一段：模板用到的每一个标识符都必须列在这里。
          漏一个 = 静默 undefined，构建和 lint 全绿，问题只在界面上出现。
          改完跑：node tools/check-vue-expose.cjs
       ════════════════════════════════════════════════════════════════════════ */

    return {
      vocabNavEl, navSliderStyle, navSliderReady,
      v2Queue, v2Key, v2FavIds, v2DoneStats, startV2, startV2More, goReviewTab, onV2Grade, onV2Done,
      reviewDue, freshLeft, emptyKind, emptyTitle, emptyHint, openPickerForce,
      lists, bookGroups, activeGroup, groupBooks, needPick, legacyHint, setGroup,
      curBook, curInfo, curPct, curAccent, pickerOpen, openPicker, closePicker,
      currentList, currentListName, tab, wordsViewMode, currentFilter, loading,
      // 界面布局（A 专注 / B 进度）：用户自选，默认 B。
      // ⚠️ 这两个必须在 return 里 —— 否则 :class="'layout-' + vocabLayout" 会渲染成
      // layout-undefined（两套布局全失效），@click="setLayout('a')" 直接点不动。
      vocabLayout, setLayout,
      // 右侧点阵的数据源：同样必须暴露，否则 v-for="d in roundDots" 遍历 undefined，
      // 点阵容器渲染出来了但一个点都没有（看起来像一排空隙）。
      roundDots,
      newPerDay, unlimitedDaily, wordData, wordSearch,
      currentWord, curRec, isFlipped, streak, stats, allTrans, defList, hasDetails, isFav,
      learnQueue, reviewQueue, viewTitle,
      roundValue, roundPct, roundTotal, dailyValue, dailyPct, dueReviewCount,
      // 「今天」会话：模板里用到的 stage / 计划条数据源，漏一个就是静默 undefined
      sessionPlan, sessionStage, sessionStarted, sessionReviewTotal, sessionLearnPlanned, skipReview,
      learnedCount, masteredCount, learningCount, newCount, masteredPct, learningPct,
      completeTitle, completeDesc, completeStats, completeReason, completeActions,
      // 结算页重做 + 收藏生词本（2026-10-05）：模板里新增的**每一个**都必须列在这 ——
      // options setup() 写法没有编译期校验，漏一个就是静默 undefined
      // （按钮点不动 / 列表渲染成空 / 图标不显示，构建和 lint 全绿）。
      primaryAction, moreActions, moreOpen, doneOk, todayWordRows, openWordRow,
      favs, favWordRows, favBookCount, toggleFavById, startFavCram,
      toggleFav, toggleWordFav, speak, speakWord, flip, answer, goBack,
      switchView, switchBook, enterLibrary, backToLibraries, wordFilters, wordFilterCount,
      filteredWords, visibleWords, hasMoreWords, loadMoreWords,
      statusOf, libraryInfo, isFavId, formatAllTrans, showWordDetail,
      weekData, weekTotal, avgPerDay, todayVsY, suggestion, heatmapCells,
      masteredArc, learningArc, ringC, daysLeft, remainingWords, accuracy, totalAns, ansRows,
      barHeight, highlightExample, modalOpen, modalWord,
      // 学习量 / 结算页 / 巩固模式 / 设置
      settings, updateSetting, resetSettings, settingMin, settingMax, settingStep,
      mSettingDown, mSettingUp, mSettingDownDisabled, mSettingUpDisabled,
      quotaLeft, cramActive, cramLabel, cramRemaining, nextBatchCount,
      unmasteredPoolSize, wrongPoolSize, roundPendingCount, unrecordedCount, todayPracticedWords,
      redoRound, learnMore, startCram, nextCramBatch, exitCram, markKnown,
      // 手机端（小程序式）分支：漏一个 key 就是静默失效
      isMobile, mView, mGo, mHome, mOpen, mStartToday, mStartReview, mFavCram,
      mCheckedIn, mTodayWord, mSessionTitle, mSettingLabels,
    };
  },
};
</script>