# 研习室（Studying Web）

一个多站点的学习网站：目前有**英语语法**和 **C 语言**两个站点，账号按站点授权。
课程内容用 Markdown 写，后台可以在线增删改；前端是 Vue 3 单页应用，后端是 Express + MySQL。

## 技术栈

| 层 | 用什么 |
|---|---|
| 前端 | Vue 3 + Vue Router + Pinia，Vite 构建 |
| 后端 | Node.js + Express，EJS 只用于找回密码页 |
| 数据 | MySQL（mysql2/promise），用户存档存 JSON 字段 |
| 内容 | Markdown + gray-matter（front-matter 存元数据） |
| 部署 | PM2 + Nginx，脚本在 `.deploy/` |

## 四种前端形态（读这一节就够了）

同一个仓库里并存四种"页面"，**新功能该用哪一种，是这个项目最容易搞错的地方**：

| 形态 | 入口 | 产物 | 用在哪 |
|---|---|---|---|
| **主站 SPA** | `frontend/index.html` | `dist/index.html` + `dist/assets/` | 绝大多数学习者页面（首页/课程/背单词/设置…），Vue Router 管路由 |
| **独立入口 MPA** | `frontend/admin.html`<br>`frontend/vocabulary.html` | `dist/admin.html`<br>`dist/vocabulary.html` | 管理后台、背单词页。各自独立挂载，**不套 AppShell** |
| **纯静态页** | `public/*.html` | 原样发布，不经 Vite | 备考计划、思维导图、固定搭配、408 四个专栏讲次、C 语言试卷 |
| **微信小程序** | （小程序源码不在本仓库） | — | 后端只提供 `/api/mp` 接口（`routes/mpRouter.js`）+ 主题生成脚本 |

**选型规则**：能用主站 SPA 就用 SPA。只有三种情况例外——

1. 需要**完全独立**的 App 上下文（后台不想继承主站的 shell / 状态）→ 独立入口 MPA
2. 页面是**一次性的大块静态内容**、不需要登录态参与渲染 → 纯静态页
3. 小程序 → 走 `/api/mp`

⚠️ 纯静态页会被 `server.js` 里的守卫拦截（`/ds` `/cn` `/co` `/os` `/exam/clang` 需要管理员或已授权 clang 站点），新增静态页如果也要鉴权，**必须去 `server.js` 加守卫**，否则等于公开。

## 目录职责

```
├── server.js          Express 入口：安全头 / session / CSRF / 静态托管 / 路由挂载
├── frontend/          ★ 唯一该被 Vite 编译的源码
│   ├── index.html  admin.html  vocabulary.html    三个构建入口
│   └── src/
│       ├── pages/         一页一文件夹（HomeView.vue / CourseView.vue …）
│       │   └── admin/     后台，AdminApp.vue + 10 个子页面（无 views/ 这层）
│       ├── shell/         外壳：AppShell / 侧边栏 / 底部 tab / 新手引导
│       ├── components/    跨页复用组件（弹窗、卡片、返回顶部）
│       ├── stores/        Pinia：siteStore（站点配置）/ userStore（账号）
│       ├── api/           接口封装（http.js 统一带 CSRF token）
│       ├── hud/           悬浮挂件：专注时钟 / 音乐 / 等级徽章
│       ├── network/       网络异常与存档失败提示
│       ├── data/          静态数据表（徽章定义、成就图、课程模块、日历事件、408 目录）
│       ├── lib/           跨页逻辑（主题 / 路由跳转 / 提醒 / 背景 / Markdown 增强 / 图标 / 偏好）
│       ├── config/        纯常量开关（wordflashEntry）
│       └── assets/        字体
│
├── public/            ★ 不经构建、直接对外的静态文件
│   ├── wordbooks/         词库 JSON（22 个，共 68M）
│   ├── image/ audio/ video/   媒体资源
│   ├── ds/ co/ cn/ os/    408 四个专栏的独立讲次页
│   ├── exam/              C 语言试卷
│   └── *.html             备考计划 / 思维导图 / 固定搭配
│
├── routes/            路由。顶层 3 个 router（api / auth / mp）+ routes/admin/ 下 11 个模块
├── models/            数据访问层（xxxModel.js），7 个模块
├── db/                mysql.js 连接池与建表 + database.js（账号/存档/审计）
├── utils/             无状态工具：响应封装 / 邮箱验证码 / 小程序 HTML 转换 / 内容安全
├── middleware/        鉴权 / 管理员校验 / 请求日志 / async 错误包装
├── config/            配置。范式是「.js 存逻辑与默认值 + .json 存后台可改的数据」
├── knowledge/         ★ 课程内容源（Markdown），后台在线编辑的就是这里
│   ├── grammar/           英语语法站点内容
│   ├── clang/             C 语言站点内容
│   └── extension/  extension-mp/   拓展知识
├── views/             EJS 模板（只有 reset-password.ejs）
├── data/              运行时数据（用户存档、词表备份），已 gitignore
├── tools/             会重复跑的脚本（导入词表 / 生成主题 / 校验 / 截图）
├── .deploy/           部署与推送通道
├── archive/           历史归档（旧版静态页、已下线的词类内容副本）
├── docs/              文档
└── dist/              构建产物（已 gitignore，可随时删掉重建）
```

## 新文件放哪？

按顺序问自己，命中第一条就停：

1. **是文章/课程内容？** → `knowledge/<站点 key>/<章节>/`
2. **是一个页面？** → `frontend/src/pages/<页面名>/<页面名>View.vue`
3. **是跨页复用的 UI 块？** → `frontend/src/components/`
4. **是外壳的一部分（侧栏/顶栏/tab）？** → `frontend/src/shell/`
5. **是接口调用？** → `frontend/src/api/`
6. **是全局状态？** → `frontend/src/stores/`
7. **是静态数据表？** → `frontend/src/data/`
8. **是跨页逻辑（主题/跳转/提醒/背景/图标这类）？** → `frontend/src/lib/`
9. **是纯常量/开关？** → `frontend/src/config/`
10. **是图片/音频/视频/独立 html？** → `public/`
11. **是后端路由？** → `routes/`（后台的进 `routes/admin/`）
12. **是数据库操作？** → `models/`（按表/领域一个文件）
13. **是请求拦截逻辑？** → `middleware/`
14. **是配置？** → `config/`（可变数据写 `.json`，逻辑写 `.js`）
15. **是会重复跑的脚本？** → `tools/`，动词开头
16. **是一次性脚本？** → 做完直接删，别留在仓库里
    ⚠️ 2026-12-23 教训：归档目录曾让明文密码（管理员口令、生产库口令）随公开仓库外泄。
    「留着当历史参考」不值这个价——需要时从 git 历史里翻。
17. **是部署相关？** → `.deploy/`

命名规则见 [docs/NAMING.md](docs/NAMING.md)。

## 快速开始

```bash
# 1. 装依赖
npm install

# 2. 配置环境变量
cp .env.example .env        # 然后填真实值

# 3. 准备 MySQL（库不存在会自动建，表结构见 db/mysql.js）

# 4. 开发模式：后端 + Vite 同时起
npm run dev
```

- 后端：`http://localhost:3200`（`.env` 的 `PORT`，未设置时默认 3000）
- Vite：`http://localhost:5173`，已代理 `/api` `/app` `/reset-password` 到后端

单独跑：`npm run server`（只后端）、`npm run build`（只构建前端）。

## 环境变量

| 变量 | 说明 |
|---|---|
| `PORT` | 服务端口（默认 3000） |
| `SESSION_SECRET` | 会话密钥。**生产必须固定**，否则每次重启所有会话失效 |
| `USER_PASSWORD_<用户名大写>` | 静态账号密码，如 `USER_PASSWORD_ADMIN`。未配置则该账号无法登录 |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | MySQL 连接（未配置时用 localhost / 3306 / root / 123456 / cstudy） |

⚠️ 密码一律从环境变量注入，**不要把明文写进 `config/users.js` 或任何提交文件**。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run dev` | 后端 + Vite 并行启动 |
| `npm run server` / `npm run server:nodemon` | 只启动后端 |
| `npm run check:vue` | 校验所有 options-setup 组件的「模板引用 × `setup()` return」是否对齐 |
| `npm run check:html` | 校验 `public/` 下所有静态课件页：标签闭合、本地资源存在性、id 唯一性 |
| `npm run check` | 上面两项一起跑 |
| `npm run build` | 先跑 `check:vue` + `check:html`（prebuild 钩子），通过才 Vite 构建到 `dist/` |
| `npm run deploy` | 构建 + 增量部署 |
| `npm run deploy:restart` | 构建 + 部署 + 重启 PM2 |
| `npm run deploy:full` | 构建 + 全量部署 + 重启 |

## 四个要注意的坑

1. **`dist/` 不是 `public/` 的替代品，是补充。** 静态文件走 `public/`（`server.js` 的 `express.static`），
   打包产物走 `dist/assets/`（由 `server.js` 显式映射 `/assets`）。
   2026-12-23 起 `vite.config.js` 设了 `build.copyPublicDir: false`，**`dist/` 里不再有 `public/` 的副本**
   （165M → 5.4M，`deploy:full` 上传包同步变小）。⚠️ 别改成 `publicDir: false` —— 那会连 dev server
   的静态服务一起关掉，本地 `npm run dev` 时 `/audio/`、`/image/` 等全部 404。
   代价：改了 `public/` 下的文件必须单独 `node .deploy/push-dir.js public/xxx`，光推 `dist/` 线上不会变。

2. **options API 的 `setup()` 没有编译期校验。** 模板用到的每个标识符都必须出现在 `setup()` 末尾的 `return` 里，
   漏一个就是**静默 undefined**（按钮点不动 / 列表渲染成空 / 图标不显示），而构建和 lint 全绿。
   所以 `npm run build` 前挂了 `prebuild` 钩子跑 `tools/check-vue-expose.cjs` —— 漏暴露会直接拦住构建，
   也就拦住了部署。改这类组件后手动跑一次 `npm run check:vue` 更快；急用想跳过就直接 `npx vite build`。

3. **`public/` 下的课件页完全不进构建，没有任何机器校验。** Vite 不解析它们（`copyPublicDir: false` 后连复制都不做），
   改错一个标签、引用一个不存在的图片，**只有线上打开那一页才炸**。
   2026-12-23 加了 `tools/check-static-html.cjs` 并挂进 `prebuild`：查标签闭合、本地 `src`/`href` 存在性、id 唯一性。
   它上线当天就抓到两个真问题 —— `badge-system.html` 里 5 处图片路径多了一层 `badges/`（整页图片全坏），
   以及 `tasks.html` 里一对完全重复的 `<symbol>`。

4. **仓库是公开的，敏感内容靠 `.gitignore` 挡。** 词表（`config/content-guard/*.txt`）、邀请码（`config/invite.json`）、`.env` 都不提交，走 `.deploy/push-files.js` 推送。改 `.gitignore` 前想清楚这一点。

## 文档

- [docs/NAMING.md](docs/NAMING.md) —— 命名规范
- [docs/DEPLOY.md](docs/DEPLOY.md) —— 阿里云部署完整教程（买域名 → 备案 → PM2 → Nginx → HTTPS）

## 许可证

[MIT](./LICENSE)
