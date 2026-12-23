# 命名规范

> 这份规范的目的只有一个：**看文件名就知道里面装的是什么**。
> 现状最大的问题不是风格不统一，是**名不对实** —— `utils/mpRender.js` 里装的不是 `mpRender`，
> `middleware/auth.js` 导出的叫 `requireAuth`。改掉这一类，比统一大小写重要得多。

## 一、总则

**文件名 = 里面装的东西的名字。**

- 装一个函数 → 用函数名（`requireAuth.js` 导出 `requireAuth`）
- 装一组数据 → 用数据名（`courseModules.js` 导出 `COURSE_MODULES`）
- 装一个类 → 用类名
- 装一组相关动作 → 用这组动作的**领域名**（`emailCode.js` 导出 `issue/verify/drop`）

判断标准：打开文件看 `module.exports` / `export`，导出名和文件名对不上就该改名。

## 二、分层规则

| 类型 | 风格 | 例子 |
|---|---|---|
| 目录 | 全小写 `kebab-case` | `content-guard/`、`bg-cards/`、`word-flash/` |
| Vue 组件 / 页面 | `PascalCase` | `VocabularyView.vue`、`AppShell.vue`、`ScratchModal.vue` |
| 后端模块（routes / models / utils / middleware） | `camelCase` | `userModel.js`、`requireAuth.js`、`emailCode.js` |
| 前端数据表 | `camelCase` | `courseModules.js`、`calendarEvents.js` |
| 前端工具模块 | `camelCase` | `mdEnhance.js`、`uiIcon.js` |
| 脚本 | `kebab-case`，**动词开头** | `import-lexicon.cjs`、`verify-mp-theme.cjs` |
| 配置数据 | `kebab-case.json` | `site-defaults.json`、`vip.json` |
| 内容文件 | 中文（业务语义优先） | `knowledge/grammar/冠词.md` |

**例外说明**

- `config/content-guard/*.txt` 用 `kebab-case`（`abuse-extra.txt`），因为要和脚本生成逻辑对齐。
- `knowledge/` 下的中文目录名会变成 `sectionId`（`<目录名>/<文件名>`），**属于数据，改它等于改数据**，不要为了"英文规范"去动。
- `public/image/guaguale/` 是业务名"刮刮乐"的拼音，保留（改成 `scratch-card` 反而没人认得），但要在 README 里注明。

## 三、六条禁令

1. **目录名不许大写。** `public/image/AI` → `public/image/ai`。
2. **不许数字开头。** `408-catalog.js` → `catalog408.js`。数字开头的模块名在 `import` 时必须加引号，IDE 跳转和自动补全都会失效。
3. **版本号不许进文件名。** `vocab-v2.css` 是定时炸弹 —— v3 来了放哪？合并进 `vocabulary.css`。
4. **不许留兼容层 / 转发文件。** `routes/adminRouter.js` 13 行只做转发到 `admin/index.js`，该删；`server.js` 直接 `require('./routes/admin')`。
5. **不许单复数说谎。** `sessionHandlers.js` 里只有一个 `logout` → 叫 `session.js`。
6. **不许留实验后缀。** `apply-hero-variant-b.cjs` 的 `-b`、`preview-hero-final.cjs` 的 `-final`、`-old`、`-new`、`-tmp` 一律不许进文件名（临时文件用 `.tmp` 后缀且不提交）。

## 四、改名清单（待执行）

### 后端 · 名不对实（优先改）

| 现状 | 实际导出 | 改成 |
|---|---|---|
| `utils/mpRender.js` | `toMpHtml` `toPlainText` `splitHtmlChunks` `absolutize` | `mpHtml.js` |
| `utils/response.js` | `ok` `created` `fail` | `respond.js` |
| `utils/emailCodeStore.js` | `issue` `verify` `drop` `TTL` `RESEND_GAP` | `emailCode.js` |
| `utils/userDataMerge.js` | `mergeStudyStats` `mergeVocab` `applyServerOwned` | `studyDataMerger.js` |
| `middleware/auth.js` | `requireAuth` | `requireAuth.js` |
| `middleware/wrapAsyncRouter.js` | `wrapRouterAsync` | `wrapRouterAsync.js`（词序反了） |
| `middleware/sessionHandlers.js` | `logout` | `session.js` |
| `routes/adminRouter.js` | 转发 | 删掉 |

改名要同步改所有 `require` —— `routes/admin/*.js` 里有十几处**延迟 require**（写在函数体里），grep 时容易漏。

### 前端 · 根级散模块归位

`frontend/src/` 根级现有 14 个无归属模块，按性质归位并统一 `camelCase`：

| 现状 | 装的是 | 归到 | 改名 |
|---|---|---|---|
| `408-catalog.js` | `COLUMNS` 数据表 | `data/` | `catalog408.js` |
| `calendarEvents.js` | `EVENTS` 数据表 | `data/` | — |
| `courseModules.js` | `COURSE_MODULES` 数据表 | `data/` | — |
| `ext-favorite.js` | `FAVORITE_DOCS` 数据表 | `data/` | `extFavorite.js` |
| `userPrefs.js` | `SYNCED_PREFS` 常量表 | `data/` | — |
| `wordflash-entry.js` | 一个开关 `WORD_FLASH_ENTRY_ENABLED` | `config/`（新建） | `wordflashEntry.js` |
| `md-enhance.js` | `enhanceMarkdown()` | `lib/`（新建） | `mdEnhance.js` |
| `uiIcon.js` | `iconId` `iconHref` `iconClass` | `lib/` | — |
| `bgWallpaper.js` | `applyBackground()` | `lib/` | — |
| `courseResume.js` | `resumeOf` `revive` | `lib/` | — |
| `transferVideo.js` | `versionedVideoSrc` | `lib/` | — |
| `theme.js` | 主题系统 | `lib/` | — |
| `nav.js` | `setRouter` `navigate` `replace` | `lib/` | — |
| `reminder.js` | `startStudyReminder` `stopStudyReminder` | `lib/` | — |

`main.js` `router.js` `App.vue` `base.css` `markdown.css` `mobile-touch.css` 留在根级（入口与全局样式）。

### 目录

| 现状 | 改成 | 理由 |
|---|---|---|
| `frontend/src/pages/admin/views/` | `frontend/src/pages/admin/` | `views` 是 Vue 2 的说法，和 `pages` 语义重复 |
| `public/image/AI` | `public/image/ai` | 禁令 1 |
| `knowledge/` | `content/` | 现在只装 md，将来词库 JSON 也要进来，"知识"不够宽 |
| `scripts/` | `tools/` | `scripts` 易和 npm scripts 混淆 |
| `.deploy/` | `ops/` | 隐藏目录不利于新人发现 |

**不要动**：`models/` 的 `xxxModel.js` 后缀（全项目命名最规范的一层）、
`config/` 的 `.js` + `.json` 双文件范式（`.js` 存逻辑与默认值、`.json` 存后台可改数据，
这样后台整份覆盖 JSON 时不会冲掉注释）、`knowledge/` 里的中文目录名。

## 五、脚本命名

规则：`动词-对象.扩展名`，全部 `kebab-case`。

- ✅ `import-lexicon.cjs`、`gen-mp-theme.cjs`、`verify-mp-theme.cjs`、`migrate-mysql.cjs`
- ❌ `shot.cjs`（太泛，看不出干什么）
- ❌ `set-nonadmin-grammar.js`（`.js` 和 `.cjs` 混用 —— 统一用 `.cjs`）
- ❌ `apply-hero-variant-b.cjs`（实验后缀）

一次性脚本做完就归档到 `scripts/archive/`，**不要留在根目录** —— 留着会让下一个人以为它是活的。

## 六、改名时的检查清单

1. `grep -rn "旧文件名"` 全项目搜一遍（含延迟 require、字符串拼接的路径）
2. 改完跑 `npm run build`
3. 起服务点一遍相关页面
4. 确认 `.gitignore` / `vite.config.js` / `package.json` 里没有残留旧路径
