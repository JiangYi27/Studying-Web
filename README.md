# 研习室（Studying Web）

一个多站点的学习网站，目前包含两个站点：**英语语法**（`grammar`）和 **C 语言**（`clang`）。
账号按站点授权；课程内容用 Markdown 编写，支持在管理后台在线增删改；前端是 Vue 3 单页应用，后端是 Express + MySQL。

## 功能概览

**学习者端**

- 账号：登录、注册（邀请码 / 邮箱验证码）、找回密码、改密码、个人资料
- 学习：课程学习（Markdown 渲染、章节进度、续读）、拓展知识、背单词（22 套词库）、
  一分钟单词、AI 答疑、学习记录、排行榜、徽章与等级
- 独立静态页：思维导图、任务清单、固定搭配（30 天突破）
- C 语言站：选择题 / 填空题试卷、C 编程训练
- 体验：侧边栏 / 移动端底栏、新手引导、专注时钟、音乐挂件、等级徽章、消息与通知、意见反馈

**管理后台**（`/admin`）

- 数据看板、课程内容在线编辑（Markdown + front-matter）、拓展知识管理
- 用户管理、站点与功能开关、外观设置、通知公告、VIP 管理、邀请码
- 内容安全（违禁词检测与审核）、系统维护（备份 / 导出 / 导入 / 清除数据 / 模拟数据）

## 技术栈

| 层 | 用什么 |
|---|---|
| 前端 | Vue 3 + Vue Router + Pinia，Vite 6 构建 |
| 后端 | Node.js 20 LTS + Express 4，EJS 仅用于找回密码页 |
| 数据 | MySQL（`mysql2/promise`），用户存档按站点存 JSON 字段，session 存 MySQL |
| 内容 | Markdown + gray-matter（front-matter 存元数据） |
| 安全 | helmet、CSRF 校验、express-rate-limit、内容安全词表 |
| 部署 | PM2 + Nginx，脚本在 `.deploy/` |

## 三种前端形态与选型规则

同一个仓库里并存三种"页面"，**新功能该用哪一种，是这个项目最容易搞错的地方**：

| 形态 | 入口 | 产物 | 用在哪 |
|---|---|---|---|
| **主站 SPA** | `frontend/index.html` | `dist/index.html` + `dist/assets/` | 绝大多数学习者页面（首页 / 课程 / 拓展 / 学习记录 / 排行榜 / 设置…），由 Vue Router 管路由 |
| **独立入口 MPA** | `frontend/admin.html`<br>`frontend/vocabulary.html` | `dist/admin.html`<br>`dist/vocabulary.html` | 管理后台、背单词独立页。各自独立挂载，**不套 AppShell** |
| **纯静态页** | `public/*.html`<br>`public/exam/clang/` | 原样发布，不经 Vite | 任务清单、思维导图、固定搭配、C 语言试卷 |

**选型规则**：能用主站 SPA 就用 SPA。只有两种情况例外——

1. 需要**完全独立**的 App 上下文（不想继承主站的 shell / 状态）→ 独立入口 MPA
2. 页面是**一次性的大块静态内容**、不需要登录态参与渲染 → 纯静态页

⚠️ 纯静态页会被 `server.js` 的守卫拦截（`/exam/clang` 需要管理员或已授权 `clang` 站点的用户），
新增静态页如果也要鉴权，**必须去 `server.js` 加守卫**，否则等于公开。

功能入口统一登记在 `config/features.js`（单一事实源）：侧边栏、后台「功能管理」、路由守卫都读它。
新增一个功能需要同时：在 `config/features.js` 加定义 → 在 `config/sites.js` 对应站点的 `features` 里挂上 → 提供对应页面。
标了 `external: true` 的功能会走普通 `<a>` 跳转（独立静态页），不走 SPA 路由。

## 目录结构

```
├── server.js          Express 入口：安全头 / session / CSRF / 静态托管 / 路由挂载
├── vite.config.js     构建配置（三个入口 + 开发代理）
├── frontend/          ★ 唯一被 Vite 编译的源码
│   ├── index.html  admin.html  vocabulary.html    三个构建入口
│   └── src/
│       ├── pages/         一页一文件夹（home / course / vocabulary / dashboard / badges / ranking /
│       │   │              extension / wordflash / ctrain / login / settings…）
│       │   └── admin/     后台：AdminApp.vue + 10 个 View + 独立 api / stores / features.js
│       ├── shell/         外壳：AppShell / 侧边栏 / 移动端底栏 / 新手引导
│       ├── components/    跨页组件（返回顶部、反馈弹窗、消息编辑器、通知卡片、刮刮卡…）
│       ├── stores/        Pinia：siteStore（站点配置与功能）/ userStore（账号）
│       ├── api/           接口封装（http.js 统一带 CSRF token，另有心跳 / 通知 / 词库同步）
│       ├── hud/           悬浮挂件：专注时钟 / 音乐播放器 / 等级徽章 / 经验等级表
│       ├── network/       网络异常提示与存档失败提示
│       ├── data/          静态数据表（徽章定义、成就图、课程模块、日历事件）
│       ├── lib/           跨页逻辑（主题 / 导航 / 路由续读 / 提醒 / 背景 / Markdown 增强 / 图标 / 偏好）
│       ├── config/        纯常量开关（wordflashEntry）
│       ├── assets/        字体
│       ├── router.js      SPA 路由表
│       └── base.css / markdown.css / mobile-touch.css   全局样式
│
├── public/            ★ 不经构建、直接对外的静态资源（由 server.js 的 express.static 提供）
│   ├── wordbooks/         词库：index.json + books/（22 套 JSON）+ covers/，约 68M
│   ├── image/ audio/ video/ fonts/ icons/    媒体资源与图标
│   ├── exam/clang/        C 语言试卷（choice / fill / explain / recover）
│   └── tasks.html mindmap.html collocations.html    任务清单 / 思维导图 / 固定搭配
│
├── routes/            路由：apiRouter（业务接口）/ authRouter（登录注册找回密码）
│   └── admin/         后台 11 个模块（content / users / sites / appearance / notices / vip /
│                      extensions / content-guard / system / invite / auth）
├── models/            数据访问层，按领域分：content / exp / extension / message / notice / userData / vip
├── db/                mysql.js（连接池 + 建库建表）+ database.js（账号 / 存档 / 审计）+ mockData.js（模拟数据）
├── utils/             无状态工具：respond（响应封装）/ emailCode（邮箱验证码）/ studyDataMerge（存档合并）/ contentGuard/
├── middleware/        鉴权 / 管理员校验 / 请求日志 / async 错误包装 / 登出
├── config/            配置：sites.js（站点注册表）、features.js（功能注册表）、index.js、store.js、
│                      users.js、mailer.js、vip.*、site-defaults.*、invite.js、content-guard/ 等
├── knowledge/         ★ 课程内容源（Markdown），后台在线编辑的就是这里
│   ├── grammar/           英语语法站点内容
│   ├── clang/             C 语言站点内容
│   └── extension/         拓展知识（must-know / know-only / question-types / speaking / translation / writing）
├── views/             EJS 模板（只有 reset-password.ejs）
├── data/              运行时数据（存档备份、安全词表、VIP 等），已 gitignore
├── tools/             会重复跑的脚本（Vue / 静态 HTML 校验、导入词表、校验课程与篇目、截图）
├── .deploy/           部署与推送脚本（deploy.js、push-*.js、deploy-config.example.json）
├── archive/           历史归档（旧版前端路线、词类内容副本等，不进构建）
├── docs/              文档（NAMING.md / DEPLOY.md）
└── dist/              构建产物（已 gitignore，可随时删掉重建）
```

## 架构要点

- **站点**：注册在 `config/sites.js`（key、名称、内容根目录、主题色、启用的功能列表与排序）。
  用户可见站点统一由 `config/index.js` 的 `visibleSitesFor(user)` 判定，登录、`/me`、选站、越权校验都走它，
  管理员始终可见全部站点，普通用户以账号的 `allowedSites` 为准。
- **账号**：静态账号来自 `config/users.js`，密码由 `USER_PASSWORD_<用户名大写>` 环境变量注入并在启动时 bcrypt 哈希；
  注册账号存 MySQL `accounts` 表，支持角色、站点授权、邮箱与重置令牌。
- **内容**：`knowledge/<站点>/<章节>/<篇目>.md`，front-matter 存元数据；后台直接读写该目录。
- **用户数据**：按 `username + 站点 key` 存在 MySQL `user_data` 表的 JSON 字段中，接口读取 / 合并 / 写回。
- **响应格式**：主站与后台接口大多是 JSON；后台模块已统一走 `utils/respond.js`（`ok` / `fail`）。
- **安全**：CSRF token 存 session、登录接口限流、helmet 安全头；注册与找回密码支持邮箱验证码。

## 新文件放哪？

按顺序问自己，命中第一条就停：

1. **是文章 / 课程内容？** → `knowledge/<站点 key>/<章节>/`
2. **是一个页面？** → `frontend/src/pages/<页面名>/<页面名>View.vue`
3. **是跨页复用的 UI 块？** → `frontend/src/components/`
4. **是外壳的一部分（侧栏 / 顶栏 / 底栏 / 引导）？** → `frontend/src/shell/`
5. **是接口调用？** → `frontend/src/api/`
6. **是全局状态？** → `frontend/src/stores/`
7. **是静态数据表？** → `frontend/src/data/`
8. **是跨页逻辑（主题 / 导航 / 提醒 / 背景 / 图标这类）？** → `frontend/src/lib/`
9. **是纯常量 / 开关？** → `frontend/src/config/`
10. **是图片 / 音频 / 视频 / 独立 html？** → `public/`
11. **是后端路由？** → `routes/`（后台的进 `routes/admin/`）
12. **是数据库操作？** → `models/`（按领域一个文件）
13. **是请求拦截逻辑？** → `middleware/`
14. **是配置？** → `config/`（可变数据写 `.json`，逻辑写 `.js`）
15. **是会重复跑的脚本？** → `tools/`，动词开头
16. **是一次性脚本？** → 做完直接删，别留在仓库里
    ⚠️ 2026-12-23 教训：归档目录曾让明文密码（管理员口令、生产库口令）随公开仓库外泄。
    「留着当历史参考」不值这个价——需要时从 git 历史里翻。
17. **是部署相关？** → `.deploy/`

命名规则见 [docs/NAMING.md](docs/NAMING.md)。

## 快速开始

环境要求：Node.js 20 LTS、MySQL 5.7+ / 8.0。

```bash
# 1. 装依赖
npm install

# 2. 配置环境变量
cp .env.example .env        # 按下方「环境变量」补全真实值

# 3. 准备 MySQL（库不存在会自动创建，表结构见 db/mysql.js，启动时幂等建表）

# 4. 开发模式：后端 + Vite 同时起
npm run dev
```

- 后端地址：`http://localhost:3200`（`.env` 的 `PORT`；未设置时默认 3000）
- Vite 开发地址：`http://localhost:5173`，代理 `/api` `/app` `/reset-password` 到后端
- ⚠️ **本地开发请把 `PORT` 设为 `3200`**：`vite.config.js` 的代理目标写死为 `http://localhost:3200`，
  若后端跑在 3000，页面能开但所有接口代理会失败（`.env.example` 目前的示例值是 3000）

单独跑：`npm run server`（只后端）、`npm run build`（只构建前端）。

最小可登录配置：`.env` 里设置 `PORT=3200`、`SESSION_SECRET`、至少一个静态账号密码
（如 `USER_PASSWORD_ADMIN=...`），并配好 `DB_*` 连接信息。

## 环境变量

`.env.example` 只给了核心几项，完整变量如下（未列在示例文件里的请自行补进 `.env`）：

| 变量 | 说明 |
|---|---|
| `PORT` | 服务端口。默认 3000；本地开发需设为 3200 以匹配 Vite 代理 |
| `SESSION_SECRET` | 会话密钥。**生产必须固定**，否则每次重启所有会话失效 |
| `SESSION_SECURE` | 设为 `true` 时强制仅 HTTPS 下发 cookie（生产 HTTPS 环境建议开启） |
| `USER_PASSWORD_<用户名大写>` | 静态账号密码，如 `USER_PASSWORD_ADMIN`。未配置则该账号无法登录 |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | MySQL 连接（未配置时默认 localhost / 3306 / root / 123456 / cstudy） |
| `SMTP_HOST` `SMTP_PORT` `SMTP_SECURE` `SMTP_USER` `SMTP_PASS` `SMTP_FROM` | 发送注册 / 找回密码验证码邮件；`SMTP_SECURE=true` 表示 SSL 直连（常见 465 端口） |

部署相关的凭据不要放进 `.env`：写在 `.deploy/deploy-config.json`（参考 `.deploy/deploy-config.example.json`，已 gitignore）。

⚠️ 密码一律从环境变量注入，**不要把明文写进 `config/users.js` 或任何提交文件**。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 后端 + Vite 并行启动 |
| `npm run server` | 只启动后端 |
| `npm run server:nodemon` | 只启动后端（改动自动重启） |
| `npm run check:vue` | 校验所有 Options API 组件「模板引用 × `setup()` return」是否对齐 |
| `npm run check:html` | 校验 `public/` 下所有静态页面：标签闭合、本地资源存在性、id 唯一性 |
| `npm run check` | 上面两项一起跑 |
| `npm run build` | 先跑 `npm run check`（prebuild 钩子），通过才 Vite 构建到 `dist/` |
| `npm run preview` | 本地预览构建产物 |
| `npm run deploy` | 构建 + 增量部署（后端源码 + 前端入口 / assets，不重启） |
| `npm run deploy:restart` | 构建 + 增量部署 + 重启 PM2 |
| `npm run deploy:full` | 构建 + 全量部署（完整 `dist/`）+ 重启 PM2 |

## 五个要注意的坑

1. **`dist/` 不是 `public/` 的替代品，是补充。**
   静态资源走 `public/`（`server.js` 的 `express.static`），构建产物走 `dist/`（`/assets` 由 `server.js` 显式映射，
   入口文件 `dist/index.html` / `dist/admin.html` 单独 `sendFile`）。
   2026-12-23 起 `vite.config.js` 设了 `build.copyPublicDir: false`，**`dist/` 里不再有 `public/` 的副本**
   （约 165M → 5~6M，`deploy:full` 上传包同步变小）。⚠️ 别改成 `publicDir: false` —— 那会连 dev server
   的静态服务一起关掉，本地 `npm run dev` 时 `/audio/`、`/image/` 等全部 404。
   代价：改了 `public/` 下的文件必须单独推（`node .deploy/push-dir.js public/xxx`），光推 `dist/` 线上不会变。

2. **Options API 的 `setup()` 没有编译期校验。**
   模板用到的每个标识符都必须出现在 `setup()` 末尾的 `return` 里，漏一个就是**静默 undefined**
   （按钮点不动 / 列表渲染成空 / 图标不显示），而构建和编辑器都不报错。
   所以 `npm run build` 前挂了 `prebuild` 钩子跑 `tools/check-vue-expose.cjs` —— 漏暴露会直接拦住构建，
   也就拦住了部署。改这类组件后手动跑一次 `npm run check:vue` 更快；急用想跳过就直接 `npx vite build`。

3. **`public/` 下的静态页完全不进构建，没有任何编译期校验。**
   Vite 不解析它们（`copyPublicDir: false` 后连复制都不做），改错一个标签、引用一个不存在的图片，
   **只有线上打开那一页才炸**。`tools/check-static-html.cjs`（已挂进 `prebuild`）会查标签闭合、
   本地 `src` / `href` 存在性、id 唯一性；它上线当天就抓到过图片路径多一层目录、`<symbol>` 重复这类问题。

4. **仓库是公开的，敏感内容靠 `.gitignore` 挡。**
   内容安全词表（`config/content-guard/*.txt`）、邀请码（`config/invite.json`）、`.env`、
   `.deploy/deploy-config.json` 都不提交，线上走 `.deploy/push-files.js` 推送。
   改 `.gitignore` 前想清楚这一点。

5. **`.gitignore` 的目录规则必须用前导 `/` 锚定根级。**
   写 `data/` 或 `dist/` 会匹配任意层级的同名目录；曾因此把 `frontend/src/data/` 整个忽略掉，
   导致 `badgeDefs.js` / `achievementImages.js` 从未进入版本库，别人 clone 后构建直接失败。
   现在统一写成 `/data/`、`/dist/`、`/public/dist/`、`/frontend/dist/`。

## 部署

- 完整教程（买域名 → 备案 → 服务器 → MySQL → PM2 → Nginx → HTTPS）见 [docs/DEPLOY.md](docs/DEPLOY.md)。
- 日常更新用 `npm run deploy` / `deploy:restart` / `deploy:full`，脚本读 `.deploy/deploy-config.json`，
  通过 SSH 推送；部署前会校验 `dist/` 必需入口是否齐全。
- `public/` 下的静态资源与 `knowledge/` 内容有独立推送脚本（`push-dir.js` / `push-knowledge.js` 等），
  不随 `dist/` 一起上传。

## 文档

- [docs/NAMING.md](docs/NAMING.md) —— 命名规范
- [docs/DEPLOY.md](docs/DEPLOY.md) —— 阿里云部署完整教程

## 许可证

[MIT](./LICENSE)
