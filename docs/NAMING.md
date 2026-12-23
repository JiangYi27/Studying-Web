# 命名规范

> 这份规范的目的只有一个：**看文件名就知道里面装的是什么**。
> 命名上曾经最大的问题不是风格不统一，是**名不对实** —— `utils/mpRender.js` 里装的不是 `mpRender`，
> `middleware/auth.js` 导出的叫 `requireAuth`。这一类已在 2026-12-23 全部改掉（见第四节），
> 现在留这份规范是为了**别让它再长回去**。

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
5. **不许单复数说谎。** `sessionHandlers.js` 里只有一个 `logout` → 叫 `logout.js`（不用 `session.js`，避免和 `express-session` 撞名）。
6. **不许留实验后缀。** `apply-hero-variant-b.cjs` 的 `-b`、`preview-hero-final.cjs` 的 `-final`、`-old`、`-new`、`-tmp` 一律不许进文件名（临时文件用 `.tmp` 后缀且不提交）。

## 四、改名清单

> 2026-12-23 已执行完毕（提交 `544511b`）。下面记录**最终结果**，
> 其中三处与最初方案不同，原因写在表后 —— 分类是按文件**实际内容**定的，不是按导出名猜的。

### 后端 · 名不对实（已改）

| 原名 | 实际导出 | 现名 |
|---|---|---|
| `utils/mpRender.js` | `toMpHtml` `toPlainText` `splitHtmlChunks` `absolutize` | `utils/mpHtml.js` |
| `utils/response.js` | `ok` `created` `fail` | `utils/respond.js` |
| `utils/emailCodeStore.js` | `issue` `verify` `drop` `TTL` `RESEND_GAP` | `utils/emailCode.js` |
| `utils/userDataMerge.js` | `mergeStudyStats` `mergeVocab` `applyServerOwned` | `utils/studyDataMerge.js` |
| `middleware/auth.js` | `requireAuth` | `middleware/requireAuth.js` |
| `middleware/wrapAsyncRouter.js` | `wrapRouterAsync` | `middleware/wrapRouterAsync.js` |
| `middleware/sessionHandlers.js` | `logout` | `middleware/logout.js` |
| `routes/adminRouter.js` | 纯转发 | **已删**，`server.js` 直接 `require('./routes/admin')` |

与原方案的三处差异：

- **`studyDataMerge.js` 而非 `studyDataMerger.js`** —— 导出的是一组纯函数和常量表，不是"合并器"对象。
- **`logout.js` 而非 `session.js`** —— `session` 会和 `express-session` 撞名，看文件名反而要猜是哪个 session。
- **删掉 `adminRouter.js` 是安全的** —— 它额外挂的 `requireAdmin` / `auditAction` 两个属性无人使用，
  `server.js` 第 195 行本来就直接 `require('./middleware/requireAdmin')`。

改名要同步改所有 `require` —— `routes/admin/*.js` 里有十几处**延迟 require**（写在函数体里），grep 时容易漏。
`.deploy/deploy-frontend.js` 里提到 `utils/userDataMerge.js` 的两行是**历史事实陈述**
（"线上仍是内联旧写法，该文件从未部署过"），刻意不改 —— 改了就成了假记录。

### 前端 · 根级散模块归位（已改）

`frontend/src/` 根级从 16 个文件降到 2 个（`main.js` / `router.js`，入口与路由表本来就该在根级）。

| 原名 | 装的是 | 现位置 |
|---|---|---|
| `408-catalog.js` | `COLUMNS` 数据表 + 5 个查询函数 | `data/catalog408.js` |
| `calendarEvents.js` | `EVENTS` 数据表 + 查询函数 | `data/calendarEvents.js` |
| `courseModules.js` | `COURSE_MODULES` 数据表 + 查询/记忆 | `data/courseModules.js` |
| `ext-favorite.js` | 数据表 + **DOM 绑定**（325 行） | `lib/extFavorite.js` |
| `userPrefs.js` | 偏好读写（localStorage + http） | `lib/userPrefs.js` |
| `wordflash-entry.js` | 一个开关 `WORD_FLASH_ENTRY_ENABLED` | `config/wordflashEntry.js` |
| `md-enhance.js` | `enhanceMarkdown()` | `lib/mdEnhance.js` |
| `uiIcon.js` `bgWallpaper.js` `courseResume.js` `transferVideo.js` `theme.js` `nav.js` `reminder.js` | 跨页逻辑 | `lib/`（原名不变） |

`main.js` `router.js` `App.vue` `base.css` `markdown.css` `mobile-touch.css` 留在根级（入口与全局样式）。

⚠️ **`ext-favorite` 和 `userPrefs` 归到 `lib/` 而非 `data/`** —— 最初按导出名把它们当成了数据表，
实际打开一看：`userPrefs.js` 是带 `http` 的服务端同步状态，`ext-favorite.js` 是 325 行的 DOM 绑定逻辑。
**归类看内容，不看导出名。**

### 目录

| 现状 | 结果 | 理由 |
|---|---|---|
| `frontend/src/pages/admin/views/` | ✅ 已改为 `pages/admin/` | `views` 是 Vue 2 的说法，和 `pages` 语义重复 |
| `scripts/` | ✅ 已改为 `tools/` | `scripts` 易和 npm scripts 混淆 |
| `public/image/AI` | ⬜ 未改 | 纯大小写，改动收益低，留待需要时处理 |
| `knowledge/` | ❌ **决定不改** | 见下 |
| `.deploy/` | ❌ **决定不改** | 见下 |

**为什么 `knowledge/` 不改名（重要）**

它不只是本地目录名，而是**跨三处的契约**：

1. `config/sites.js` 的站点配置数据：`contentRoot: "knowledge/grammar"`、`"knowledge/clang"`
2. `models/contentModel.js` 的运行时读盘路径（`path.join(__dirname, '../knowledge', key)`）
3. **5 个部署脚本硬编码的服务器路径** —— `push-knowledge.js` / `push-chapters.js` /
   `push-files.js` / `push-manual.js` / `push-chapters-clang.js` 走 SFTP 推到
   `<remotePath>/knowledge/...`，`probe-prod-sites.js` 里还有 `ls -1 knowledge/`

改名的代价是：本地改完还得同步改**线上服务器目录名**，5 个脚本的远端路径全要跟着改。
中间任何一次推送都会推错位置或让 `contentModel` 读到空目录 —— **内容全站消失**。
收益只是"名字更宽"（将来词库 JSON 可能进来），代价是线上事故风险。**不成比例，不改。**

**为什么 `.deploy/` 不改名**

`package.json` 的 `deploy` / `deploy:restart` / `deploy:full` 三个脚本直接写死
`node .deploy/deploy.js`，且 30 个脚本内部互相 require。改名的收益是"隐藏目录不利于新人发现"，
但 README 已写清它的职责、`.gitignore` 里有注释说明 —— 收益不足以抵消牵连面。

**不要动**：`models/` 的 `xxxModel.js` 后缀（全项目命名最规范的一层）、
`config/` 的 `.js` + `.json` 双文件范式（`.js` 存逻辑与默认值、`.json` 存后台可改数据，
这样后台整份覆盖 JSON 时不会冲掉注释）、`knowledge/` 里的中文目录名。

## 五、脚本命名

规则：`动词-对象.扩展名`，全部 `kebab-case`。

- ✅ `import-lexicon.cjs`、`gen-mp-theme.cjs`、`verify-mp-theme.cjs`、`migrate-mysql.cjs`
- ❌ `shot.cjs`（太泛，看不出干什么）
- ❌ `set-nonadmin-grammar.js`（`.js` 和 `.cjs` 混用 —— 统一用 `.cjs`）
- ❌ `apply-hero-variant-b.cjs`（实验后缀）

一次性脚本做完就归档到 `tools/archive/`，**不要留在根目录** —— 留着会让下一个人以为它是活的。

## 六、改名时的检查清单

1. `grep -rn "旧文件名"` 全项目搜一遍（含延迟 require、字符串拼接的路径）
2. 改完跑 `npm run build`
3. 起服务点一遍相关页面
4. 确认 `.gitignore` / `vite.config.js` / `package.json` 里没有残留旧路径
