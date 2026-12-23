# 阿里云服务器部署教程（完整版）

> 适用范围：阿里云**轻量应用服务器**（Lightweight），Ubuntu 22.04，Node.js + Express 项目。
> 全程在 Windows 电脑上用 PowerShell 操作，命令可直接复制。

---

## 目录

1. [买域名](#1-买域名)
2. [买服务器](#2-买服务器)
3. [配置防火墙（安全组）](#3-配置防火墙安全组)
4. [远程连接服务器](#4-远程连接服务器)
5. [安装 Node.js](#5-安装-nodejs)
6. [拉取代码到服务器](#6-拉取代码到服务器)
7. [安装 MySQL（必装）](#65-安装-mysql必装不是可选)
8. [配置环境变量](#7-配置环境变量)
9. [安装 PM2 守护进程](#8-安装-pm2-守护进程)
10. [Nginx 反向代理](#9-nginx-反向代理)
11. [免费 HTTPS 证书](#10-免费-https-证书lets-encrypt)
12. [域名解析](#11-域名解析)
13. [ICP 备案（最花时间）](#12-icp-备案最花时间务必提前)
14. [验证与日常维护](#13-验证与日常维护)

---

## 1. 买域名

1. 打开阿里云 → 搜"**域名注册**" → [wanwang.aliyun.com](https://wanwang.aliyun.com)。
2. 搜索你想要的域名，推荐 `.com`（首年约 30-60 元）。
3. 加入购物车购买（选 1 年即可）。
4. **实名认证**：购买后进入"域名控制台" → 点你的域名 → "实名认证"，提交身份证信息。
   认证需几小时到 1 天，**不认证域名无法解析**。

## 2. 买服务器

1. 阿里云 → 搜"**轻量应用服务器**" → 进入产品页。
2. 选套餐：
   - **地域**：离你近的（如你人在上海选华东1-上海）。
   - **系统镜像**：选 **Ubuntu 22.04**（买后也可在控制台重装系统，不影响数据盘之外）。
   - **配置**：2 核 2G 起步（个人站够用），带宽 3-5 Mbps。
   - **时长**：新用户首次优惠常见"1 年 300 元内"，买 1 年最划算。
3. 付款后进入 **轻量服务器控制台**，看到你的服务器和公网 IP。
4. **设置 root 密码**：控制台点服务器 → 找到"重置密码"（或创建时就设置），记好。
5. 控制台 → 你的服务器 → 记下 **公网 IP**（形如 `123.45.67.89`）。

## 3. 配置防火墙（安全组）

轻量服务器在控制台管理防火墙（不是安全组，那属于 ECS）。

1. 控制台 → 你的服务器 → **防火墙** 标签页 → **添加规则**。
2. 确认已有这些规则（没有就加）：
   - 端口 `22`（SSH，协议 TCP）
   - 端口 `80`（HTTP）
   - 端口 `443`（HTTPS）
3. 个人站可额外临时放行 `3000`（测试用，上线后建议删掉或只留 80/443）。

## 4. 远程连接服务器

Windows 自带 SSH，直接 PowerShell 连：

```powershell
ssh root@<你的公网IP>
```

首次会提示确认指纹，输入 `yes`，然后输 root 密码。
看到 `root@xxx:~#` 提示符即成功。

> 如果 `ssh` 连不上：确认防火墙放行了 22 端口，且用的是公网 IP。

## 5. 安装 Node.js

阿里云 Ubuntu 默认源里的 Node 版本可能偏旧，用官方源装 Node 20：

```bash
# 1) 下载并启用 NodeSource 源（安装 Node 20 LTS）
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -

# 2) 安装
sudo apt-get install -y nodejs

# 3) 验证
node -v    # 应显示 v20.x
npm -v
```

## 6. 拉取代码到服务器

前提：代码已在 GitHub（前面已准备好）。

```bash
# 1) 安装 git（Ubuntu 通常自带，没有则装）
sudo apt-get install -y git

# 2) 建目录并克隆（目录名必须是 cstudy —— 部署脚本里写死了 /var/www/cstudy）
sudo mkdir -p /var/www
cd /var/www
sudo git clone https://github.com/<你的GitHub用户名>/<仓库名>.git cstudy
cd cstudy

# 3) 目录权限：让 node 进程能写（data/ 目录需要可写）
sudo chown -R $USER:$USER /var/www/cstudy

# 4) 安装依赖 + 构建
npm install
npm run build        # 产物在根目录 dist/（vite outDir），不是 public/
```

> 若 GitHub 克隆慢或失败，可改用国内镜像：
> `sudo git clone https://github.com.cnpmjs.org/<用户名>/<仓库名>.git cstudy`
> （或设置 `git config --global url."https://gitclone.com/github.com/".insteadOf "https://github.com/"`）

## 6.5 安装 MySQL（必装，不是可选）

**本项目强依赖 MySQL**，别跳过：

- 登录会话存在 MySQL 里（`server.js` 用 `express-mysql-session`），没有 MySQL **登录直接不可用**；
- 学习进度、词库进度等数据走 `db/mysql.js` + `models/*`，启动时会跑建库建表和迁移；
- 启动流程里 `await db.migrateFromJson()` 在 `app.listen()` **之前**，数据库连不上服务起不来。

```bash
# 1) 装 MySQL Server
sudo apt-get update
sudo apt-get install -y mysql-server

# 2) 启动并设开机自启
sudo systemctl start mysql
sudo systemctl enable mysql

# 3) 设 root 密码（把 <强密码> 换成你自己的）
sudo mysql -e "ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY '<强密码>'; FLUSH PRIVILEGES;"

# 4) 验证能连上
mysql -u root -p -e "SELECT VERSION();"
```

库不用手动建 —— `db/mysql.js` 的 `ensureDatabase()` 会 `CREATE DATABASE IF NOT EXISTS`，
建表也由代码完成（`createDatabaseTable: true` + 迁移脚本）。

## 7. 配置环境变量

```bash
# 1) 复制示例为 .env
cp .env.example .env

# 2) 编辑（用 nano，比 vi 好上手）
nano .env
```

在文件里填好这几项（**务必改**）：

- `SESSION_SECRET`：生成一个随机串，如 `openssl rand -hex 32` 的输出。
  服务器上没有 openssl 的话，随便打一段长乱码也行，但别用默认值。
- `USER_PASSWORD_<用户名全大写>`：**每个账号一个变量**，`config/users.js` 里有哪些账号就配哪些。
  目前只有 `ADMIN` 一个账号，所以是 `USER_PASSWORD_ADMIN`。改成强密码（别再用 admin123）。
  注意：账号增删改在 `config/users.js`，不是在这里。
- `PORT=3000`（保持，Nginx 会转发）。
- `SESSION_SECURE`：上线走 HTTPS 就设 `true`，本地 HTTP 调试设 `false`（否则 cookie 被浏览器拒收，登录态存不上）。
- `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME`：**MySQL 连接参数**，必须和上一步装的 MySQL 一致。
  不配会退回默认值（`localhost / 3306 / root / 123456 / cstudy`）——密码默认值是弱密码，别依赖它。
- `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` / `SMTP_SECURE`：
  邮箱验证码功能要用。不配则注册/找回密码等发信流程不可用。

保存：`Ctrl + O` 回车，再 `Ctrl + X` 退出。

## 8. 安装 PM2 守护进程

PM2 让 Node 进程崩溃自动重启、开机自启、日志管理。

```bash
# 1) 全局安装
sudo npm install -g pm2

# 2) 启动服务
pm2 start server.js --name cstudy

# 3) 查看状态
pm2 status

# 4) 保存进程列表 + 配置开机自启
pm2 save
pm2 startup
# 执行后它会在屏幕输出一条带 sudo 的命令，复制那条命令再执行一次，开机自启就生效了
```

常用命令：
```bash
pm2 logs cstudy        # 看日志
pm2 restart cstudy     # 重启
pm2 status           # 看状态
```

**验证服务本身能跑**：在服务器上 `curl http://localhost:3000`，应返回 HTML 或至少不报错。

## 9. Nginx 反向代理

把访问 `80 端口`的请求转发给 Node（3000 端口），这样域名直接访问、不用带端口号。

```bash
# 1) 安装 Nginx
sudo apt-get install -y nginx

# 2) 写站点配置
sudo nano /etc/nginx/sites-available/cstudy
```

粘贴以下内容（把 `你的域名.com` 换成你的域名）：

> ⚠️ **下面是「从零装机」的最小可用版，不是线上那份。**
> 线上实际跑的是 `/etc/nginx/conf.d/cstudy.conf`（2026-12-02 加固版 + 2026-12-23 补 gzip），
> 仓库里的 `.deploy/nginx-cstudy.conf` 是它的**逐字节副本**，两者正文完全一致。
> 线上比下面这段多出：限速（`limit_req` 20r/s、API 8r/s、`limit_conn` 30）、
> 扫描器 UA 拦截、注入特征拦截、隐藏文件拒绝、`server_tokens off`、
> Certbot HTTPS，以及 **80 端口直接返回 404**（全站强制 HTTPS）。
>
> 也就是说：`sites-available/` + `sites-enabled/` 这套路径**在这台机器上是空的**，
> 别去那儿找配置。
>
> 三处别漏：`client_max_body_size`（否则上传大文件直接 413）、
> `Upgrade`/`Connection` 头（WebSocket 需要）、`X-Forwarded-Proto`
> （`server.js` 里 `app.set('trust proxy', 1)` 靠它判断 HTTPS，缺了 secure cookie 会被拒收，登录后 CSRF 就崩）。
>
> **gzip 段是 2026-12-23 补的**：此前站点等于零压缩 —— `gzip on` 其实早就在
> `/etc/nginx/nginx.conf` 里（Ubuntu 默认），但 `gzip_types` 被注释掉，且 nginx 默认
> `gzip_proxied off`，而全站都是 `proxy_pass` 到 Node，所以**一点都没压**。
> 真正起作用的是补上的 `gzip_proxied any` + `gzip_types`。
> 实测 JS 6020 → 2682 字节（压 60%）。
> `server.js` 里那段 `compression` 中间件至今仍是注释状态，压缩统一交给 Nginx
> （别再两边都开，重复压缩白烧 CPU）。

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name 你的域名.com www.你的域名.com;

    client_max_body_size 50m;

    # ── gzip 压缩 ──
    # 只压文本类；mp3/mp4/png/webp/woff2 本身已压缩，再压纯浪费 CPU。
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types
        text/plain
        text/css
        text/javascript
        application/javascript
        application/json
        application/xml
        image/svg+xml;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

保存退出后：

```bash
# 3) 启用站点
sudo ln -s /etc/nginx/sites-available/cstudy /etc/nginx/sites-enabled/

# 4) 测试配置语法
sudo nginx -t

# 5) 重载 Nginx
sudo systemctl reload nginx
```

**验证**：此时访问 `http://<公网IP>`（不带端口），应能看到你的站点（若备案未通过，用 IP 访问 80 可能被限制，见第 12 节）。

**验证 gzip 生效**（在服务器上跑）：

```bash
# ⚠️ 线上 80 端口返回 404（全站强制 HTTPS），必须走 https 并加 -k 跳过自签校验
JS=$(ls /var/www/cstudy/dist/assets/*.js | head -1 | sed 's|^/var/www/cstudy/dist||')
curl -skI -H 'Accept-Encoding: gzip' "https://127.0.0.1$JS" | grep -i content-encoding
# 期望看到：content-encoding: gzip

# 对比压缩前后体积
A=$(curl -sk -H 'Accept-Encoding: identity' -o /dev/null -w '%{size_download}' "https://127.0.0.1$JS")
B=$(curl -sk -H 'Accept-Encoding: gzip'     -o /dev/null -w '%{size_download}' "https://127.0.0.1$JS")
echo "原始 $A 字节 → gzip $B 字节"
```

如果看到的是 `content-encoding: identity` 或没有这一行，说明 `gzip_types` 没匹配上，
检查该文件扩展名是否在列表里。

> 用 `http://127.0.0.1/...` 测会得到 404，容易误判成"gzip 没生效"——其实根本没到
> gzip 那一步。这条命令在 2026-12-23 之前写的正是 http 版本，是错的。

## 10. 免费 HTTPS 证书（Let's Encrypt）

```bash
# 1) 安装 certbot
sudo apt-get install -y certbot python3-certbot-nginx

# 2) 申请并自动配置证书
sudo certbot --nginx -d 你的域名.com -d www.你的域名.com
```

- 按提示填邮箱、同意条款。
- 选"是否重定向 HTTP→HTTPS"：选 `2`（重定向）。
- certbot 会自动改 Nginx 配置并续期（自带定时任务）。

**验证**：浏览器访问 `https://你的域名.com`，地址栏应有小锁。

## 11. 域名解析

1. 阿里云控制台 → 搜"**域名**" → **域名控制台**。
2. 点你的域名 → **解析**（或"解析设置"）。
3. 添加两条 **A 记录**：

| 记录类型 | 主机记录 | 记录值 | TTL |
|---|---|---|---|
| A | `@` | 你的公网 IP | 默认（600） |
| A | `www` | 你的公网 IP | 默认（600） |

4. 等待 5-30 分钟生效（或 `ping 你的域名` 看是否解析到你的 IP）。

## 12. ICP 备案（最花时间，务必提前）

**未备案的域名不能解析到国内服务器的 80/443 端口。** 备案是硬门槛。

1. 阿里云控制台 → 搜"**ICP 备案**" → 进入备案系统 → **开始备案**。
2. 按向导填写：
   - **域名**：选你买的域名。
   - **网站名称**：如"XX学习站"（不能含"中国/国家/论坛"等敏感词）。
   - **网站负责人**：填你本人信息（身份证 + 手机号）。
3. **人脸核验**：用手机支付宝/阿里云 App 扫码做人脸识别。
4. 提交后进入审核：
   - 阿里云初审：约 1 个工作日。
   - 管局审核：各省 3-20 个工作日不等（通常 1-2 周）。
5. 全程在备案控制台看进度，通过后会收到短信。

**备案期间怎么用**：
- 服务器已经可以跑，但域名没法绑 80/443。
- 可用 `http://<公网IP>:3000`（若防火墙放行了 3000）临时访问测试。
- 也可先不解析域名，直接在服务器本地 `curl http://localhost:3000` 验证服务正常。
- **建议现在就先提交备案**，等备案期间把代码、配置、HTTPS 都调好，备案一通过即可解析上线。

## 13. 验证与日常维护

**上线后检查清单**：
- [ ] `https://你的域名.com` 能打开、能登录
- [ ] 刷新页面登录态保持
- [ ] 完成一个章节，进度保存成功（MySQL 里 `SELECT * FROM user_data LIMIT 1;` 能看到变化）
- [ ] 关闭再重开服务器，`pm2 status` 里 cstudy 是 online（自启生效）

**日常命令**（都在服务器上）：
```bash
pm2 status                    # 服务状态
pm2 logs cstudy               # 看日志（排查 500 错误等）
pm2 restart cstudy            # 改完代码重启
sudo systemctl status nginx   # Nginx 状态
sudo certbot renew --dry-run  # 测试证书续期是否正常
```

**更新代码**（两种方式，二选一）：

**方式 A：本地推（项目实际在用的方式，推荐）**

在本地 Windows 上跑部署脚本，它会打包 → SFTP 上传 → 远端解压替换，不需要在服务器上 git pull：

```bash
npm run build                        # 先构建，产物在 dist/
node .deploy/push-front-dist.js      # 只推前端静态文件，不重启 pm2
node .deploy/push-front-dist.js --restart   # 改了 server.js / config 时才需要重启
```

| 脚本 | 作用 |
|---|---|
| `.deploy/push-front-dist.js` | **只推前端**（dist/），日常改页面用这个。默认不重启 |
| `.deploy/deploy.js` | 前端 + 后端源码一起推（会覆盖线上 routes/models 等） |
| `.deploy/deploy-frontend.js` | 前端增量包，入口清单与上面一致 |

三个脚本都做了三件保护：必需入口缺失直接 exit 1、远端旧 `dist/` 移成 `dist.bak`（可回滚）、
默认不重启 pm2。回滚：`ssh` 上去 `cd /var/www/cstudy && rm -rf dist && mv dist.bak dist`。

> ⚠️ 前端静态文件替换**不需要**重启 Node —— `express.static` / `sendFile` 每次读盘。
> 强制重启只会造成短暂服务中断。

### ⚠️ 改 `public/` 下的文件，光推 `dist/` 不够

`server.js` 的 `express.static(public)` 才是 `/audio/`、`/image/`、`/wordbooks/`、
`/exam/`、`/ds/` 这些路径的**实际来源**。

**2026-12-23 起 `dist/` 里已经完全没有 `public/` 的副本了** —— `vite.config.js` 设了
`build.copyPublicDir: false`，`dist` 从 165M 降到 5.4M，`deploy:full` 的上传包从
165M 降到 1.4M。改之前 `dist` 里那 159M 是 vite 顺手复制的冗余副本，线上从未读取。

> 为什么不用 `publicDir: false`：那会连 **dev server 的静态服务一起关掉**，
> 本地 `npm run dev` 时 `/audio/`、`/image/`、`/wordbooks/`、`/exam/` 全部 404
> （`server.proxy` 只代理了 `/api`、`/app`、`/reset-password`）。
> `build.copyPublicDir: false` 只影响构建产物，dev 照常服务。

所以只跑 `push-front-dist.js` 时：
- 改了 `frontend/src/**` → 有效（新 JS/CSS 在 `dist/assets/`）
- 改了 `public/**`（改名、换图、加课件页）→ **线上不会变**，必须单独推：

```bash
node .deploy/push-dir.js public/audio --dry    # 先看要传什么
node .deploy/push-dir.js public/audio          # 确认无误再真推
```

> `push-dir.js` **只覆盖同名文件，不删远端多出来的东西**。改名场景下旧文件会留在
> 服务器上变成孤儿（占空间，但不影响访问），需要时自己上服务器删。

**具体案例（2026-12-23，已完成）**：4 个 BGM 音频从 `After the Storm.mp3` 这类带空格/撇号的
名字改成了 `after-the-storm.mp3`。`noise.js` 随之改请求新文件名 —— 如果只推了
`dist/`（新 JS）而没推 `public/audio`（新文件），线上会 404，面板显示
「音频加载失败，请检查文件」。**改名必须两边一起推。**

实际处置顺序（顺序不能反）：
1. `push-dir.js public/audio` → 新旧文件并存，站点正常
2. `push-front-dist.js` → 线上 JS 切到新名（会自动把旧 `dist` 移成 `dist.bak` 可回滚）
3. 确认线上 JS 已不含旧名后，才把 4 个旧名 mp3 备份到
   `/var/www/cstudy/.deploy-backup/audio-old-20261223/`（33M）并从 `public/audio/` 移除

> 第 2 步之前删旧文件 = 背景音乐立刻 404。判断依据是 `grep -l '旧名.mp3' dist/assets/*.js`。
>
> 顺带一提：删掉旧名后请求它们会返回 **302 → 首页 HTML**，不是 404。
> 这是 `server.js` 兜底路由的行为（`app.get('*')` 把未命中路径重定向进 SPA），
> 排查时别被这个 302 误导。

**方式 B：服务器上拉**

```bash
# 本地改完并 git push 后，在服务器上：
cd /var/www/cstudy
git pull
npm install        # 如果有新依赖
npm run build      # 前端有改动才需要
pm2 restart cstudy
```

**备份数据（重要）**：

真实学习数据在 **MySQL**（`user_data` 表，按 用户名 × 站点 存），
`data/users/<用户>/c.json` 是迁移前的旧格式，现在不再写入 —— 只 `tar` 目录**备份不到数据**。

```bash
# 1) 备份 MySQL（必须）
mysqldump -u root -p --single-transaction --routines cstudy | gzip > backup-$(date +%F).sql.gz

# 2) 备份 data/ 里的非数据库内容（词库镜像、内容安全记录、VIP 配置等）
tar czf backup-data-$(date +%F).tgz data/
```

把生成的 `.sql.gz` 和 `.tgz` 下载到本地保存（可用 `scp` 或 WinSCP）。
项目里也有自带的备份：`db.backupDatabase()` 会把四张表的一致快照写成 `data/backups/backup-<时间戳>.json`
（可在后台管理页触发）。

---

## 常见问题

**Q: ssh 连不上？**
检查防火墙放行 22 端口；确认用公网 IP；确认 root 密码正确；阿里云轻量默认禁止密码登录的情况很少，若还不行到控制台"重置密码"。

**Q: npm install 报权限错误？**
确保执行了 `sudo chown -R $USER:$USER /var/www/cstudy`。

**Q: 域名解析了但访问不了？**
- 备案没通过 → 未备案域名无法用国内 80/443。
- 防火墙没放行 80/443。
- Nginx 配置没生效 → `sudo nginx -t` 先测语法，`sudo systemctl reload nginx` 重载。
- `pm2 status` 看 Node 是否在跑，`pm2 logs cstudy` 看有无报错。

**Q: 证书申请失败？**
先确保域名已解析到本服务器（`nslookup 你的域名` 返回你的 IP），再跑 certbot。

**Q: 要不要数据库？**
**必须要 MySQL**，见 6.5 节。会话存在 MySQL 里（没有它登录不可用），学习数据也在 MySQL 里，
启动时还会跑建库建表和迁移 —— 数据库连不上服务起不来。

**Q: 装完 MySQL，服务起不来 / 登录登不上？**
按顺序查：
- `pm2 logs cstudy` 看具体报错；
- `.env` 里的 `DB_PASSWORD` 是否和 MySQL root 密码一致（不配会退回默认 `123456`）；
- MySQL 是否在跑：`sudo systemctl status mysql`；
- `SESSION_SECURE` 是不是 `true` 但站点还在用 HTTP —— 浏览器会拒收 secure cookie，登录态存不上。
