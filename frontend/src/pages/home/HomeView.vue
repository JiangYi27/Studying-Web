<template>
  <div class="home-view" v-if="loaded">
    <!-- ===== Hero：晨光渐变区 ===== -->
    <section class="hm-hero">
      <div class="hm-hero-glow"></div>
      <div class="hm-hero-decor">
        <span class="hm-hero-orb orb-1"></span>
        <span class="hm-hero-orb orb-2"></span>
        <span class="hm-hero-orb orb-3"></span>
        <svg class="ui-svg hm-hero-glyph" aria-hidden="true"><use href="/icons/nav-icons.svg#i-graduation-cap"/></svg>
      </div>
      <div class="hm-hero-content">
        <div class="hm-hero-left">
          <!-- 手机端照小程序：问候行右侧只留「连击 / 等级」两枚小字，
               原来那整行标签（连击/LV/站点）全部省掉，把高度让给下面的卡片 -->
          <div v-if="isMobile" class="hm-greet-row">
            <h2 class="hm-greeting">{{ greeting }}，<span class="hm-greet-name">{{ nick }}</span></h2>
            <!-- 一分钟单词：只有一枚图标，贴在名字右边。
                 ⛔ 不要再给它单独一行 / 加标题文字 —— 那会把欢迎区撑高 70~80px。 -->
            <button
              v-if="wordFlashEnabled"
              class="hm-wf-badge"
              type="button"
              title="一分钟单词"
              aria-label="一分钟单词"
              @click="goWordflash"
            >
              <img src="/image/ui/oneminute.png" alt="" aria-hidden="true" />
            </button>
            <div class="hm-hero-meta">
              <span v-if="streak > 0" class="hm-meta-streak">连击 {{ streak }} 天</span>
              <span class="hm-meta-lv">Lv.{{ level }}</span>
            </div>
          </div>
          <div v-else class="hm-hero-tags">
            <span class="hm-tag-streak" v-if="streak > 0">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-fire"/></svg> {{ streak }} 天连击
            </span>
            <span class="hm-tag-level">LV{{ level }}</span>
            <span class="hm-tag-site">{{ siteStore.site?.name }}</span>
          </div>
          <div v-if="!isMobile" class="hm-greet-line">
            <h2 class="hm-greeting">{{ greeting }}，<span class="hm-greet-name">{{ nick }}</span></h2>
            <!-- 同上：一枚 32px 徽章，挂在名字后面，不占行、不加字 -->
            <button
              v-if="wordFlashEnabled"
              class="hm-wf-badge"
              type="button"
              title="一分钟单词：一个词缀串起一族词，配中文讲解"
              aria-label="一分钟单词"
              @click="goWordflash"
            >
              <img src="/image/ui/oneminute.png" alt="" aria-hidden="true" />
            </button>
          </div>
          <!-- 小程序里点谚语换下一句；桌面端保持原样（点不动） -->
          <p class="hm-quote" :class="{ 'is-tappable': isMobile }" @click="isMobile && nextQuote()">{{ quote }}</p>
          <!-- 两个入口并排同一行：继续学习 + 刮刮乐。
               一分钟单词已收成名字旁的一枚图标（见上），不再占这里的行。 -->
          <div class="hm-action-row">
            <div class="hm-hero-cta" @click="goContinue">
              <div class="hm-cta-info">
                <span class="hm-cta-label">继续学习</span>
                <span class="hm-cta-desc">{{ nextLabel }}</span>
              </div>
              <div class="hm-cta-arrow"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg></div>
            </div>
            <button
              class="hm-scratch-entry"
              :title="scratchSub"
              type="button"
              @click="scratchOpen = true"
            >
              <span class="hm-scratch-ico"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-ticket"/></svg></span>
              <span class="hm-scratch-copy">
                <span class="hm-scratch-title">{{ scratchTitle }}</span>
                <span class="hm-scratch-sub">{{ scratchSub }}</span>
              </span>
            </button>
          </div>
        </div>

        <!-- 中栏：实时时钟 + 倒计时。
             原布局右侧只有「一个圆环 + 一行 X 天距目标」（实际不到 140px），
             撑不住一栏、中间还空出约 400px；现在中栏放这两块，填掉空洞。 -->
        <div v-if="!isMobile" class="hm-hero-mid">
          <div class="hm-clock">
            <div class="hm-clock-time">{{ clockTime }}<span class="hm-clock-sec">{{ clockSec }}</span></div>
            <div class="hm-clock-date">{{ clockDate }}</div>
          </div>
          <template v-if="showCountdown">
            <div class="hm-mid-div"></div>
            <div class="hm-countdown" :class="{ expired: isExpired }">
              <span class="hm-cd-label"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-flag-checkered"/></svg><span class="hm-cd-label-txt">{{ countdownLabel }}</span></span>
              <span class="hm-cd-num">{{ isExpired ? '已过' : daysLeft }}<em class="hm-cd-unit" v-if="!isExpired">天</em></span>
              <span class="hm-cd-text" v-if="countdownSub">{{ countdownSub }}</span>
            </div>
          </template>
        </div>

        <div v-if="!isMobile" class="hm-hero-right">
          <div class="hm-ring-big">
            <svg viewBox="0 0 120 120" class="hm-ring-svg">
              <circle cx="60" cy="60" r="52" class="hm-ring-track"/>
              <circle cx="60" cy="60" r="52" class="hm-ring-prog" :style="{ 'stroke-dashoffset': ringDash }"/>
            </svg>
            <div class="hm-ring-center">
              <span class="hm-ring-num">{{ todayMinutes }}</span>
              <span class="hm-ring-unit">分钟</span>
              <span class="hm-ring-goal">目标 {{ goalMinutes }}</span>
            </div>
          </div>
          <div class="hm-ring-label">今日学习</div>
        </div>
      </div>

      <!-- 底部数据条：从 hero 外的独立通栏收进 hero 内部。
           原先是 .hm-strip 一条独立通栏，信息"分家"是 hero 显空的原因之一。 -->
      <div v-if="!isMobile" class="hm-b-strip">
        <div class="hm-b-item">
          <span class="hm-b-num">{{ done }}<em>/{{ total }}</em></span>
          <span class="hm-b-lbl">已学小节</span>
        </div>
        <div class="hm-b-item">
          <span class="hm-b-num">{{ pct }}<em>%</em></span>
          <span class="hm-b-lbl">完成率</span>
          <span class="hm-b-bar"><span :style="{ width: pct + '%' }"></span></span>
        </div>
        <div class="hm-b-item">
          <span class="hm-b-num" :class="{ met: todayMet }">{{ todayPct }}<em>%</em></span>
          <span class="hm-b-lbl">今日达成</span>
          <span class="hm-b-bar"><span :class="{ met: todayMet }" :style="{ width: todayPct + '%' }"></span></span>
        </div>
        <div class="hm-b-item">
          <span class="hm-b-num">{{ fmtTime(totalStudyTime) }}</span>
          <span class="hm-b-lbl">累计时长</span>
        </div>
      </div>
    </section>

    <!-- ===== 手机端统计区：从欢迎区里拆出来，单独一张卡 =====
         照小程序 .strip：一行 4 格、竖线分隔。四格是四件不同的事
         （已学小节 / 距目标 / 累计时长 / 今日分钟）；没有目标日时第二格回落到完成率。 -->
    <section v-if="isMobile" class="hm-stats-card">
      <div class="hm-stats-item">
        <span class="hm-stats-num">{{ done }}<em>/{{ total }}</em></span>
        <span class="hm-stats-bar"><span :style="{ width: pct + '%' }"></span></span>
        <span class="hm-stats-lbl">已学小节</span>
      </div>
      <span class="hm-stats-div"></span>
      <div class="hm-stats-item">
        <template v-if="showCountdown">
          <span class="hm-stats-num">{{ isExpired ? '已过' : daysLeft }}<em v-if="!isExpired">天</em></span>
          <span class="hm-stats-bar is-ph" aria-hidden="true"></span>
          <span class="hm-stats-lbl">{{ countdownLabel }}</span>
        </template>
        <template v-else>
          <span class="hm-stats-num">{{ pct }}<em>%</em></span>
          <span class="hm-stats-bar is-ph" aria-hidden="true"></span>
          <span class="hm-stats-lbl">完成率</span>
        </template>
      </div>
      <span class="hm-stats-div"></span>
      <div class="hm-stats-item">
        <span class="hm-stats-num">{{ fmtTime(totalStudyTime) }}</span>
        <span class="hm-stats-bar is-ph" aria-hidden="true"></span>
        <span class="hm-stats-lbl">累计时长</span>
      </div>
      <span class="hm-stats-div"></span>
      <div class="hm-stats-item">
        <span class="hm-stats-num">{{ todayMinutes }}<em>/{{ goalMinutes }}</em></span>
        <span class="hm-stats-bar is-ph" aria-hidden="true"></span>
        <span class="hm-stats-lbl">今日分钟</span>
      </div>
    </section>

    <!-- ===== 主内容区：左（日历） + 右（快捷 + 轨迹） ===== -->
    <section class="hm-main">
      <!-- 左栏：签到日历 -->
      <div class="hm-main-left">
        <div class="hm-card hm-signin-card" :class="{ 'fx-on': !!signinFx }" @click.self="closeCalPop">
          <div class="hm-card-head">
            <div class="hm-card-head-main">
              <h3><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-calendar-check"/></svg> 打卡签到</h3>
              <p class="hm-cal-sub">{{ calYear }}年{{ calMonth + 1 }}月 · 本月已打卡 {{ monthStat.hit }} 天</p>
            </div>
            <div v-if="!isMobile" class="hm-cal-nav">
              <button type="button" @click="calShiftMonth(-1)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-left"/></svg></button>
              <span>{{ calYear }}.{{ calMonth + 1 }}</span>
              <button type="button" @click="calShiftMonth(1)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></button>
              <button v-if="!isCurMonth" type="button" class="hm-cal-today-btn" @click="calGoToday">今天</button>
            </div>
            <!-- 手机：「本周 / 整月」切换（小程序同款：默认只看本周，省掉两百多像素） -->
            <button
              v-if="isMobile" type="button" class="hm-cal-more"
              @click="weekExpanded = !weekExpanded"
            >{{ weekExpanded ? '只看本周' : '看整月' }}</button>
          </div>
          <div class="hm-cal-grid" :class="{ 'is-week': isMobile && !weekExpanded }">
            <span class="hm-cal-wd" v-for="w in CAL_WEEK_DAYS" :key="w">{{ w }}</span>
            <button
              v-for="(c, i) in displayCells" :key="i" type="button"
              class="hm-cal-day"
              :class="[
                c.cls,
                c.checkable ? 'checkable' : '',
                c.weekend ? 'weekend' : '',
                c.isSun ? 'is-sun' : '',
                c.isSat ? 'is-sat' : '',
                c.event ? 'has-ev' : '',
                c.event && c.event.type === 'exam' ? 'is-exam' : '',
                c.isTarget ? 'is-target' : '',
                c.evCls,
              ]"
              :disabled="!c.checkable && !c.event && !c.isTarget" :title="c.title"
              @click="c.checkable ? doSignin(c.dateKey) : onDayClick(c, $event)"
            >
              <span v-if="c.checked" class="hm-cal-check" aria-hidden="true">✓</span>
              <span class="hm-cal-dnum">{{ c.dayNum }}</span>
              <!-- 手机周视图：事件压成色点，省高度；整月/桌面显示事件名 -->
              <span v-if="c.evName && !(isMobile && !weekExpanded)" class="hm-cal-ev">{{ c.evName }}</span>
              <span v-else-if="c.evName" class="hm-cal-ev-dot" aria-hidden="true"></span>
            </button>
          </div>
          <!-- 事件气泡：点节日/考试/目标格弹出，再点同一格或点卡片空白处关闭 -->
          <div
            v-if="calPop"
            class="hm-cal-pop"
            :class="[calPop.event ? evTypeCls(calPop.event) : 'ev-gold', calPop.down ? 'down' : '']"
            :style="{ left: calPop.x + 'px', top: calPop.y + 'px' }"
            @click.stop
          >
            <p class="pop-title">{{ calPop.event ? calPop.event.full : '我的目标日' }}</p>
            <p class="pop-meta">
              {{ calPop.dateKey }}
              <template v-if="calPop.event"> · {{ typeLabel(calPop.event.type) }}<template v-if="calPop.event.span"> · {{ calPop.event.span }}</template></template>
            </p>
            <p v-if="calPop.event && calPop.event.type === 'exam'" class="pop-meta">距今 {{ ymdDays(calPop.event.ymd) }} 天</p>
          </div>
          <!-- 底部信息条：本月进度 + 下个考试 + 图例 -->
          <div class="hm-cal-foot">
            <div class="hm-cal-prog">
              <div class="hm-cal-prog-bar"><i :style="{ width: monthStat.pct + '%' }"></i></div>
              <span class="hm-cal-prog-txt">{{ monthStat.hit }}/{{ monthStat.total }} 天</span>
            </div>
            <div class="hm-cal-foot-right">
              <span
                v-if="nextExam"
                class="hm-cal-next"
                :class="nextExam ? evTypeCls(nextExam) : 'muted'"
                :title="nextExam.full"
              >
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-graduation-cap"/></svg>
                {{ nextExam.name }} · 还有 {{ nextExamDays }} 天
              </span>
              <span v-else class="hm-cal-next muted">暂无近期考试</span>
            </div>
            <div class="hm-cal-legend">
              <span><i class="lg-dot lg-check"></i>已打卡</span>
              <span><i class="lg-dot lg-fest"></i>节日</span>
              <span><i class="lg-dot lg-exam"></i>考试</span>
              <span><i class="lg-dot lg-term"></i>节气</span>
            </div>
          </div>
          <button class="hm-signin-btn" :class="{ signed: todaySigned }" :disabled="todaySigned" @click="doSignin(todayKey)">
            <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(todaySigned ? 'check' : 'right-to-bracket')"/></svg>
            {{ todaySigned ? '今日已打卡' : '立即签到' }}
          </button>

          <!-- 签到特效层：只在「本次签到成功」后存在，播完由 JS 清空。
               粒子从卡片中心炸开（.hm-signin-fx 是 0×0 的锚点，靠 --a/--d 定位），
               卡片没有 overflow:hidden，所以粒子能飞出去一点。 -->
          <template v-if="signinFx">
            <!-- 罩在整张卡上的柔光：给"这一刻"一个舞台，而不是只有几个小点在飞 -->
            <span class="hm-signin-glow" :class="'tone-' + signinFx.tone" aria-hidden="true"></span>
            <div class="hm-signin-fx" :class="{ 'fx-big': signinFx.big }" aria-hidden="true">
              <span class="hm-fx-ring" :class="{ big: signinFx.big }"></span>
              <span
                v-for="(p, i) in signinFx.particles" :key="i"
                class="hm-fx-p" :class="p.shape"
                :style="{
                  '--dx': p.dx + 'px', '--dy': p.dy + 'px',
                  '--dx2': p.dx2 + 'px', '--dy2': p.dy2 + 'px',
                  '--s': p.s + 'px', '--sp': p.sp + 'deg', '--sp2': p.sp2 + 'deg',
                  '--dl': p.dl + 's', '--dur': p.dur + 's', '--c': p.c,
                }"
              ></span>
            </div>
            <!-- 里程碑浮层：徽章 + 三段式（小标签 / 大数字 / 一句提示）。
                 大数字当主角 —— 上一版把"连续 7 天 · 一周"整句塞进一行粗体，
                 三者视觉重量一样，所以看着平。 -->
            <div class="hm-signin-toast" :class="[signinFx.big ? 'fx-big' : 'fx-small', 'tone-' + signinFx.tone]">
              <span class="hm-fx-badge"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(signinFx.icon)"/></svg></span>
              <span class="hm-fx-body">
                <em class="hm-fx-kicker">{{ signinFx.kicker }}</em>
                <strong class="hm-fx-num">{{ signinFx.n }}<small>天</small></strong>
                <em class="hm-fx-desc">{{ signinFx.desc }}</em>
              </span>
            </div>
          </template>
        </div>
      </div>

      <!-- 右栏：快捷入口 + 学习轨迹 -->
      <div class="hm-main-right">
        <div class="hm-card hm-quick-card">
          <div class="hm-card-head">
            <h3><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-grid-2"/></svg> 快捷入口</h3>
          </div>
          <div class="hm-quick-list" :class="{ 'is-mobile': isMobile }">
            <template v-for="(l, i) in quickLinks" :key="l.key">
              <a
                v-if="l.external"
                class="hm-quick-chip"
                :href="l.href"
                :style="{ '--qc': quickColors[i % quickColors.length] }"
              >
                <span class="hm-quick-icon"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(l.icon)"/></svg></span>
                <span class="hm-quick-label">{{ l.label }}</span>
              </a>
              <router-link
                v-else
                class="hm-quick-chip"
                :to="l.href"
                :style="{ '--qc': quickColors[i % quickColors.length] }"
              >
                <!-- 统一形态：SVG 图标 + 文字（2026-12-10 手机端也从成品贴图换成这套） -->
                <span class="hm-quick-icon"><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(l.icon)"/></svg></span>
                <span class="hm-quick-label">{{ l.label }}</span>
              </router-link>
            </template>
          </div>
        </div>
        <div class="hm-card hm-trail-card">
          <div class="hm-card-head">
            <h3><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-timeline"/></svg> 学习轨迹</h3>
            <span class="hm-card-sub" v-if="trail.length">最近 {{ trail.length }} 节</span>
          </div>
          <div v-if="trail.length" class="hm-trail">
            <div v-for="(t, i) in trail" :key="t.secId" class="hm-trail-item">
              <div class="hm-trail-dot" :class="{ first: i === 0 }"></div>
              <div class="hm-trail-body">
                <span class="hm-trail-chapter">{{ t.chTitle }}</span>
                <span class="hm-trail-section">{{ t.secTitle }}</span>
              </div>
              <span v-if="t.date" class="hm-trail-date">{{ t.date.slice(5) }}</span>
            </div>
          </div>
          <div v-else class="hm-trail-empty">
            <span class="hm-empty-ico"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-compass"/></svg></span>
            <p>还没有学习记录</p>
            <router-link class="hm-go-link" :to="courseEntry">去开始第一课 <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></router-link>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 底部：趋势 + 任务并排 ===== -->
    <section class="hm-bottom">
      <div class="hm-card hm-trend-card">
        <div class="hm-card-head">
          <h3><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chart-column"/></svg> 本周趋势</h3>
          <div class="hm-card-head-right">
            <span class="hm-card-sub">近 7 天</span>
            <router-link class="hm-go-link" to="/dashboard">完整分析 <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></router-link>
          </div>
        </div>
        <div class="hm-trend-chart" :class="{ empty: trendEmpty }">
          <div
            v-for="(c, i) in miniTrend" :key="i"
            class="hm-trend-col" :class="{ today: c.today }"
            :title="c.key + ' · ' + (c.minutes ? fmtTime(c.minutes) : '无记录')"
          >
            <div class="hm-trend-bar-wrap">
              <div class="hm-trend-bar" :class="{ zero: !c.minutes }" :style="{ height: (c.minutes ? Math.max(8, (c.minutes / trendMax) * 100) : 3) + '%' }">
                <span v-if="c.minutes" class="hm-trend-val">{{ fmtTime(c.minutes) }}</span>
              </div>
            </div>
            <span class="hm-trend-label">{{ c.label }}</span>
          </div>
          <p v-if="trendEmpty" class="hm-trend-empty-hint">近 7 天还没有学习记录</p>
        </div>
      </div>

      <div class="hm-card hm-tasks-card">
        <div class="hm-card-head">
          <h3><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-check"/></svg> 备考计划</h3>
        </div>
        <div class="hm-tasks-empty">
          <span class="hm-empty-ico"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-mug-hot"/></svg></span>
          <p>安排每日备考任务、考试倒计时与学习航线</p>
          <a class="hm-go-link" href="/tasks.html">打开任务清单 <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg></a>
        </div>
      </div>
    </section>

    <ScratchModal
      :open="scratchOpen"
      :initial="scratchState"
      @close="scratchOpen = false"
      @drawn="onScratchDrawn"
    />
  </div>

  <div v-else class="hm-loading">
    <div class="hm-skeleton">
      <div class="hm-sk-hero sk-shimmer"></div>
      <div class="hm-sk-strip sk-shimmer"></div>
      <div class="hm-sk-main"><div class="sk-shimmer"></div><div class="sk-shimmer"></div></div>
      <div class="hm-sk-bottom"><div class="sk-shimmer"></div><div class="sk-shimmer"></div></div>
    </div>
  </div>
</template>

<script>
import { iconHref } from '@/lib/uiIcon';
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import http from '@/api/http';
import { useSiteStore } from '@/stores/siteStore';
import { useUserStore } from '@/stores/userStore';
import { useExp } from '@/hud/exp';
import ScratchModal from '@/components/ScratchModal.vue';
import { pathForSection } from '@/data/courseModules';
import { useCourseEntry, useResumeLatest, guessSection, adoptServerResume } from '@/lib/courseResume';
// 一分钟单词暂时下架：一个开关管住首页与「我的」两个入口，恢复时改 wordflash-entry.js 即可
import { WORD_FLASH_ENTRY_ENABLED } from '@/config/wordflashEntry';
import { evTypeCls, mainEventOf, nextExamFrom, typeLabel } from '@/data/calendarEvents';
import './home.css';

const wordFlashEnabled = WORD_FLASH_ENTRY_ENABLED;

const QUOTES = [
  '千里之行，始于足下。',
  '不积跬步，无以至千里。',
  '工欲善其事，必先利其器。',
  '学而不思则罔，思而不学则殆。',
  '今天的努力，是明天的底气。',
  '把简单的事做好，就不简单。',
];

// 快捷入口：从当前站点「已启用的功能」动态生成，避免死链，且顺序/图标与侧边栏一致
// 快捷入口白名单 —— **桌面保持原样，只有手机精简**（小江同学只让改手机端）。
// 手机端照小程序 pages/home 的原则：
// 「只留 tabBar 之外的功能 —— 课程/刷题/任务在底部已经有一级入口，再在首页放一遍是重复」。
// 桌面左侧边栏没有这些重复问题，11 个入口照旧。
const QUICK_KEYS_DESKTOP = ['course', 'tasks', 'dashboard', 'extension', 'vocabulary', 'ai_qa', 'ranking', 'badges'];
// 手机端 6 项 = 3 列 × 2 行。
// 刻意不含 ai_qa（小江同学不要首页放 AI 答疑），也不含 course/practice/tasks（底部 tab 已有一级入口）。
// 2026-11-30：小江同学「刷题功能暂时不要了」—— exam（真题实训）、wrongbook（错题本）从手机端撤掉，
// 剩下 6 项排 3 列，比 4 列剩两格吊在第二行整齐。
const QUICK_KEYS_MOBILE = ['dashboard', 'extension', 'vocabulary', 'mindmap', 'ranking', 'badges'];
// 2026-12-10：手机端快捷入口从「小程序成品贴图」换成 SVG 图标 + 文字（与桌面同形态），
// QUICK_IMAGES 已删除；public/image/quick/ 的 8 张 PNG 不再被引用。
// 站点 features 是「侧栏显隐」开关，不是「页面存不存在」：这些页面在路由里都在。
const QUICK_FALLBACK = {
  dashboard: { label: '学习记录', page: '/dashboard.html', icon: 'chart-column' },
  extension: { label: '拓展知识', page: '/extension.html', icon: 'layer-group' },
  vocabulary: { label: '背单词', page: '/vocabulary.html', icon: 'chalkboard-user' },
  mindmap: { label: '思维导图', page: '/mindmap.html', icon: 'diagram-project', external: true },
  ranking: { label: '排行榜', page: '/ranking.html', icon: 'ranking-star' },
  badges: { label: '我的成就', page: '/badges.html', icon: 'medal' },
};
const QUICK_COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#6366f1'];

const CAL_WEEK_DAYS = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * 连续签到的里程碑分级 —— **从大到小排列**，匹配时取第一个 `n >= at`。
 *
 * 设计约束（改文案/加档位前先看）：
 * - `tone` 决定粒子配色，`count` 决定粒子数量 —— **越大越隆重，但别无限加**，
 *   粒子是纯 DOM 节点，60 个已经是观感上限（再多就是一团糊）。
 * - `big: true` 的档位会走「大浮层」样式（金底 + 图标弹转），只有真正稀有的天数配得上。
 * - 文案控制在 **标题 ≤14 字 / 说明 ≤22 字**，浮层是 `white-space: nowrap`，
 *   超了会横向撑出卡片。
 * - ⚠️ `at` 之间别挨太近（比如 21/28/35 都设），否则每周都在放礼花，很快就腻。
 */
const STREAK_TIERS = [
  {
    at: 365, key: 'year', icon: 'crown', tone: 'gold', count: 60, big: true,
    kicker: '一整年', desc: '三百多天不间断，这已经是习惯本身。',
  },
  {
    at: 100, key: 'hundred', icon: 'gem', tone: 'gold', count: 48, big: true,
    kicker: '百日坚持', desc: '一百天，做到的人不多。',
  },
  {
    at: 30, key: 'month', icon: 'star', tone: 'gold', count: 40, big: true,
    kicker: '满月成就', desc: '整整一个月，节奏稳住了。',
  },
  {
    at: 14, key: 'fortnight', icon: 'medal', tone: 'violet', count: 30, big: true,
    kicker: '两周不间断', desc: '两周了，继续走。',
  },
  {
    at: 7, key: 'week', icon: 'medal', tone: 'violet', count: 26, big: true,
    kicker: '一周不间断', desc: '第一个里程碑达成。',
  },
  {
    at: 2, key: 'rise', icon: 'fire', tone: 'amber', count: 14, big: false,
    kicker: '连续签到', desc: '别断，明天见。',
  },
  {
    at: 1, key: 'start', icon: 'seedling', tone: 'amber', count: 10, big: false,
    kicker: '今天开始啦', desc: '明天再来就是连续 2 天。',
  },
];

/** 粒子配色（按 tone 取一组，循环使用） */
const FX_TONES = {
  gold: ['#fbbf24', '#f59e0b', '#f97316', '#fcd34d'],
  violet: ['#a78bfa', '#8b5cf6', '#fbbf24', '#60a5fa'],
  amber: ['#fbbf24', '#f59e0b', '#fde68a'],
};

/**
 * 生成一次庆祝的粒子参数。
 *
 * 为什么参数在 JS 算、CSS 只消费变量：每个粒子的方向/距离/自转都不同，
 * 写进 CSS 就是几十条 nth-child；而且加档位只改这里。
 *
 * 三个细节是"看着像礼花"而不是"一堆小方块"的关键（2026-10-08 重做过一轮）：
 * 1. **形状要有变化**：细长彩带（会翻转，最像礼花）/ 圆点 / 菱形，循环分配。
 * 2. **角度均分一圈再抖动**：纯随机会出现明显的缝隙或挤成一坨。
 * 3. **末段要下坠**：直线飞出去像"炸开"，加一点向下位移才有"飘落"的手感。
 */
const FX_SHAPES = ['ribbon', 'dot', 'diamond'];

function makeSigninParticles(count, tone) {
  const palette = FX_TONES[tone] || FX_TONES.amber;
  return Array.from({ length: count }, (_, i) => {
    const ang = ((i / count) * 360 + (Math.random() * 18 - 9)) * (Math.PI / 180);
    const dist = 62 + Math.random() * 88;
    const spin = 200 + Math.random() * 420;
    return {
      shape: FX_SHAPES[i % FX_SHAPES.length],
      dx: (Math.cos(ang) * dist).toFixed(0),
      dy: (Math.sin(ang) * dist).toFixed(0),
      dx2: (Math.cos(ang) * dist * 1.12).toFixed(0),
      dy2: (Math.sin(ang) * dist * 1.12 + 30).toFixed(0),
      s: (5 + Math.random() * 6).toFixed(1),
      sp: (spin * 0.4).toFixed(0),
      sp2: spin.toFixed(0),
      dl: (Math.random() * 0.15).toFixed(2),
      dur: (0.95 + Math.random() * 0.45).toFixed(2),
      c: palette[i % palette.length],
    };
  });
}

function getLocalDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 按学习记录逐日回溯计算当前连击。
 * 以 studyRecords 为唯一事实源：断签、历史脏数据都不会让顶栏显示虚高的「连击」。
 * 今天还没记录时从昨天开始数（今天未打卡不算断），昨天也没有则连击为 0。
 */
function calcStreakFromRecords(records, todayKey) {
  const rec = records || {};
  const has = (k) => (rec[k] || 0) > 0;
  const parts = String(todayKey).split('-').map(Number);
  const cursor = new Date(parts[0], parts[1] - 1, parts[2]);
  if (!has(todayKey)) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (has(getLocalDateKey(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}

export default {
  name: 'HomeView',
  components: { ScratchModal },
  setup() {
    const siteStore = useSiteStore();
    const userStore = useUserStore();
    const router = useRouter();
    const expHud = useExp();

    const loaded = ref(false);
    const scratchOpen = ref(false);
    // 刮刮乐今日状态由服务端判定：一天一次、经验真实入账
    const scratchState = ref({ used: false, prize: null, full: false });
    const scratchTitle = computed(() => (scratchState.value.used ? '今日已刮' : '幸运刮刮乐'));
    const scratchSub = computed(() => {
      if (scratchState.value.used) return '明天再来';
      if (scratchState.value.full) return '今日经验已满';
      return '每日一次 · 赢经验与称号';
    });
    function onScratchDrawn(payload) {
      if (!payload) return;
      if (payload.exp) {
        expHud.applyExpInfo(payload.exp);
        if (payload.exp.expGained > 0) expHud.showGain(payload.exp.expGained, '幸运刮刮乐');
        // 首页自己的统计也跟着走，避免切换视图时等级回退
        userData.value.level = payload.exp.level;
        userData.value.exp = payload.exp.exp;
        userData.value.totalExp = payload.exp.totalExp;
      }
      if (payload.used) {
        scratchState.value = { used: true, prize: payload.prize || null, full: false };
      }
    }
    const chapters = ref([]);
    const userData = ref({});
    const quoteIdx = ref(0);

    // ---------- 签到日历 ----------
    const calCursor = ref(new Date());
    const calYear = computed(() => calCursor.value.getFullYear());
    const calMonth = computed(() => calCursor.value.getMonth());
    const todayKey = computed(() => getLocalDateKey(new Date()));
    const todaySigned = computed(() =>
      (userData.value.studyRecords && (userData.value.studyRecords[todayKey.value] || 0) > 0) || false,
    );
    function calShiftMonth(delta) {
      calCursor.value = new Date(calCursor.value.getFullYear(), calCursor.value.getMonth() + delta, 1);
    }
    /** 回到本月（头部「今天」按钮） */
    function calGoToday() {
      calCursor.value = new Date();
    }
    const isCurMonth = computed(() => {
      const n = new Date();
      return calYear.value === n.getFullYear() && calMonth.value === n.getMonth();
    });
    /**
     * 合成一个日历格：打卡状态 + 特殊日期（节日/考试/用户目标日）。
     * 事件名优先级：用户目标日 > 考试 > 节日 > 节气（mainEventOf 内已按 type 排序，
     * 目标日在下面单独覆盖名字，但考试色条仍然保留——考研当天设为目标时两个信息都要）。
     */
    function buildCalCell(d, dateKey, rec, mode) {
      const checked = (rec[dateKey] || 0) > 0;
      const isToday = dateKey === todayKey.value;
      const isFuture = dateKey > todayKey.value;
      const isTarget = !!targetDate.value && dateKey === targetDate.value;
      const ev = mainEventOf(dateKey);
      let cls = checked ? 'checked-in' : 'blank';
      if (isToday) cls += ' today';
      if (isFuture) cls += ' future';
      if (mode === 'other') cls = 'other';
      const wd = d.getDay();
      const weekend = wd === 0 || wd === 6;
      // 格内事件名：目标日没有其它事件时显示「目标」，有考试/节日时显示事件名（更有信息量）
      // 今天没有事件时补一个「今天」小字，和真日历的锚点感一致
      let evName = '';
      if (mode !== 'other') {
        if (ev) evName = ev.name;
        else if (isTarget) evName = '目标';
        else if (isToday) evName = '今天';
      }
      return {
        dayNum: d.getDate(),
        dateKey,
        cls,
        checked,
        weekend,
        isSun: wd === 0,
        isSat: wd === 6,
        isTarget,
        event: mode === 'other' ? null : ev,
        evName,
        evCls: evTypeCls(ev) || (isTarget ? 'ev-gold' : ''),
        checkable: isToday && !checked && mode !== 'other',
        title: [dateKey, checked ? '已学习' : isToday ? '点击签到' : '', ev ? ev.full : '', isTarget ? '我的目标日' : '']
          .filter(Boolean).join(' · '),
      };
    }
    const calCells = computed(() => {
      const y = calYear.value, m = calMonth.value;
      const rec = userData.value.studyRecords || {};
      const yKey = String(y), mKey = String(m + 1).padStart(2, '0');
      const firstDay = new Date(y, m, 1).getDay();
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const prevDays = new Date(y, m, 0).getDate();
      const cells = [];
      const pad = (n) => String(n).padStart(2, '0');
      for (let i = firstDay - 1; i >= 0; i--) {
        const d = new Date(y, m - 1, prevDays - i);
        cells.push(buildCalCell(d, getLocalDateKey(d), rec, 'other'));
      }
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(y, m, day);
        cells.push(buildCalCell(d, `${yKey}-${mKey}-${pad(day)}`, rec, 'month'));
      }
      const total = firstDay + daysInMonth;
      const remain = Math.ceil(total / 7) * 7 - total;
      for (let day = 1; day <= remain; day++) {
        const d = new Date(y, m + 1, day);
        cells.push(buildCalCell(d, getLocalDateKey(d), rec, 'other'));
      }
      return cells;
    });
    /** 本月打卡进度（底部信息条用） */
    const monthStat = computed(() => {
      const y = calYear.value, m = calMonth.value;
      const rec = userData.value.studyRecords || {};
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const pad = (n) => String(n).padStart(2, '0');
      let hit = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        if ((rec[`${y}-${String(m + 1).padStart(2, '0')}-${pad(day)}`] || 0) > 0) hit++;
      }
      return { hit, total: daysInMonth, pct: Math.round((hit / daysInMonth) * 100) };
    });
    /** 某个 ymd 距今天数（气泡里给「距今 N 天」用，和 nextExamDays 同一算法） */
    function ymdDays(ymd) {
      const a = String(ymd).split('-').map(Number);
      if (a.length !== 3 || a.some(Number.isNaN)) return 0;
      const t = Date.UTC(a[0], a[1] - 1, a[2]);
      const n = new Date();
      const todayU = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
      return Math.max(0, Math.round((t - todayU) / 86400000));
    }
    /** 底部「下个考试」胶囊 */
    const nextExam = computed(() => nextExamFrom(todayKey.value));
    const nextExamDays = computed(() => {
      const e = nextExam.value;
      if (!e) return 0;
      const a = e.ymd.split('-').map(Number);
      const t = Date.UTC(a[0], a[1] - 1, a[2]);
      const n = new Date();
      const todayU = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
      return Math.max(0, Math.round((t - todayU) / 86400000));
    });
    /** 点节日/考试/目标格弹出的气泡（再点一次或点普通格/卡片空白处关闭） */
    const calPop = ref(null);
    function onDayClick(cell, e) {
      if (!cell.event && !cell.isTarget) { calPop.value = null; return; }
      if (calPop.value && calPop.value.dateKey === cell.dateKey) { calPop.value = null; return; }
      const card = e.currentTarget.closest('.hm-signin-card');
      if (!card) return;
      const cr = card.getBoundingClientRect();
      const br = e.currentTarget.getBoundingClientRect();
      // 首行格子往上弹会顶出卡片压住头部 → 近顶时改为向下弹
      const topOffset = br.top - cr.top;
      const down = topOffset < 200;
      calPop.value = {
        dateKey: cell.dateKey,
        event: cell.event,
        isTarget: cell.isTarget,
        down,
        x: Math.min(Math.max(6, br.left - cr.left + br.width / 2 - 92), cr.width - 190),
        y: down ? br.bottom - cr.top + 6 : Math.max(8, topOffset - 8),
      };
    }
    function closeCalPop() { calPop.value = null; }
    /**
     * 手机端：本周 7 天（照小程序「默认只显示本周，要看整月再展开」——省约 200px）。
     * ⚠️ cls 必须与 calCells 同一套（checked-in / blank / today / future），
     *    否则周视图和月视图的点亮样式会对不上。
     */
    // 手机骨架用 700px：竖屏平板（768/810/820）走桌面 hero 三栏 + 数据条，
    // 不再降级成手机单栏；外壳（侧栏抽屉/底 tab）仍由 AppShell 的 900px 断点管。
    const MOBILE_HERO_BREAKPOINT = 700;
    const isMobile = ref(typeof window !== 'undefined' && window.innerWidth <= MOBILE_HERO_BREAKPOINT);
    function syncMobile() { isMobile.value = window.innerWidth <= MOBILE_HERO_BREAKPOINT; }
    const weekExpanded = ref(false);
    const weekCells = computed(() => {
      const rec = userData.value.studyRecords || {};
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
      const out = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        out.push(buildCalCell(d, getLocalDateKey(d), rec, 'week'));
      }
      return out;
    });
    /** 日历实际渲染哪一组格子：手机默认本周，展开后整月；桌面永远整月 */
    const displayCells = computed(() => (isMobile.value && !weekExpanded.value ? weekCells.value : calCells.value));

    // ---------- 签到动效 ----------
    // 只在**本次点击签到成功**后存在（默认 null）。它同时是三个动画的门控：
    //   ① 按钮弹跳  ② 今天那格点亮  ③ 粒子 + 里程碑浮层
    // ⚠️ 动画不能直接挂在 `.signed` / `.checked-in` 上 —— 那是**持久状态**，
    //    每次进首页都会重播一遍动画（看着像"又签到了一次"）。
    //    必须由这个「本次才为真」的 ref 来触发，播完自动清空。
    const signinFx = ref(null);
    let signinFxTimer = null;

    function triggerSigninFx(n) {
      const tier = STREAK_TIERS.find((t) => n >= t.at) || STREAK_TIERS[STREAK_TIERS.length - 1];
      signinFx.value = {
        key: tier.key,
        n,
        big: !!tier.big,
        tone: tier.tone,
        icon: tier.icon,
        kicker: tier.kicker,
        desc: tier.desc,
        particles: makeSigninParticles(tier.count, tier.tone),
      };
      // 时长要和 CSS 里 fxToast 的**总**时长一致（1.85s + 0.35s 延迟 = 2.2s），
      // 否则会出现"浮层还在、state 已清"，或者反过来留一个空白壳子。
      clearTimeout(signinFxTimer);
      signinFxTimer = setTimeout(() => { signinFx.value = null; }, 2200);
    }

    async function doSignin(dateKey) {
      const today = todayKey.value;
      if (dateKey !== today) return;
      const rec = { ...(userData.value.studyRecords || {}) };
      if ((rec[dateKey] || 0) > 0) return;
      rec[dateKey] = Math.max(1, rec[dateKey] || 1);
      userData.value.studyRecords = rec;
      if (userData.value.lastStudyDate !== today) {
        userData.value.totalDays = (userData.value.totalDays || 0) + 1;
        userData.value.lastStudyDate = today;
      }
      // 连击按真实记录重算（与日历格子同一口径），不沿用可能虚高的历史字段
      userData.value.streak = calcStreakFromRecords(rec, today);
      // 动效在这里触发 —— 放在**本地状态更新之后、网络请求之前**：
      // 点击反馈必须是立刻的，等服务端往返再放动画会有明显的迟钝感。
      // 传 streak 的**新值**（连续与否上面已经算完了）。
      triggerSigninFx(userData.value.streak || 1);
      try {
        // 只提交签到改动的字段：userData.value 是「页面打开那一刻」的快照，里面带着旧的
        // badges / wrongbook / tasks，整份写回会把小程序端刚产生的数据抹掉。
        // 下面这几个字段都在服务端 mergeStudyStats 的保护范围内，逐键取大值，不会丢。
        const ud = userData.value;
        const r = await http('/api/user-data', {
          method: 'POST',
          body: {
            studyRecords: ud.studyRecords,
            streak: ud.streak,
            totalDays: ud.totalDays,
            lastStudyDate: ud.lastStudyDate,
          },
        });
        // 每日首次学习经验（服务端发放，含打卡加成）：同步顶栏 + 浮条
        if (r && r.exp) {
          expHud.applyExpInfo(r.exp);
          if (r.exp.expGained > 0) expHud.showGain(r.exp.expGained, '每日签到');
        }
      } catch (_) {}
    }

    // ---------- 用户 ----------
    const nick = computed(() => userStore.username || '同学');
    const level = computed(() => userData.value.level || 0);
    const streak = computed(() =>
      calcStreakFromRecords(userData.value.studyRecords, todayKey.value),
    );
    const dailyGoal = computed(() => userData.value.dailyGoal || 1);

    // ---------- 实时时钟 ----------
    // ⚠️ 用 now 这一个 reactive 驱动全部显示，而不是各算各的：
    // 零点是"跨天"的分界，若日期和时刻分别取 new Date()，切页面/长时间挂机后
    // 可能出现"日期已翻到明天、时刻还是昨天"的错位。单一数据源杜绝这个。
    const now = ref(new Date());
    let clockTimer = null;
    // 问候语跟时钟走（跨天时"早上好"要跟着变）
    const greeting = computed(() => {
      const h = now.value.getHours();
      if (h < 6) return '夜深了';
      if (h < 12) return '早安';
      if (h < 14) return '午安';
      if (h < 18) return '下午好';
      if (h < 22) return '晚上好';
      return '夜深了';
    });
    const quote = computed(() => QUOTES[quoteIdx.value % QUOTES.length]);
    function nextQuote() { quoteIdx.value = (quoteIdx.value + 1) % QUOTES.length; }

    // ---------- 倒计时（用户可自定义，回落站点配置） ----------
    // ⚠️ 用户级 countdownDate 与站点级 targetDate **并存**：
    //   用户在设置里填了用自己的，没填回落站点的。这样两个字段不打架，
    //   老用户（没填过）看到的一直是站点目标日，不会变成空白。
    const prefs = computed(() => userData.value || {});
    const countdownEnabled = computed(() => prefs.value.countdownEnabled !== false);
    const countdownLabel = computed(() => prefs.value.countdownTitle || '距目标');

    // 解析 "YYYY-MM-DD" → Date.UTC 时间戳；**非法值返回 null 而不是 NaN**。
    // 上一版不校验，填成 "2026-12" 这类不完整格式时 split 得到 NaN，
    // 倒计时会显示 "NaN 天"。这里把不合格的输入一律判为无效，交由回落逻辑接管。
    function parseYmd(s) {
      if (!s || typeof s !== 'string') return null;
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
      if (!m) return null;
      const y = +m[1], mo = +m[2], d = +m[3];
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      // 用 Date.UTC 反查，能挡住 "2026-02-30" 这类"格式对但日期不存在"的
      const t = Date.UTC(y, mo - 1, d);
      const back = new Date(t);
      if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
      return t;
    }

    // 目标日期：用户填的（有效才用）→ 任务清单的考试日 → 站点 targetDate → 空
    // 2026-12-14 对齐：备考计划页（/tasks.html）的考试日期才是「同一场考试」的权威源
    // （它自己有 hero 倒计时 + 航海图阶段），首页倒计时必须和它同源，
    // 否则两边各算各的天数（站点配置曾是 04-17、任务清单是 04-16，差一天）。
    function tasksExamDate() {
      try {
        const raw = localStorage.getItem('shore-log.hubei-english.v1');
        if (!raw) return '';
        const d = JSON.parse(raw);
        return typeof d.exam === 'string' ? d.exam.trim() : '';
      } catch {
        return ''; // 数据损坏/不可读时静默回落到站点配置，倒计时不能因此挂掉
      }
    }
    const rawTarget = computed(() => {
      const user = parseYmd(prefs.value.countdownDate);
      if (user !== null) return prefs.value.countdownDate.trim();
      const fromTasks = parseYmd(tasksExamDate());
      if (fromTasks !== null) return tasksExamDate().trim();
      const site = parseYmd((siteStore.site && siteStore.site.targetDate) || '');
      return site !== null ? siteStore.site.targetDate : '';
    });

    /**
     * 跨年自动滚动：**CET 每年 6 月、12 月各考一次**（教育部考试院）。
     * 默认日期过了不能一直显示 0 —— 自动指向**下一次**考试。
     * 规则：默认日期（用户没填时用的那个）若已过 → 顺延到明年同月同日。
     * 用户自己填的日期**不自动滚动**：那是他刻意设的纪念日，
     * 过了就该显示"已结束 N 天"，而不是悄悄跳到明年让他困惑。
     */
    const targetDate = computed(() => {
      const base = rawTarget.value;
      if (!base) return '';
      const t = parseYmd(base);
      if (t === null) return '';
      const userSet = parseYmd(prefs.value.countdownDate) !== null || parseYmd(tasksExamDate()) !== null;
      if (userSet) return base;
      const n = new Date();
      const todayKey = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
      if (t >= todayKey) return base;
      // 已过 → 明年同月同日（2/29 这类不存在的日期落到 3/1，可接受）
      const d = new Date(t);
      const next = new Date(Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
      return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
    });
    const targetTime = computed(() => {
      const t = parseYmd(targetDate.value);
      return t === null ? 0 : t;
    });

    // 距今天数（UTC 日历天差，不用 86400000 毫秒除 —— 时区/夏令时会飘，
    // 会出现"还差 0 天但其实还差 20 小时"）
    const rawDays = computed(() => {
      if (!targetTime.value) return null;
      const n = new Date();
      const todayKey = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
      return Math.round((targetTime.value - todayKey) / 86400000);
    });
    const daysLeft = computed(() => (rawDays.value === null ? '—' : Math.max(0, rawDays.value)));
    const isExpired = computed(() => rawDays.value !== null && rawDays.value <= 0);
    // 过期天数（给"已结束"文案用：2026-12-12 过了 5 天就显示"已结束 5 天"）
    const expiredDays = computed(() =>
      (rawDays.value !== null && rawDays.value < 0 ? -rawDays.value : 0));

    const showCountdown = computed(() =>
      countdownEnabled.value && !!targetDate.value && rawDays.value !== null);

    // 副标题：**正常态不再显示**。
    // 上面那行 `countdownLabel`（默认「距目标」/ 用户自定义的标题）已经说明了
    // 这个数字是什么；再在下面写一行「距 2027-04-17」，等于把「距 XX」说了两遍，
    // 而且目标日期本来就是用户自己填的，卡片上重复一遍没有新信息。
    // ⚠️ 只有**过期态**才需要这一行：那时大数字位显示的是「已过」两个字，
    //    不说出「已结束 N 天」就只剩一个没有信息量的词。
    const countdownSub = computed(() => {
      if (rawDays.value === null) return '';
      if (rawDays.value <= 0) return `已结束 ${expiredDays.value} 天`;
      return '';
    });

    // ---------- 时钟格式化 ----------
    const pad2 = (n) => String(n).padStart(2, '0');
    const clockTime = computed(() => {
      const d = now.value;
      return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    });
    const clockSec = computed(() => pad2(now.value.getSeconds()));
    const clockDate = computed(() => {
      const d = now.value;
      const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
      return `${d.getMonth() + 1}月${d.getDate()}日 ${wd}`;
    });

    function startClock() {
      stopClock();
      // 秒级刷新。对齐到下一个整秒再走，避免长时间挂机后定时器堆积漂移。
      clockTimer = setInterval(() => { now.value = new Date(); }, 1000);
    }
    function stopClock() {
      if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
    }

    // ---------- 统计 ----------
    const totalStudyTime = computed(() => Number(userData.value.totalStudyTime) || 0);
    const todayMinutes = computed(() => (userData.value.studyRecords && userData.value.studyRecords[todayKey.value]) || 0);
    const goalMinutes = computed(() => Math.max(Number(dailyGoal.value) || 1, 1) * 20);
    const todayPct = computed(() => Math.min(100, Math.round((todayMinutes.value / goalMinutes.value) * 100)));
    const todayMet = computed(() => todayMinutes.value >= goalMinutes.value);
    const todayStudyTarget = computed(() => `目标 ${dailyGoal.value} 节`);
    const ringDash = computed(() => {
      const circ = 2 * Math.PI * 52;
      return circ * (1 - todayPct.value / 100);
    });
    function fmtTime(min) {
      min = Number(min) || 0;
      const h = Math.floor(min / 60), m = min % 60;
      if (h && m) return `${h}h${m}m`;
      if (h) return `${h}h`;
      return `${m}m`;
    }

    // ---------- 课程 ----------
    const doneSet = computed(() => {
      const set = new Set();
      const map = { ...(userData.value.completedSections || {}), ...(userData.value.progress || {}) };
      Object.keys(map).forEach((k) => { if (map[k]) set.add(k); });
      return set;
    });
    const allSections = computed(() => {
      const out = [];
      for (const ch of chapters.value) for (const s of ch.sections) out.push(s);
      return out;
    });
    const total = computed(() => allSections.value.length);
    const done = computed(() => allSections.value.filter((s) => doneSet.value.has(s.id)).length);
    const pct = computed(() => (total.value ? Math.round((done.value / total.value) * 100) : 0));

    // ---------- 学习轨迹（已完成小节的路径） ----------
    // 「最近」按**完成日期**排（completedDates[id] = 'YYYY-MM-DD'），不是目录顺序 ——
    // 乱序学完时目录倒序会把「刚学的第一章」排在「上周学的第二章」后面。
    // 老数据没盖过日期的条目退回目录顺序垫底，不丢内容。
    const trail = computed(() => {
      const dates = userData.value.completedDates || {};
      const out = [];
      let seq = 0;
      for (const ch of chapters.value) {
        for (const s of ch.sections) {
          if (doneSet.value.has(s.id)) {
            out.push({
              chTitle: ch.title,
              secTitle: s.title,
              secId: s.id,
              date: dates[s.id] || '',
              seq: seq++,
            });
          }
        }
      }
      out.sort((a, b) => {
        if (a.date && b.date && a.date !== b.date) return a.date < b.date ? 1 : -1;
        if (a.date && !b.date) return -1;
        if (!a.date && b.date) return 1;
        return b.seq - a.seq;
      });
      return out.slice(0, 4);
    });

    // 主页迷你趋势图（最近 7 天，滚动窗口 —— 标题旁标注「近 7 天」避免和日历周混淆）
    const miniTrend = computed(() => {
      const rec = userData.value.studyRecords || {};
      const arr = [];
      const now = new Date();
      for (let i = 6; i >= 0; i--) {
        // ⚠️ 用 y/m/d 加减而不是 Date.now() - i*86400000：后者在时区边界会偏一天
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const key = getLocalDateKey(d);
        arr.push({
          key,
          minutes: Number(rec[key]) || 0,
          label: i === 0 ? '今天' : '周' + CAL_WEEK_DAYS[d.getDay()],
          today: i === 0,
        });
      }
      return arr;
    });
    const trendMax = computed(() => Math.max(1, ...miniTrend.value.map((x) => x.minutes)));
    const trendEmpty = computed(() => miniTrend.value.every((x) => !x.minutes));

    // ---------- 继续学习 ----------
    // 两个入口共用「上次读到哪儿」的断点（@/courseResume）：
    //   courseEntry  —— 去课程的完整落点（上次的模块 + 那一节）
    //   latestResume —— 最近一次断点，下面用它算「继续学习」指向哪一节
    const courseEntry = useCourseEntry();
    const latestResume = useResumeLatest();

    // 断点命中且那一节还存在 → 就用它。改名/删掉过的小节会找不到，当作没有断点。
    const resumeSec = computed(() => {
      const hit = latestResume.value;
      if (!hit) return null;
      return allSections.value.find((s) => s.id === hit.sectionId) || null;
    });

    // 「继续学习」= 回到**上次读到的那一节**。
    // 没有断点（新用户 / 清过缓存 / 换了设备）才用兜底位置：
    //   courseResume.guessSection = 以「最后一个已完成小节」为起点往后找第一个没学完的
    //   —— 不再是"全库第一个没勾完成的"（那会永远卡在第 1 节的导读页，就是用户报的现象）。
    const nextSection = computed(() => {
      if (resumeSec.value) return resumeSec.value;
      return guessSection(chapters.value, (id) => doneSet.value.has(id)) || allSections.value[0] || null;
    });
    const nextLabel = computed(() => {
      if (!nextSection.value) return '已经学完所有小节，太棒了！';
      const owner = chapters.value.find((c) => c.sections.some((s) => s.id === nextSection.value.id));
      const chName = owner ? owner.title : '';
      // 有断点或已学过 → "接着学"；真正的空白用户才说"从…开始"
      const verb = (resumeSec.value || done.value > 0) ? '接着学' : '从';
      const tail = verb === '接着学' ? '」' : '」开始';
      return `${verb}「${chName} · ${nextSection.value.title}${tail}`;
    });

    function go(href) { router.push(href.replace('.html', '')); }
    function goWordflash() { router.push('/wordflash'); }
    function goContinue() {
      // 目标 = nextSection（**上次读到的那一节**，没有断点才是"第一个没勾完成的"）。
      // 它可能在翻译模块，所以不能写死 /course（那一节在语法模块里查不到，
      // 页面只会静默打开第一节），要按小节所属模块选路由 ——
      // 这也是 go() 那套「.html 换个法剥」不再适用的原因。
      if (nextSection.value) router.push(pathForSection(nextSection.value.id, chapters.value));
    }

    // 快捷入口：取当前站点已启用且属于 QUICK_KEYS 的功能，按侧边栏顺序展示
    // 「课程学习」要落到**上次在读的模块 + 那一节**（courseEntry），否则切过模块的用户
    // 从这里点进来永远回到语法、第一章第一节（与侧边栏同一套规则，见 @/courseResume）。
    const quickLinks = computed(() => {
      if (!isMobile.value) {
        // 桌面：原来的 11 项、按站点 order 排序，一点不动
        return (siteStore.features || [])
          .filter((f) => QUICK_KEYS_DESKTOP.includes(f.key))
          .sort((a, b) => (a.order || 0) - (b.order || 0))
          .map((f) => {
            const isExt = !!f.external;
            return {
              key: f.key, label: f.label, icon: f.icon, external: isExt,
              href: f.key === 'course' ? courseEntry.value
                : (isExt ? (f.page || '/' + f.key) : ((f.page || '').replace(/\.html$/, '') || '/' + f.key)),
            };
          });
      }
      // 手机：按小程序白名单的固定顺序（不按站点 order 排），6 格恒定。
      // 站点 features 里配了就用它的 label/page，没配就用 QUICK_FALLBACK 兜底。
      const byKey = {};
      (siteStore.features || []).forEach((f) => { if (f && f.key) byKey[f.key] = f; });
      return QUICK_KEYS_MOBILE
        .map((k) => {
          const f = byKey[k] || QUICK_FALLBACK[k];
          const isExt = !!f.external;
          return {
            key: k,
            label: f.label,
            icon: f.icon,
            external: isExt,
            href: isExt ? (f.page || '/' + k) : ((f.page || '').replace(/\.html$/, '') || '/' + k),
          };
        });
    });

    onMounted(async () => {
      // 手机/桌面是两套模板分支，窗口尺寸变化时要跟着切（旋转屏幕 / 开发者工具切设备）
      window.addEventListener('resize', syncMobile);
      // 时钟先起：数据请求可能要几百毫秒，起晚了首屏时间会停在加载那一刻
      startClock();
      if (!siteStore.loaded) await siteStore.loadSiteConfig();
      await userStore.loadMe();

      try {
        const [chs, data, scratch] = await Promise.all([
          http('/api/chapters'),
          http('/api/user-data'),
          http('/api/scratch/status').catch(() => null),
        ]);
        chapters.value = chs || [];
        userData.value = data || {};
        if (scratch && scratch.success) {
          scratchState.value = {
            used: !!scratch.used,
            prize: scratch.prize || null,
            full: !!scratch.full,
          };
        }
        // 服务端那份「上次读到哪一节」→ 采纳进 courseResume（换设备靠它，
        // 首页「继续学习」与各「课程学习」入口都读它）
        adoptServerResume(userData.value.lastSection);
      } catch (e) {
        console.error('home load failed', e);
      } finally {
        loaded.value = true;
      }
    });

    // ⚠️ 必须清定时器。秒级 setInterval 挂在组件里不清理 = 离开主页后仍在跑，
    // 每次切回来再叠一个，几分钟后就是几十个定时器一起跳。
    onBeforeUnmount(() => {
      window.removeEventListener('resize', syncMobile);
      stopClock();
      clearTimeout(signinFxTimer);
    });

    return {
      loaded, scratchOpen, scratchState, scratchTitle, scratchSub, onScratchDrawn,
      siteStore, nick, level, streak, greeting, quote, nextQuote,
      // 时钟 + 倒计时（三栏式中栏的全部内容）
      clockTime, clockSec, clockDate,
      showCountdown, countdownLabel, countdownSub, daysLeft, isExpired,
      todayStudyTarget,
      totalStudyTime, todayMinutes, goalMinutes, todayPct, todayMet, fmtTime,
      ringDash,
      done, total, pct, trail,
      quickLinks, quickColors: QUICK_COLORS,
      courseEntry,
      nextLabel,
      miniTrend, trendMax, trendEmpty,
      CAL_WEEK_DAYS, calYear, calMonth, calCells, calShiftMonth, calGoToday, isCurMonth,
      monthStat, nextExam, nextExamDays, calPop, onDayClick, closeCalPop, ymdDays,
      // 手机端日历：默认只渲染本周 7 天，可展开整月
      isMobile, weekExpanded, displayCells,
      todayKey, todaySigned, doSignin, signinFx,
      typeLabel, evTypeCls,
      go, goContinue, goWordflash,
      wordFlashEnabled,
    };
  },
};
</script>