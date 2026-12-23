/**
 * 顶部统计区改版：应用「变体 B · 轻量」（默认 dry-run，加 --apply 才落盘）
 *
 * 变体 B = 不再是深色玻璃卡，改成**与下面卡片同族的浅色玻璃**：
 *   · 去掉两团 radial 假光（它们跟卡里内容没有因果关系，是"AI 味"的来源）
 *   · 去掉比卡片本身还响的彩色大投影（26rpx 56rpx -22rpx / 品牌色 alpha .62）
 *   · 渐变从三段（含写死的青 #0891b2）收成一条中性白玻璃
 *   · 进度环换成左侧一根竖条 —— 同一件事只表达一次
 *   · 顺带修掉 6 处写死的青光 rgba(56,189,248,.46) 里属于这四页的 4 处
 *
 * 用锚点替换整段（不按行号），锚点都是各文件里唯一的段落注释。
 */
const fs = require('fs');
const path = require('path');

const APPLY = process.argv.includes('--apply');
const MP = path.join(__dirname, '..', 'miniprogram');

const jobs = [];
function job(file, start, end, next, note) { jobs.push({ file, start, end, next, note }); }

const F = (p) => path.join(MP, p);

// ============================================================ course（学习）
job('pages/course/index.wxml',
  '    <!-- ============ 概览卡',
  '    <!-- ============ 搜索框（页面级玻璃覆盖',
`    <!-- ============ 概览卡：浅色玻璃（2026-10-06 改版）============
         上一版是「深色玻璃 + 两团假光 + 彩色大投影 + conic 进度环」。
         为什么改（原话："太过于 AI"）——问题不在缺装饰，在**装饰与内容没有因果关系**：
         那两团 radial 光的位置是写死的，跟卡里的元素毫无关系；真玻璃的亮来自环境反射，
         凭空贴两团光斑只会读成"贴图"。另外进度环与旁边的大数字把同一件事说了两遍。
         完整理由见 index.wxss 里 .c-hero 的注释。

         现在：材质与下面的章节卡同族，顶部不再是另一个物种，视觉重量降一档 ——
         真正的内容（章节列表）重新成为主角。左侧那根竖条 = 完成比例，只表达这一次。 -->
    <view class="c-hero">
      <view class="c-hero-spine">
        <view class="c-hero-spine-fill" style="height: {{percent}}%"></view>
      </view>
      <view class="c-hero-txt">
        <view class="c-hero-top">
          <text class="c-hero-lbl">已学小节</text>
          <view class="c-hero-big">
            <text class="c-hero-num">{{doneSections}}</text>
            <text class="c-hero-unit">/ {{totalSections}}</text>
          </view>
        </view>
        <view class="c-hero-say">{{heroSay}}</view>
        <view class="c-hero-meta">{{heroMeta}}</view>
      </view>
    </view>

`,
  'course wxml：概览卡换浅色玻璃 + 竖条');

job('pages/course/index.wxss',
  '/* ============ 概览卡：深色液态玻璃（全页唯一主角） ============ */',
  '/* ============ 搜索框：页面级玻璃',
`/* ============ 概览卡：浅色玻璃（2026-10-06 改版）============
   上一版是「深色液态玻璃 + 两团 radial 假光 + 彩色大投影 + conic 进度环」。
   改版理由（原话："太过于 AI"）——问题不在缺装饰，在**装饰与内容没有因果关系**：
     · 那两团光的位置写死了（14% -12% / 98% 112%），跟卡里的元素（环在左、文字在右）
       毫无关系。真玻璃的亮来自环境反射，凭空贴两团光斑只会读成"贴图"。
     · 进度环已经把百分比说了一遍，旁边的大数字又说一遍绝对数，同一件事说两遍。
     · 深底 + 双光 + 大投影 + 环 + 大字 + slogan，四个元素抢同一个位置，没有主角；
       而这块卡的外投影比卡片本身还响（品牌色 alpha .62），在浅底上糊成一团脏色。
     · 学习 / 刷题 / 任务 / 我的 四页共用同一套配方，切 tab 会失去位置感。

   现在 = 「与下面章节卡同族的浅色玻璃 + 左侧一根竖进度条」：
     · 材质跟列表卡一致，顶部不再是另一个物种，视觉重量降一档，
       真正的内容（章节列表）重新成为主角；
     · 竖条把"完成比例"只表达一次，右侧只留绝对值；
     · 顺带删掉了写死的青光 rgba(56,189,248,.46) —— 它不跟主题走，
       樱粉 / 暖砂主题下会在卡上凭空多出一团青绿。 */
.c-hero {
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  overflow: hidden;
  margin-bottom: 24rpx;
  /* 左内边距给 0，左边那段留白由竖条自己的 margin 提供 */
  padding: 28rpx 30rpx 28rpx 0;
  border-radius: var(--r-lg);
  border: 1rpx solid rgba(255, 255, 255, 0.86);
  background: linear-gradient(150deg, rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.46));
  box-shadow:
    0 16rpx 40rpx -20rpx rgba(var(--brand-rgb), 0.20),
    inset 0 1rpx 0 rgba(255, 255, 255, 0.92);
  -webkit-backdrop-filter: blur(24rpx) saturate(1.5);
  backdrop-filter: blur(24rpx) saturate(1.5);
}

/* 竖进度条。⚠️ 轨道与填充必须分成两个元素：
   小程序对 flex 子项的百分比高度解析不稳，写在同一个元素上会变成"要么满高要么零"。
   轨道靠 align-items:stretch 被撑到内容高；填充用绝对定位 + 百分比 ——
   绝对定位的包含块是轨道自己的 padding box，高度确定，百分比才解析得出来。
   锚在 bottom（从下往上长），读起来才是"进度"而不是"余量"。 */
.c-hero-spine {
  position: relative;
  flex: none;
  width: 8rpx;
  align-self: stretch;
  margin: 0 24rpx 0 28rpx;
  border-radius: var(--r-pill);
  background: rgba(var(--brand-rgb), 0.16);
  overflow: hidden;
}
.c-hero-spine-fill {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  /* 进度极小时也要看得见 —— 否则「0%」和「3%」长得一模一样 */
  min-height: 8rpx;
  border-radius: var(--r-pill);
  background: linear-gradient(180deg, var(--brand), var(--brand-deep));
}

.c-hero-txt {
  flex: 1;
  min-width: 0;
}
/* 标签在左、数字在右：同一个信息块的两端，不再堆成三行 */
.c-hero-top {
  display: flex;
  flex-direction: row;
  align-items: baseline;
}
.c-hero-lbl {
  font-size: 26rpx;
  color: var(--ink-3);
}
.c-hero-big {
  display: flex;
  flex-direction: row;
  align-items: baseline;
  margin-left: auto;
}
.c-hero-num {
  font-size: 52rpx;
  font-weight: 700;
  line-height: 1.1;
  color: var(--brand-deep);
  letter-spacing: -0.5rpx;
  font-variant-numeric: tabular-nums;
}
.c-hero-unit {
  margin-left: 6rpx;
  font-size: 24rpx;
  font-weight: 500;
  color: var(--ink-4);
}
.c-hero-say {
  margin-top: 12rpx;
  font-size: 26rpx;
  color: var(--ink-2);
}
.c-hero-meta {
  margin-top: 8rpx;
  font-size: 24rpx;
  color: var(--ink-4);
}

`,
  'course wxss：概览段整体改写');

// ============================================================ tasks（任务）
job('pages/tasks/index.wxml',
  '    <!-- ============ 概览：深色液态玻璃（全页唯一主角） ============',
  '    <!-- ============ 添加：凹槽玻璃 ============',
`    <!-- ============ 概览卡：浅色玻璃（2026-10-06 改版）============
         与「学习 / 刷题 / 我的」三页同一套改法：去掉两团假光与彩色大投影、
         进度环换竖条，材质与下面的任务卡同族。理由见 index.wxss 里 .ov 的注释。
         ⚠️ 上一版这里还挂着一个 progressText（"2 / 5 项"），
            跟新的大数字说的是同一件事 —— 已删，别再加回来。 -->
    <view class="ov">
      <view class="ov-spine">
        <view class="ov-spine-fill" style="height: {{percent}}%"></view>
      </view>
      <view class="ov-txt">
        <view class="ov-top">
          <text class="ov-lbl">任务完成</text>
          <view class="ov-big">
            <text class="ov-num">{{doneText}}</text>
          </view>
        </view>
        <view class="ov-say">{{summary}}</view>
        <view class="ov-meta" wx:if="{{saving}}">同步中…</view>
      </view>
    </view>

`,
  'tasks wxml：概览卡换浅色玻璃 + 竖条（去掉重复的 progressText 行）');

job('pages/tasks/index.wxss',
  '/* ============ 概览卡：深色液态玻璃（全页唯一主角） ============ */',
  '/* ---------------- 添加：凹槽玻璃',
`/* ============ 概览卡：浅色玻璃（2026-10-06 改版）============
   四页同一套改法，完整理由见 course 页 .c-hero 的注释。本页特有的两点：
     · 原来挂的是全局 .card（实色白底）再叠深色渐变 —— 现在自带玻璃配方，
       不再挂 .card（全局卡片是"实色白"，跟玻璃页本来就不是一套东西）；
     · 竖条的高度用 percent 内联注入，轨道与填充分成两个元素
       （小程序对 flex 子项的百分比高度解析不稳，合在一起会变成"要么满高要么零"）。 */
.ov {
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  overflow: hidden;
  padding: 28rpx 30rpx 28rpx 0;
  margin-bottom: 24rpx;
  border-radius: var(--r-lg);
  border: 1rpx solid rgba(255, 255, 255, 0.86);
  background: linear-gradient(150deg, rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.46));
  box-shadow:
    0 16rpx 40rpx -20rpx rgba(var(--brand-rgb), 0.20),
    inset 0 1rpx 0 rgba(255, 255, 255, 0.92);
  -webkit-backdrop-filter: blur(24rpx) saturate(1.5);
  backdrop-filter: blur(24rpx) saturate(1.5);
}

.ov-spine {
  position: relative;
  flex: none;
  width: 8rpx;
  align-self: stretch;
  margin: 0 24rpx 0 28rpx;
  border-radius: var(--r-pill);
  background: rgba(var(--brand-rgb), 0.16);
  overflow: hidden;
}
.ov-spine-fill {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  min-height: 8rpx;
  border-radius: var(--r-pill);
  background: linear-gradient(180deg, var(--brand), var(--brand-deep));
}

.ov-txt {
  flex: 1;
  min-width: 0;
}
.ov-top {
  display: flex;
  flex-direction: row;
  align-items: baseline;
}
.ov-lbl {
  font-size: 26rpx;
  color: var(--ink-3);
}
.ov-big {
  display: flex;
  flex-direction: row;
  align-items: baseline;
  margin-left: auto;
}
.ov-num {
  font-size: 52rpx;
  font-weight: 700;
  line-height: 1.1;
  color: var(--brand-deep);
  letter-spacing: -0.5rpx;
  font-variant-numeric: tabular-nums;
}
/* 概览那句话：文案跟着数据变，是这一页最便宜的"智能感" */
.ov-say {
  margin-top: 12rpx;
  font-size: 30rpx;
  font-weight: 600;
  line-height: 1.35;
  color: var(--ink-2);
  letter-spacing: -0.4rpx;
}
.ov-meta {
  margin-top: 8rpx;
  font-size: 24rpx;
  color: var(--ink-4);
  font-variant-numeric: tabular-nums;
}

`,
  'tasks wxss：概览段整体改写');

// ============================================================ practice（刷题）
job('pages/practice/index.wxml',
  '    <!-- ============ 主角：接着上次做 ============',
  '    <!-- ============ 错题本：琥珀玻璃',
`    <!-- ============ 主角：接着上次做（浅色玻璃，2026-10-06 改版）============
         上一版是深色液态玻璃 + 两团假光 + 彩色大投影，与「学习 / 任务 / 我的」
         共用一套配方 —— 四个 tab 顶部长得一样，切页会失去位置感。
         现在改成与下面题型卡同族的浅色玻璃，左侧一根品牌色竖条当"这是个入口"的标记；
         「继续」从卡内半透明胶囊改成右侧的品牌色按钮
         （整卡仍可点，按钮只是把"点了会发生什么"说得更明确）。 -->
    <view
      class="hero"
      wx:if="{{hero}}"
      bindtap="goHero"
      hover-class="hero-tap"
      hover-stay-time="60"
    >
      <view class="hero-spine"></view>
      <view class="hero-body">
        <view class="hero-label">{{hero.label}}</view>
        <view class="hero-title">{{hero.title}}</view>
        <view class="hero-sub">{{hero.sub}}</view>
      </view>
      <view class="hero-act">{{hero.act}}</view>
    </view>

`,
  'practice wxml：主角卡换浅色玻璃，继续按钮移到右侧');

job('pages/practice/index.wxss',
  '/* ============ 主角：接着上次做（深色液态玻璃） ============ */',
  '/* ============ 错题本：琥珀玻璃',
`/* ============ 主角：接着上次做（浅色玻璃，2026-10-06 改版）============
   四页同一套改法，完整理由见 course 页 .c-hero 的注释。
   本页特有的两点：
     · 左侧竖条是**满高**的（不表示进度）—— 它的作用只是"这是一个入口"的标记，
       所以不接 percent，也不需要轨道/填充分层；
     · 「继续」是右侧的品牌色按钮。整卡可点是主路径，按钮是**可见的承诺** ——
       卡片上写着继续，落地就必须是那一篇（不是列表）。 */
.hero {
  position: relative;
  display: flex;
  flex-direction: row;
  align-items: center;
  overflow: hidden;
  padding: 28rpx 30rpx 28rpx 0;
  margin-bottom: 24rpx;
  border-radius: var(--r-lg);
  border: 1rpx solid rgba(255, 255, 255, 0.86);
  background: linear-gradient(150deg, rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.46));
  box-shadow:
    0 16rpx 40rpx -20rpx rgba(var(--brand-rgb), 0.20),
    inset 0 1rpx 0 rgba(255, 255, 255, 0.92);
  -webkit-backdrop-filter: blur(24rpx) saturate(1.5);
  backdrop-filter: blur(24rpx) saturate(1.5);
}

.hero-spine {
  flex: none;
  width: 8rpx;
  align-self: stretch;
  margin: 0 24rpx 0 28rpx;
  border-radius: var(--r-pill);
  background: linear-gradient(180deg, var(--brand), var(--brand-deep));
}

.hero-body {
  flex: 1;
  min-width: 0;
}

.hero-label {
  font-size: 24rpx;
  color: var(--ink-4);
}

.hero-title {
  margin-top: 6rpx;
  font-size: 34rpx;
  font-weight: 600;
  line-height: 1.3;
  color: var(--ink);
  letter-spacing: -0.4rpx;
}

.hero-sub {
  margin-top: 6rpx;
  font-size: 24rpx;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}

.hero-act {
  flex: none;
  align-self: center;
  padding: 12rpx 26rpx;
  border-radius: var(--r-pill);
  background: var(--brand);
  color: var(--on-brand);
  font-size: 24rpx;
  font-weight: 600;
}

.hero-tap {
  opacity: 0.88;
}

`,
  'practice wxss：主角段整体改写');

// ============================================================ me（我的）
job('pages/me/index.wxml',
  '      <!-- ============ 资料卡：深色液态玻璃（全页唯一主角） ============',
  '      <!-- ============ 四项数据：浅色玻璃 ============',
`      <!-- ============ 资料卡：浅色玻璃（2026-10-06 改版）============
           头像 / 昵称 / 等级 / 签名 / 经验进度仍在一张卡里
           （这一页讲的就是"我是谁、我练到哪了"）。
           为什么改：上一版是深色液态玻璃 + 两团假光 + 彩色大投影，与「学习 / 刷题 / 任务」
           共用一套配方，四个 tab 顶部长得一样、切页会失去位置感。
           现在回到与下面面板同族的浅色玻璃；头像改成品牌浅底 + 品牌深字，
           箭头从白色换灰色（浅底上白箭头等于没箭头）。
           点整卡进「编辑资料」（头像 + 昵称 + 签名一起改），不再让用户去两个地方改三样东西。 -->
      <view
        class="hero"
        data-sheet="profile"
        bindtap="openSheet"
        hover-class="hero-tap"
        hover-stay-time="60"
      >
        <view class="hero-body">

          <view class="hero-top">
            <image class="hero-ava-img" wx:if="{{avatarUrl}}" src="{{avatarUrl}}" mode="aspectFill" />
            <view class="hero-ava" wx:else>{{avatarText}}</view>

            <view class="hero-info">
              <view class="hero-name">
                <text class="hero-nick">{{nick || '同学'}}</text>
                <text class="hero-lv">Lv.{{exp.level}}</text>
              </view>
              <view class="hero-sig">{{sig}}</view>
            </view>

            <image class="hero-go" src="{{icArrowSoft}}" mode="aspectFit" />
          </view>

          <!-- 经验：进度条 + 数值。等级徽章只在这里出现一次
               （上一版 .me-lv 和 .gc-badge 讲的是同一件事，页面里出现两遍）。 -->
          <view class="hero-exp">
            <view class="hero-exp-row">
              <text class="hero-exp-k">经验</text>
              <text class="hero-exp-v">{{exp.exp || 0}} / {{exp.expNeed || 0}}</text>
              <text class="hero-today" wx:if="{{exp.todayGained}}">今日 +{{exp.todayGained}}</text>
            </view>
            <view class="hero-bar">
              <view class="hero-bar-fill" style="width:{{exp.expNeed ? (exp.exp / exp.expNeed * 100) : 0}}%"></view>
            </view>
          </view>

        </view>
      </view>

`,
  'me wxml：资料卡换浅色玻璃，箭头换灰');

job('pages/me/index.wxss',
  '/* ==================== 资料卡：深色液态玻璃（全页唯一主角） ==================== */',
  '/* ==================== 浅色玻璃面板 ====================',
`/* ==================== 资料卡：浅色玻璃（2026-10-06 改版）====================
   四页同一套改法，完整理由见 course 页 .c-hero 的注释。本页特有的三处：
     · 头像：原来是「半透明白底 + 白字」（深底上的写法），浅底上会整个消失 ——
       改成品牌浅底 + 品牌深字；
     · 照片那圈白描边同理，浅底上看不见，改成极淡的深色描边；
     · 箭头原来用 icArrowWhite（白），浅底上等于没有箭头，换 icArrowSoft。 */
.hero {
  position: relative;
  overflow: hidden;
  padding: 30rpx;
  margin-bottom: 24rpx;
  border-radius: var(--r-lg);
  border: 1rpx solid rgba(255, 255, 255, 0.86);
  background: linear-gradient(150deg, rgba(255, 255, 255, 0.72), rgba(255, 255, 255, 0.46));
  box-shadow:
    0 16rpx 40rpx -20rpx rgba(var(--brand-rgb), 0.20),
    inset 0 1rpx 0 rgba(255, 255, 255, 0.92);
  -webkit-backdrop-filter: blur(24rpx) saturate(1.5);
  backdrop-filter: blur(24rpx) saturate(1.5);
}

.hero-body {
  position: relative;
}

.hero-top {
  display: flex;
  flex-direction: row;
  align-items: center;
}

.hero-ava,
.hero-ava-img {
  flex: none;
  width: 132rpx;
  height: 132rpx;
  box-sizing: border-box;
  border-radius: 33%;
}

.hero-ava {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--brand-soft);
  border: 2rpx solid rgba(var(--brand-rgb), 0.18);
  color: var(--brand-deep);
  font-size: 56rpx;
  font-weight: 700;
}

/* 有照片时描一圈极淡的深色边 —— 浅底上，照片的边界需要一个"边"才立得住 */
.hero-ava-img {
  border: 2rpx solid rgba(15, 23, 42, 0.10);
}

.hero-info {
  flex: 1;
  min-width: 0;
  margin-left: 26rpx;
}

.hero-name {
  display: flex;
  flex-direction: row;
  align-items: center;
}

.hero-nick {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 40rpx;
  font-weight: 700;
  letter-spacing: -0.4rpx;
  color: var(--ink);
}

/* 等级：整页只在这里出现一次 */
.hero-lv {
  flex: none;
  margin-left: 14rpx;
  padding: 4rpx 14rpx;
  border-radius: 10rpx;
  background: var(--brand-soft);
  color: var(--brand-deep);
  font-size: 22rpx;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.hero-sig {
  margin-top: 12rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 24rpx;
  color: var(--ink-3);
}

/* 右侧箭头 = "这里能点"。命中区由整张卡提供，图标本身只是提示。 */
.hero-go {
  flex: none;
  width: 32rpx;
  height: 32rpx;
  margin-left: 14rpx;
}

.hero-tap {
  opacity: 0.9;
}

/* ---- 经验进度 ---- */
.hero-exp {
  margin-top: 28rpx;
}

.hero-exp-row {
  display: flex;
  flex-direction: row;
  align-items: baseline;
}

.hero-exp-k {
  font-size: 24rpx;
  color: var(--ink-3);
}

.hero-exp-v {
  margin-left: 12rpx;
  font-size: 24rpx;
  font-weight: 600;
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}

/* 「今日 +N」用琥珀墨色：它是"增量奖励"，和首页签到 / 经验那族是同一个语义。
   原来的 --amber-line 是给深底用的浅琥珀，浅底上读不出来。 */
.hero-today {
  margin-left: auto;
  font-size: 22rpx;
  font-weight: 600;
  color: var(--amber-ink);
  font-variant-numeric: tabular-nums;
}

.hero-bar {
  margin-top: 12rpx;
  height: 10rpx;
  border-radius: var(--r-pill);
  background: rgba(var(--brand-rgb), 0.14);
  overflow: hidden;
}

.hero-bar-fill {
  height: 100%;
  border-radius: var(--r-pill);
  background: linear-gradient(90deg, var(--brand), var(--brand-deep));
  transition: width 0.4s var(--ease);
}

`,
  'me wxss：资料卡段整体改写');

// ============================================================ 执行
let failed = 0;
const log = [];
for (const j of jobs) {
  const file = F(j.file);
  let src = fs.readFileSync(file, 'utf8');
  const a = src.indexOf(j.start);
  const b = src.indexOf(j.end, a + 1);
  if (a < 0 || b < 0 || b <= a) {
    log.push('✗ ' + j.file + '：锚点没命中（start=' + a + ' end=' + b + '）—— ' + j.note);
    failed++;
    continue;
  }
  const oldLen = b - a;
  src = src.slice(0, a) + j.next + src.slice(b);
  log.push('✓ ' + j.file + '  ' + Math.round(oldLen / 1024 * 10) / 10 + 'KB → '
    + Math.round(j.next.length / 1024 * 10) / 10 + 'KB   ' + j.note);
  if (APPLY) fs.writeFileSync(file, src, 'utf8');
}

console.log(APPLY ? '===== 落盘 =====' : '===== DRY-RUN（加 --apply 落盘）=====');
log.forEach((l) => console.log(l));
console.log('\n失败 ' + failed + ' 项');
