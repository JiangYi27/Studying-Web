/**
 * 计算机基础知识 · 数据
 *
 * 结构：SECTIONS[] → 每个分区有 groups[] → 每个 group 有 items[]
 *   item（速查型）：{ k, v, note?, copy?, tags? }        k=键/命令，v=说明
 *   item（概念型）：{ term, what, so, avoid, tags? }      是什么 / 所以 / 别碰什么
 *
 * ⛔ 写作纪律（改动前先看）：
 *   · 速查型一条一行，正文不超过 40 字；「为什么」不放这里，指路到 /co /cn /os
 *   · 概念型每条 150~250 字，**必须有 so 和 avoid 两段**——只有定义等于没写
 *   · tags 放「中文别名 + 英文 + 拼音首字母」，让搜「运行」「run」「yx」都能命中
 */

export const SECTIONS = [
  /* ============================ 1. 快捷键 ============================ */
  {
    id: 'shortcut',
    name: '快捷键',
    short: '快捷键',
    icon: 'keyboard',
    desc: 'Windows 通用 · 只收「用了就回不去」的，不收冷门组合',
    groups: [
      {
        name: '窗口与系统',
        items: [
          { k: 'Win + R', v: '打开「运行」对话框', note: '输 cmd / calc / mspaint，是打开一切的最快入口', copy: 'Win+R', tags: ['运行', 'run', 'yx'] },
          { k: 'Win + E', v: '打开资源管理器', note: '任何地方都能按，比点任务栏快', copy: 'Win+E', tags: ['资源管理器', 'explorer', 'zyglq'] },
          { k: 'Win + D', v: '显示桌面 / 再按恢复', note: '临时藏窗口，比逐个最小化快', copy: 'Win+D', tags: ['桌面', 'desktop', 'zm'] },
          { k: 'Win + L', v: '锁屏', note: '离开座位必备，比关机快得多', copy: 'Win+L', tags: ['锁屏', 'lock', 'sp'] },
          { k: 'Win + I', v: '打开「设置」', note: 'Win10/11 的设置面板', copy: 'Win+I', tags: ['设置', 'settings', 'sz'] },
          { k: 'Win + S', v: '搜索（程序、文件、网页）', note: '直接输入就能找，Ctrl+S 是保存别搞混', copy: 'Win+S', tags: ['搜索', 'search', 'ss'] },
          { k: 'Win + X', v: '打开「高级用户菜单」', note: '设备管理器 / 磁盘管理 / 终端 都在这里，等于右键开始按钮', copy: 'Win+X', tags: ['高级菜单', 'winx', 'gjcj'] },
          { k: 'Win + Tab', v: '任务视图（所有窗口铺开）', note: '配合 Win+Ctrl+D 做虚拟桌面', copy: 'Win+Tab', tags: ['任务视图', 'taskview', 'rwst'] },
          { k: 'Alt + Tab', v: '切换窗口', note: '按住 Alt 连按 Tab 选；Alt+Shift+Tab 反向', copy: 'Alt+Tab', tags: ['切换窗口', 'switch', 'qhck'] },
          { k: 'Alt + F4', v: '关闭当前窗口', note: '在桌面上按 = 弹出关机对话框', copy: 'Alt+F4', tags: ['关闭', 'close', 'gb'] },
          { k: 'Ctrl + Shift + Esc', v: '直接打开任务管理器', note: '比 Ctrl+Alt+Del 再点一下快，卡死时最先按它', copy: 'Ctrl+Shift+Esc', tags: ['任务管理器', 'taskmgr', 'rwglq'] },
          { k: 'Win + Shift + S', v: '截图（可框选区域）', note: '截完进剪贴板，可直接粘贴；Win+PrtSc 是存成文件', copy: 'Win+Shift+S', tags: ['截图', 'screenshot', 'jt'] },
          { k: 'Win + V', v: '剪贴板历史', note: '第一次要手动开启；能翻出前面复制过的内容', copy: 'Win+V', tags: ['剪贴板', 'clipboard', 'jtb'] },
          { k: 'Win + Ctrl + D', v: '新建虚拟桌面', note: 'Win+Ctrl+←/→ 切换，Win+Ctrl+F4 关闭当前桌面', copy: 'Win+Ctrl+D', tags: ['虚拟桌面', 'virtual desktop', 'xnzm'] },
          { k: 'Win + ← / →', v: '窗口贴左 / 贴右半屏', note: '贴完再按 Win+↑/↓ 变四分之一屏，双屏写代码必备', copy: 'Win+←', tags: ['贴边', 'snap', 'tb'] },
          { k: 'Win + PrtSc', v: '全屏截图并存成文件', note: '自动存到「图片/屏幕截图」，不会只留在剪贴板', copy: 'Win+PrtSc', tags: ['截图存文件', 'printscreen', 'jt'] },
        ],
      },
      {
        name: '文件与编辑',
        items: [
          { k: 'Ctrl + C / V / X', v: '复制 / 粘贴 / 剪切', note: '剪切 = 复制 + 删除源文件', copy: 'Ctrl+C', tags: ['复制', 'copy', 'fz'] },
          { k: 'Ctrl + Z / Y', v: '撤销 / 重做', note: '在资源管理器里也能撤销「重命名」「删除」', copy: 'Ctrl+Z', tags: ['撤销', 'undo', 'cx'] },
          { k: 'Ctrl + A / S / F', v: '全选 / 保存 / 查找', note: 'Ctrl+F 在资源管理器里是搜索当前文件夹', copy: 'Ctrl+A', tags: ['全选', 'selectall', 'qx'] },
          { k: 'Ctrl + Shift + N', v: '新建文件夹', note: 'Win11 里同一个键在资源管理器也有效', copy: 'Ctrl+Shift+N', tags: ['新建文件夹', 'newfolder', 'xjjwjj'] },
          { k: 'F2', v: '重命名选中项', note: '重命名后按 Tab 可直接改下一个，批量改名很快', copy: 'F2', tags: ['重命名', 'rename', 'cmm'] },
          { k: 'Shift + Delete', v: '永久删除（不进回收站）', note: '⚠️ 删了就找不回来，U 盘上的删除本来就是永久的', copy: 'Shift+Delete', tags: ['永久删除', 'delete', 'y jsc'] },
          { k: 'Alt + Enter', v: '查看属性', note: '文件大小、路径、创建时间都在这里', copy: 'Alt+Enter', tags: ['属性', 'properties', 'sx'] },
          { k: 'Ctrl + 滚轮', v: '放大 / 缩小图标', note: '在资源管理器里改视图大小，不用进菜单', copy: 'Ctrl+滚轮', tags: ['图标大小', 'zoom', 'tbdz'] },
        ],
      },
      {
        name: '浏览器',
        items: [
          { k: 'Ctrl + T / W', v: '新建标签页 / 关闭当前标签页', note: 'Ctrl+W 手滑关错了？看下一条', copy: 'Ctrl+T', tags: ['标签页', 'tab', 'bqy'] },
          { k: 'Ctrl + Shift + T', v: '恢复刚关闭的标签页', note: '连按能一路往回恢复，最救命的快捷键之一', copy: 'Ctrl+Shift+T', tags: ['恢复标签', 'restore tab', 'hf'] },
          { k: 'Ctrl + Shift + N', v: '无痕 / 隐私窗口', note: '不记录历史，但不等于「隐身」——网络侧照样能看到', copy: 'Ctrl+Shift+N', tags: ['无痕', 'incognito', 'wh'] },
          { k: 'Ctrl + L', v: '光标跳到地址栏', note: '等价于 F6，改网址不用鼠标', copy: 'Ctrl+L', tags: ['地址栏', 'address', 'dzl'] },
          { k: 'Ctrl + Shift + Delete', v: '打开「清除浏览数据」', note: '清缓存、Cookie 的标准入口', copy: 'Ctrl+Shift+Delete', tags: ['清除数据', 'cleardata', 'qcsj'] },
          { k: 'F12', v: '开发者工具（Network / Console）', note: '看接口返回、看报错，调试前端第一件事', copy: 'F12', tags: ['开发者工具', 'devtools', 'kfz'] },
          { k: 'Ctrl + F', v: '页内查找', note: '长文档、长报错里定位关键词', copy: 'Ctrl+F', tags: ['页内查找', 'find', 'ync'] },
        ],
      },
      {
        name: '编辑器（VS Code / Dev-C++）',
        items: [
          { k: 'Ctrl + /', v: '注释 / 取消注释当前行', note: '选中多行后按，整块注释', copy: 'Ctrl+/', tags: ['注释', 'comment', 'zs'] },
          { k: 'Ctrl + P', v: '按文件名快速打开（VS Code）', note: '比在侧栏里翻快十倍', copy: 'Ctrl+P', tags: ['快速打开', 'quickopen', 'ksdk'] },
          { k: 'Ctrl + Shift + P', v: '命令面板（VS Code）', note: '忘了快捷键就搜命令名', copy: 'Ctrl+Shift+P', tags: ['命令面板', 'command', 'mlmb'] },
          { k: 'F9 / F5', v: '打断点 / 开始调试', note: '调试比 printf 高效得多，值得专门学一次', copy: 'F9', tags: ['断点', 'debug', 'dd'] },
          { k: 'Ctrl + Shift + B', v: '运行构建任务（VS Code）', note: '配置好后一键编译，不用切终端', copy: 'Ctrl+Shift+B', tags: ['构建', 'build', 'gj'] },
        ],
      },
    ],
  },

  /* ============================ 2. Win+R ============================ */
  {
    id: 'run',
    name: 'Win+R 与系统命令',
    short: 'Win+R 命令',
    icon: 'terminal',
    desc: '一个输入框打开半个 Windows · 每条都标「打开什么 / 什么时候用」',
    groups: [
      {
        name: '命令行与常用程序',
        items: [
          { k: 'cmd', v: '命令提示符（CMD）', note: '最常用的入口，后面第三区全是它的命令', copy: 'cmd', tags: ['命令提示符', 'terminal', 'mlts'] },
          { k: 'powershell', v: 'PowerShell', note: '比 CMD 强，支持对象和管道', copy: 'powershell', tags: ['powershell', 'ps'] },
          { k: 'wt', v: 'Windows Terminal（Win11）', note: '多标签终端，比 cmd 好看也好用', copy: 'wt', tags: ['终端', 'terminal', 'zd'] },
          { k: 'calc', v: '计算器', note: '有程序员模式：可直接看二进制/十六进制', copy: 'calc', tags: ['计算器', 'calculator', 'jsq'] },
          { k: 'notepad', v: '记事本', note: '改配置、看日志最轻量', copy: 'notepad', tags: ['记事本', 'notepad', 'jsb'] },
          { k: 'mspaint', v: '画图', note: '临时裁图、标重点够用', copy: 'mspaint', tags: ['画图', 'paint', 'ht'] },
          { k: 'explorer', v: '资源管理器', note: '`explorer .` 可打开当前目录', copy: 'explorer', tags: ['资源管理器', 'explorer', 'zyglq'] },
          { k: 'charmap', v: '字符映射表', note: '查某个字符的 Unicode 编码，写编码相关代码时有用', copy: 'charmap', tags: ['字符映射', 'charmap', 'zfy s'] },
        ],
      },
      {
        name: '系统设置（控制面板 / .cpl）',
        items: [
          { k: 'control', v: '控制面板', note: 'Win11 里设置应用没覆盖到的功能还在这里', copy: 'control', tags: ['控制面板', 'controlpanel', 'kzmb'] },
          { k: 'appwiz.cpl', v: '程序和功能（卸载软件）', note: '卸载残留、看装了什么，比设置里全', copy: 'appwiz.cpl', tags: ['卸载', 'uninstall', 'xz'] },
          { k: 'sysdm.cpl', v: '系统属性（环境变量在这里）', note: '高级 → 环境变量，配 PATH 的入口', copy: 'sysdm.cpl', tags: ['系统属性', 'system', 'x tsx'] },
          { k: 'powercfg.cpl', v: '电源选项', note: '改睡眠、高性能模式', copy: 'powercfg.cpl', tags: ['电源', 'power', 'dy'] },
          { k: 'ncpa.cpl', v: '网络连接（网卡列表）', note: '改 IP、看网线有没有插好、禁用网卡', copy: 'ncpa.cpl', tags: ['网络连接', 'network', 'wllj'] },
          { k: 'desk.cpl', v: '显示设置', note: '分辨率、缩放、多屏', copy: 'desk.cpl', tags: ['显示', 'display', 'xs'] },
          { k: 'firewall.cpl', v: 'Windows 防火墙', note: '端口连不上、程序被拦，先看这里', copy: 'firewall.cpl', tags: ['防火墙', 'firewall', 'fhq'] },
          { k: 'netplwiz', v: '用户账户（改自动登录）', note: '想取消开机输密码就在这里', copy: 'netplwiz', tags: ['用户账户', 'user', 'yhzh'] },
        ],
      },
      {
        name: '管理工具（.msc）',
        items: [
          { k: 'devmgmt.msc', v: '设备管理器', note: '看驱动有没有黄色感叹号', copy: 'devmgmt.msc', tags: ['设备管理器', 'devicemanager', 'sbglq'] },
          { k: 'diskmgmt.msc', v: '磁盘管理', note: '分区、格式化、改盘符、看磁盘占用', copy: 'diskmgmt.msc', tags: ['磁盘管理', 'disk', 'cpgl'] },
          { k: 'services.msc', v: '服务', note: 'MySQL、pm2 这类后台程序都在这里启停', copy: 'services.msc', tags: ['服务', 'service', 'fw'] },
          { k: 'taskschd.msc', v: '任务计划程序', note: '定时任务；开机自启的另一半藏在这里', copy: 'taskschd.msc', tags: ['计划任务', 'schedule', 'jh rw'] },
          { k: 'eventvwr.msc', v: '事件查看器', note: '蓝屏、崩溃、服务启动失败的真实原因在这一页', copy: 'eventvwr.msc', tags: ['事件查看器', 'eventlog', 'sjckq'] },
          { k: 'compmgmt.msc', v: '计算机管理（上面几个的合集）', note: '一个窗口看全，省得来回开', copy: 'compmgmt.msc', tags: ['计算机管理', 'compmgmt', 'jsjgl'] },
          { k: 'resmon', v: '资源监视器', note: '比任务管理器细：看哪个进程在读写磁盘、占哪个端口', copy: 'resmon', tags: ['资源监视器', 'resource', 'zyjsq'] },
          { k: 'perfmon', v: '性能监视器', note: '长期采样 CPU/内存曲线，排查「时不时卡一下」', copy: 'perfmon', tags: ['性能监视器', 'performance', 'xnjsq'] },
        ],
      },
      {
        name: '信息与工具',
        items: [
          { k: 'regedit', v: '注册表编辑器', note: '⚠️ 改之前先「文件 → 导出」备份，或建还原点', copy: 'regedit', tags: ['注册表', 'registry', 'zc b'] },
          { k: 'msconfig', v: '系统配置（安全模式启动）', note: '进不去系统时用「引导 → 安全启动」', copy: 'msconfig', tags: ['系统配置', 'msconfig', 'xtpz'] },
          { k: 'msinfo32', v: '系统信息', note: '看 CPU 型号、内存大小、BIOS 版本', copy: 'msinfo32', tags: ['系统信息', 'sysinfo', 'xtxx'] },
          { k: 'dxdiag', v: 'DirectX 诊断', note: '看显卡型号和显存，玩游戏/装显卡驱动用', copy: 'dxdiag', tags: ['显卡', 'directx', 'xk'] },
          { k: 'winver', v: 'Windows 版本号', note: '报 bug 时对方第一个问的就是这个', copy: 'winver', tags: ['版本', 'version', 'bb'] },
          { k: 'cleanmgr', v: '磁盘清理', note: '清临时文件、旧系统备份（能腾出好几 GB）', copy: 'cleanmgr', tags: ['磁盘清理', 'cleanup', 'cpql'] },
          { k: 'optionalfeatures', v: '启用或关闭 Windows 功能', note: '.NET、WSL、Hyper-V 都在这里装', copy: 'optionalfeatures', tags: ['windows功能', 'features', 'gn'] },
          { k: 'mstsc', v: '远程桌面连接', note: '连另一台 Windows，机房/实验室常用', copy: 'mstsc', tags: ['远程桌面', 'rdp', 'ycmz'] },
          { k: 'osk', v: '屏幕键盘', note: '键盘坏了应急，或演示时不想显示按键', copy: 'osk', tags: ['屏幕键盘', 'keyboard', 'pmj p'] },
          { k: 'magnify', v: '放大镜', note: '演示代码、看小字', copy: 'magnify', tags: ['放大镜', 'magnifier', 'fdj'] },
        ],
      },
    ],
  },

  /* ============================ 3. 终端 ============================ */
  {
    id: 'shell',
    name: '终端与命令行',
    short: '命令行',
    icon: 'circle-chevron-right',
    desc: 'C 学生天天要编译 · 含「怎么在某个文件夹直接开终端」',
    groups: [
      {
        name: '在指定目录打开终端（最常问）',
        items: [
          { k: '地址栏输 cmd', v: '在资源管理器地址栏输 cmd 回车', note: '最稳的一招：路径自动就是这个文件夹', copy: 'cmd', tags: ['打开终端', 'cd here', 'dkzd'] },
          { k: 'Shift + 右键', v: '空白处 Shift+右键 → 「在此处打开 PowerShell 窗口」', note: 'Win11 要先点「显示更多选项」', copy: 'Shift+右键', tags: ['右键菜单', 'contextmenu', 'yjcd'] },
          { k: '资源管理器路径前加 cmd', v: '选中路径后直接输 cmd 覆盖', note: 'Ctrl+L 选中路径 → 输 cmd → 回车', copy: 'cmd', tags: ['快速打开', 'quick', 'ks'] },
        ],
      },
      {
        name: 'CMD 常用命令',
        items: [
          { k: 'dir /a', v: '列目录（含隐藏文件）', note: '/a 显示隐藏，/s 递归子目录', copy: 'dir /a', tags: ['列目录', 'list', 'lml'] },
          { k: 'cd 路径', v: '切换目录', note: 'cd.. 上一级；cd\\ 回盘根；直接输 D: 是切盘', copy: 'cd', tags: ['切换目录', 'changedir', 'q hml'] },
          { k: 'type 文件', v: '打印文件内容', note: '看小文本文件；大文件别用，会刷屏', copy: 'type', tags: ['查看文件', 'cat', 'ckwj'] },
          { k: 'findstr "关键字" 文件', v: '在文件里搜字符串', note: '相当于 Linux 的 grep，配 type/管道用', copy: 'findstr', tags: ['搜索', 'grep', 'ss'] },
          { k: 'tasklist', v: '列出所有进程', note: '找 PID、看某个程序在不在跑', copy: 'tasklist', tags: ['进程列表', 'ps', 'jclb'] },
          { k: 'taskkill /PID 1234 /F', v: '强杀进程', note: '程序卡死时用，/F 强制；也可 /IM 名字.exe', copy: 'taskkill /PID 1234 /F', tags: ['杀进程', 'kill', 'sjc'] },
          { k: 'ipconfig /all', v: '看本机 IP / MAC / 网关 / DNS', note: '网络问题第一步，比翻设置快', copy: 'ipconfig /all', tags: ['查看IP', 'ipconfig', 'ckip'] },
          { k: 'ping 地址', v: '测试连通性', note: 'ping 不通 ≠ 网站挂了，也可能是对方禁 ping', copy: 'ping', tags: ['测连通', 'ping', 'ctl'] },
          { k: 'tracert 地址', v: '看经过哪些路由', note: '能看出卡在第几跳，判断是本地还是对方的问题', copy: 'tracert', tags: ['路由追踪', 'trace', 'lyzz'] },
          { k: 'where 程序名', v: '查程序装在哪', note: '报「不是内部或外部命令」时用它确认到底有没有', copy: 'where', tags: ['查找程序', 'which', 'czcx'] },
          { k: 'cls', v: '清屏', note: '输出太多看不清时', copy: 'cls', tags: ['清屏', 'clear', 'qp'] },
          { k: 'echo %PATH%', v: '打印 PATH 变量', note: '一行一条，确认某个目录在不在里面', copy: 'echo %PATH%', tags: ['环境变量', 'path', 'hjbl'] },
          { k: 'mkdir / del / copy / move / ren', v: '建目录 / 删文件 / 复制 / 移动 / 改名', note: 'del 不确认直接删，且**不进回收站**', copy: 'mkdir', tags: ['文件操作', 'fileops', 'wjcz'] },
        ],
      },
      {
        name: '管道与重定向',
        items: [
          { k: '命令A | 命令B', v: '把 A 的输出当 B 的输入', note: '如 dir | findstr ".c" —— 只列出 .c 文件', copy: '|', tags: ['管道', 'pipe', 'gd'] },
          { k: '> 文件', v: '覆盖写入', note: '⚠️ 目标文件原内容会**直接没了**', copy: '>', tags: ['重定向', 'redirect', 'zdx'] },
          { k: '>> 文件', v: '追加写入', note: '保留原内容，日志常用', copy: '>>', tags: ['追加', 'append', 'zj'] },
          { k: '2>&1', v: '把错误输出也并进标准输出', note: '程序 x.c > log.txt 2>&1 才能把编译错误一起存下来', copy: '2>&1', tags: ['错误流', 'stderr', 'cw'] },
          { k: '命令A && 命令B', v: 'A 成功才执行 B', note: 'gcc x.c -o x && x.exe —— 编不过就不运行', copy: '&&', tags: ['串联', 'and', 'cl'] },
        ],
      },
      {
        name: 'gcc 常用参数',
        items: [
          { k: 'gcc x.c -o x', v: '编译并链接成可执行文件', note: '不带 -o 会生成 a.exe（Windows）/ a.out（Linux）', copy: 'gcc x.c -o x', tags: ['编译', 'compile', 'by'] },
          { k: 'gcc -c x.c', v: '只编译成目标文件 .o/.obj', note: '不链接，多文件项目分步编译时用', copy: 'gcc -c', tags: ['目标文件', 'object', 'mbwj'] },
          { k: 'gcc -Wall -Wextra', v: '打开几乎所有警告', note: '⚠️ 必加。未初始化、符号比较、隐式声明全靠它', copy: '-Wall -Wextra', tags: ['警告', 'warning', 'jg'] },
          { k: 'gcc -std=c99', v: '指定语言标准', note: '教材代码多是 C99；默认标准因编译器而异', copy: '-std=c99', tags: ['标准', 'standard', 'bz'] },
          { k: 'gcc -g', v: '带调试信息', note: '不加 -g 的断点会跳行、看不到变量，调试必加', copy: '-g', tags: ['调试', 'debug', 'ts'] },
          { k: 'gcc -E / -S', v: '只到预处理 / 只到汇编', note: '-E 看宏展开后的代码，-S 看生成的汇编', copy: '-E', tags: ['预处理', 'preprocess', 'ycl'] },
          { k: 'gcc -O0 / -O2', v: '关闭 / 打开优化', note: '同一份代码两个等级下结果不同 = 有 UB', copy: '-O0', tags: ['优化', 'optimize', 'yh'] },
          { k: 'gcc -I 目录', v: '额外头文件搜索路径', note: '-L 是库目录，-l（小写 L）指定库名', copy: '-I', tags: ['头文件', 'include', 'twj'] },
          { k: 'gcc -lm', v: '链接数学库', note: '用了 sqrt/pow 却报 undefined reference 就是少了它；且要写在源文件之后', copy: '-lm', tags: ['数学库', 'math', 'sxk'] },
          { k: 'gcc -fsanitize=address,undefined', v: '开内存与 UB 检查', note: '越界、use-after-free、溢出、移位越界都能当场报出来', copy: '-fsanitize=address,undefined', tags: ['检查', 'sanitizer', 'jc'] },
        ],
      },
    ],
  },

  /* ============================ 4. 进制与数值 ============================ */
  {
    id: 'radix',
    name: '进制与数值',
    short: '进制',
    icon: 'hashtag',
    desc: '四种进制互转 · C 里的写法 · 2 的幂速记',
    groups: [
      {
        name: '四种进制与 C 的写法',
        items: [
          { k: '十进制', v: '日常写法，C 里无前缀', note: 'printf 用 %d（有符号）/ %u（无符号）', copy: '123', tags: ['十进制', 'decimal', 'sjz'] },
          { k: '0x1F', v: '十六进制（前缀 0x）', note: '内存地址、颜色、字节值都用它；printf 用 %x / %X', copy: '0x', tags: ['十六进制', 'hex', 'sljz'] },
          { k: '017', v: '八进制（前缀 0）', note: '⚠️ 前面加个 0 就是八进制，018 是**非法**的', copy: '0', tags: ['八进制', 'octal', 'bjz'] },
          { k: '0b1010', v: '二进制（C23 / C++14 起支持）', note: 'C99 不支持，要写就用宏或直接算值', copy: '0b', tags: ['二进制', 'binary', 'ejz'] },
          { k: '1e3 / 1.5e-3', v: '科学计数法（浮点）', note: '1e3 = 1000.0，是 double 不是 int', copy: '1e3', tags: ['科学计数', 'scientific', 'kxjs'] },
          { k: '%#x', v: '带 0x 前缀输出十六进制', note: '%#o 同理带 0 前缀；调试打印很方便', copy: '%#x', tags: ['格式符', 'format', 'gsf'] },
        ],
      },
      {
        name: 'printf / scanf 格式符',
        items: [
          { k: '%d / %i', v: '有符号十进制整数', note: 'int；long 用 %ld，long long 用 %lld', copy: '%d', tags: ['整数', 'int', 'zs'] },
          { k: '%u', v: '无符号十进制', note: '同一个位串用 %d 和 %u 打出来是两个数', copy: '%u', tags: ['无符号', 'unsigned', 'wfh'] },
          { k: '%x / %X', v: '十六进制（小写 / 大写）', note: '看内存、看字节值必用', copy: '%x', tags: ['十六进制', 'hex', 'sljz'] },
          { k: '%o', v: '八进制', note: '权限位、老代码里会出现', copy: '%o', tags: ['八进制', 'octal', 'bjz'] },
          { k: '%c / %s', v: '单个字符 / 字符串', note: '%s 靠 \'\\0\' 判结尾，没有就一路读飞', copy: '%s', tags: ['字符', 'char', 'zf'] },
          { k: '%f / %lf', v: 'float / double', note: 'printf 里 %f 可打 double；scanf 里必须 %lf', copy: '%f', tags: ['浮点', 'float', 'fd'] },
          { k: '%zu', v: 'size_t（sizeof 的返回值）', note: '⚠️ 用 %d 打 sizeof 是错的，32/64 位下结果不同', copy: '%zu', tags: ['sizeof', 'sizet', 'dx'] },
          { k: '%p', v: '指针地址', note: '打印地址用它，别用 %x', copy: '%p', tags: ['指针', 'pointer', 'zz'] },
        ],
      },
      {
        name: '手算转换四法',
        items: [
          { k: '二 → 十', v: '按位权相加', note: '1011 = 8+0+2+1 = 11；从右往左第 n 位权重是 2ⁿ⁻¹', copy: '', tags: ['二进制转十进制', 'bin2dec', 'ezs'] },
          { k: '十 → 二', v: '除 2 取余，倒着读', note: '43 → 43/2=21余1, 21/2=10余1, 10/2=5余0, 5/2=2余1, 2/2=1余0, 1/2=0余1 → 101011', copy: '', tags: ['十进制转二进制', 'dec2bin', 'sez'] },
          { k: '二 ↔ 十六', v: '每 4 位一组', note: '1011 0010 = B2；小数点后同样每 4 位一组，从前往后', copy: '', tags: ['二进制十六进制', 'bin2hex', 'esl'] },
          { k: '二 ↔ 八', v: '每 3 位一组', note: '101 100 010 = 542；和十六进制只差分组宽度', copy: '', tags: ['二进制八进制', 'bin2oct', 'eb'] },
        ],
      },
      {
        name: '2 的幂与边界值',
        items: [
          { k: '2¹⁰ = 1024', v: '≈ 千（K）', note: '所以 1 KB = 1024 B，不是 1000', copy: '1024', tags: ['千', 'kilo', 'q'] },
          { k: '2¹⁶ = 65536', v: '≈ 6.5 万', note: '16 位无符号能表示 0~65535', copy: '65536', tags: ['六万', '65536', 'lw'] },
          { k: '2²⁰ ≈ 104 万', v: '≈ 兆（M）', note: '1 MB ≈ 100 万字节', copy: '1048576', tags: ['兆', 'mega', 'z'] },
          { k: '2³¹−1 = 2147483647', v: 'int 的最大值（32 位）', note: 'INT_MAX；再加 1 就溢出（有符号是 UB）', copy: '2147483647', tags: ['INT_MAX', 'intmax', 'zdz'] },
          { k: '2³²−1 = 4294967295', v: 'unsigned int 的最大值', note: '无符号溢出会回绕到 0，是**有定义**的', copy: '4294967295', tags: ['UINT_MAX', 'uintmax', 'wfh'] },
          { k: '1 KB vs 1 KiB', v: '1000 B vs 1024 B', note: '硬盘厂用十进制（1 TB = 10¹²），系统显示二进制 → 买 1 TB 只看到 931 GB', copy: '', tags: ['单位', 'unit', 'dw'] },
          { k: '0xFF / 0xFFFF', v: '常用掩码', note: 'x & 0xFF 取低 8 位；x & 0x0F 取低 4 位', copy: '0xFF', tags: ['掩码', 'mask', 'ym'] },
        ],
      },
    ],
  },

  /* ============================ 5. 原码·反码·补码 ============================ */
  {
    id: 'twos',
    name: '原码 · 反码 · 补码',
    short: '原码补码',
    icon: 'plus-minus',
    desc: '只给表和结论，不推导 · 想看「为什么」去 计算机组成原理 · 数据表示',
    groups: [
      {
        name: '三种码与互转',
        items: [
          { k: '原码', v: '最高位当符号位，其余是绝对值的二进制', note: '最直观，但 0 有两种写法（+0 / −0），且不能直接相加', copy: '', tags: ['原码', 'sign-magnitude', 'ym'] },
          { k: '反码', v: '正数同原码；负数 = 原码除符号位外逐位取反', note: '只是个过渡角色，实际很少直接存', copy: '', tags: ['反码', 'ones complement', 'fm'] },
          { k: '补码', v: '正数同原码；负数 = 反码 + 1', note: '现代计算机**一律用补码**存整数，因为加减法能统一', copy: '', tags: ['补码', 'twos complement', 'bm'] },
          { k: '正数', v: '三码完全相同', note: '+5 的 8 位三码都是 0000 0101', copy: '', tags: ['正数', 'positive', 'zs'] },
          { k: '负数取补码', v: '写出绝对值 → 全部取反 → 加 1', note: '−37：37=0010 0101 → 取反 1101 1010 → 加 1 = 1101 1011（0xDB）', copy: '', tags: ['负数', 'negative', 'fs'] },
          { k: '补码还原', v: '减 1 → 全部取反 → 加负号', note: '或者更快：**右起第一个 1 及其右边不动，左边全翻**', copy: '', tags: ['还原', 'decode', 'hy'] },
        ],
      },
      {
        name: '范围与溢出',
        items: [
          { k: '8 位', v: '−128 ~ 127', note: '无符号 0~255；补码比原码**多一个负数**（−128 没有原码）', copy: '', tags: ['8位', '8bit', 'bw'] },
          { k: '16 位', v: '−32768 ~ 32767', note: '无符号 0~65535', copy: '', tags: ['16位', '16bit', 'sw'] },
          { k: '32 位', v: '−2147483648 ~ 2147483647', note: '这就是 INT_MIN / INT_MAX', copy: '', tags: ['32位', '32bit', 'sw'] },
          { k: '64 位', v: '约 ±9.22 × 10¹⁸', note: 'long long 的范围；20! 是它装得下的极限附近', copy: '', tags: ['64位', '64bit', 'lw'] },
          { k: 'n 位通式', v: '补码 −2ⁿ⁻¹ ~ 2ⁿ⁻¹−1；无符号 0 ~ 2ⁿ−1', note: '不用背表，记住这个式子自己算', copy: '', tags: ['通式', 'formula', 'ts'] },
          { k: '溢出判断（双符号位）', v: '两个符号位 01 = 正溢，10 = 负溢', note: '00 和 11 都正常', copy: '', tags: ['溢出', 'overflow', 'yc'] },
          { k: 'CF vs OF', v: 'CF 管无符号，OF 管有符号', note: '5+3 在 4 位里 CF=0 但 OF=1（8 > 7）；**进位 ≠ 溢出**', copy: '', tags: ['标志位', 'flags', 'bzw'] },
        ],
      },
      {
        name: '移位',
        items: [
          { k: 'x << n', v: '左移 n 位，低位补 0', note: '等价于乘 2ⁿ，但**溢出就丢位**，有符号溢出是 UB', copy: '<<', tags: ['左移', 'shl', 'zy'] },
          { k: '算术右移 x >> n', v: '高位补**符号位**', note: '−7 >> 1 = −4（不是 −3）：补码右移是向下取整，和除法不同', copy: '>>', tags: ['算术右移', 'shr', 'ssy'] },
          { k: '逻辑右移', v: '高位补 0（无符号类型才这么做）', note: '把 int 强转 unsigned 再右移，就是逻辑右移', copy: '(unsigned)x >> n', tags: ['逻辑右移', 'lsr', 'ljy'] },
          { k: '移位越界', v: '移位数 ≥ 类型宽度是 UB', note: '1 << 32 不是 0，是未定义；x << −1 也是', copy: '', tags: ['移位', 'shift', 'yw'] },
        ],
      },
      {
        name: '位运算技巧',
        items: [
          { k: '& | ^ ~', v: '与 / 或 / 异或 / 取反', note: '^ 相同为 0，不同为 1；~ 是逐位取反（不是取负）', copy: '&', tags: ['位运算', 'bitwise', 'wys'] },
          { k: 'x & 1', v: '判断奇偶', note: '结果为 1 是奇数；比 x % 2 快，且对负数也对', copy: 'x & 1', tags: ['奇偶', 'parity', 'jo'] },
          { k: 'x & (1 << n)', v: '取第 n 位（0 起）', note: '结果非 0 说明这一位是 1', copy: 'x & (1 << n)', tags: ['取位', 'getbit', 'qw'] },
          { k: 'x | (1 << n)', v: '把第 n 位置 1', note: '不影响其他位', copy: 'x | (1 << n)', tags: ['置位', 'setbit', 'zw'] },
          { k: 'x & ~(1 << n)', v: '把第 n 位清 0', note: '注意 ~ 的优先级比 & 高，括号不能省', copy: 'x & ~(1 << n)', tags: ['清位', 'clearbit', 'qw'] },
          { k: 'x & (x - 1)', v: '去掉最低位的 1', note: '数 1 的个数（Brian Kernighan）、判 2 的幂都靠它', copy: 'x & (x - 1)', tags: ['去最低位', 'lowbit', 'qzd'] },
          { k: 'x & -x', v: '取出最低位的 1（lowbit）', note: '树状数组的核心；−x 在补码里就是「取反加一」', copy: 'x & -x', tags: ['lowbit', '最低位', 'zdb'] },
          { k: 'x ^= y; y ^= x; x ^= y', v: '不用临时变量交换两个数', note: '⚠️ 只在两个变量不同地址时成立；x ^= x 会把 x 清零', copy: 'x ^= y', tags: ['交换', 'swap', 'jh'] },
        ],
      },
    ],
    tip: '想看「为什么补码能统一加减」「模 2ⁿ 是什么」→ 去 <b>计算机组成原理 · 第 2 讲 数据表示</b>（那边有完整推导和转换器）',
  },

  /* ============================ 6. 数据与编码 ============================ */
  {
    id: 'encode',
    name: '数据与编码',
    short: '编码',
    icon: 'code',
    desc: 'ASCII 三锚点 · UTF-8 字节数 · IEEE 754 特殊值 · sizeof 跨平台',
    groups: [
      {
        name: 'ASCII 与转义',
        items: [
          { k: "'0' = 48", v: '数字字符的起点', note: "'9' - '0' = 9，这是字符转数字的标准写法", copy: '48', tags: ['ASCII', 'ascii', 'sz'] },
          { k: "'A' = 65", v: '大写字母起点', note: "'Z' = 90；'a' - 'A' = 32 是大小写开关", copy: '65', tags: ['ASCII', '大写', 'dx'] },
          { k: "'a' = 97", v: '小写字母起点', note: "'z' = 122；大写转小写：c + 32 或 c | 0x20", copy: '97', tags: ['ASCII', '小写', 'xx'] },
          { k: '空格 = 32', v: '最常见的「看不见的字符」', note: 'scanf 的 %d 会自动跳过它', copy: '32', tags: ['空格', 'space', 'kg'] },
          { k: '\\n = 10 / \\r = 13', v: '换行 / 回车', note: 'Windows 文本文件是 \\r\\n 两个字节，Linux 只有 \\n', copy: '\\n', tags: ['换行', 'newline', 'hh'] },
          { k: '\\0 = 0', v: '字符串结束符', note: '所有 str* 函数和 %s 都靠它判断结尾，漏了就一路读飞', copy: '\\0', tags: ['结束符', 'nul', 'jsf'] },
          { k: '\\x41 / \\101', v: '十六进制 / 八进制写字符', note: "\\x41 和 \\101 都是 'A'；\\x 后面的位数不固定，容易连读", copy: '\\x41', tags: ['转义', 'escape', 'zy'] },
        ],
      },
      {
        name: '编码与字节',
        items: [
          { k: 'ASCII', v: '1 字节，128 个字符', note: '只覆盖英文、数字、标点和控制符', copy: '', tags: ['ASCII', 'ascii', 'a'] },
          { k: 'GBK', v: '中文 2 字节，兼容 ASCII', note: 'Windows 中文系统的默认代码页是 936', copy: '', tags: ['GBK', 'gbk', 'g'] },
          { k: 'UTF-8', v: '变长：ASCII 1 字节，中文 **3 字节**', note: 'emoji 是 4 字节；完全兼容 ASCII', copy: '', tags: ['UTF-8', 'utf8', 'u'] },
          { k: 'strlen("中")', v: 'UTF-8 下是 **3**，不是 1', note: 'strlen 数的是字节；按「字」处理要用宽字符或专用库', copy: '', tags: ['长度', 'strlen', 'cd'] },
          { k: 'char 能存几个汉字', v: 'UTF-8 下 char[20] 只装得下 6 个', note: '按 3×N+1 估大小，否则就是缓冲区溢出', copy: '', tags: ['缓冲区', 'buffer', 'hcz'] },
          { k: '乱码的三种来源', v: '①编码不匹配 ②目标编码表示不了 ③按字节截断了多字节字符', note: '第一种最常见：UTF-8 的文件被当 GBK 打开', copy: '', tags: ['乱码', 'garbled', 'lm'] },
        ],
      },
      {
        name: '字节序与浮点',
        items: [
          { k: '小端（x86 默认）', v: '低位字节放低地址', note: '0x12345678 在内存里是 78 56 34 12', copy: '', tags: ['字节序', 'endian', 'zjx'] },
          { k: '大端', v: '高位字节放低地址', note: '网络字节序规定是大端（htonl 就是干这个的）', copy: '', tags: ['大端', 'bigendian', 'dd'] },
          { k: '判断字节序', v: 'int x = 1; *(char*)&x == 1 → 小端', note: '取第一个字节看是不是 1，是最短的判断法', copy: '', tags: ['判断', 'check', 'pd'] },
          { k: 'float 32 位', v: '1 符号 + 8 阶码 + 23 尾数', note: '偏移量 127；尾数最高位恒为 1，所以**隐含不存**', copy: '', tags: ['IEEE754', 'float', 'fd'] },
          { k: '0x3F800000', v: '就是 1.0f', note: '记一个锚点：0xC1480000 是 −12.5，可用来验算', copy: '0x3F800000', tags: ['浮点', 'float', 'fd'] },
          { k: '特殊值', v: '阶码全 1：尾数 0 = ±∞，尾数非 0 = NaN', note: '所以 1.0/0.0 得 inf，0.0/0.0 得 nan', copy: '', tags: ['无穷', 'nan', 'wx'] },
          { k: '0.1 + 0.2 ≠ 0.3', v: '结果是 0.30000000000000004', note: '二进制存不下 0.1；比较浮点要用 fabs(a−b) < 1e-9', copy: '', tags: ['精度', 'precision', 'jd'] },
        ],
      },
      {
        name: 'sizeof 与对齐',
        items: [
          { k: 'char / short', v: '1 / 2 字节', note: '标准只保证 char 是 1；short 至少 2', copy: '', tags: ['sizeof', 'size', 'dx'] },
          { k: 'int', v: '4 字节（几乎所有现代平台）', note: '标准只保证「至少 16 位」', copy: '', tags: ['int', 'int', 'i'] },
          { k: 'long', v: '**Windows 4 字节，Linux 8 字节**', note: '⚠️ 跨平台 bug 高发区；要 8 字节就用 long long 或 int64_t', copy: '', tags: ['long', 'long', 'l'] },
          { k: 'long long / double', v: '8 / 8 字节', note: 'long long 至少 64 位，是可靠的', copy: '', tags: ['longlong', 'll', 'l'] },
          { k: '指针', v: '8 字节（64 位系统）/ 4 字节（32 位）', note: '所以函数里 sizeof(数组参数) 得到的是 8', copy: '', tags: ['指针', 'pointer', 'zz'] },
          { k: '结构体对齐', v: '成员按最宽成员对齐，末尾补齐', note: 'char + int 是 8 字节不是 5；**填充字节内容不确定，不能 memcmp**', copy: '', tags: ['对齐', 'padding', 'dq'] },
        ],
      },
    ],
  },

  /* ============================ 7. 路径·环境 ============================ */
  {
    id: 'env',
    name: '路径 · 环境 · 开发环境',
    short: '环境',
    icon: 'folder-tree',
    desc: 'C 学生的真实痛点：PATH、乱码、报错定位、为什么改完要重开终端',
    groups: [
      {
        name: '路径写法',
        items: [
          { k: 'C:\\Users\\name\\a.c', v: '绝对路径：从盘符开始', note: 'C 字符串里反斜杠要写成 \\\\，或用正斜杠 C:/Users/name/a.c', copy: 'C:/Users/', tags: ['绝对路径', 'absolute', 'jd lj'] },
          { k: '.\\a.exe', v: '相对路径：相对当前工作目录', note: '`.` 是当前目录，`..` 是上一级', copy: '.\\', tags: ['相对路径', 'relative', 'xd lj'] },
          { k: '"C:\\Program Files\\a.exe"', v: '带空格的路径必须加引号', note: '命令行里不加引号会被拆成两个参数，这是很多「找不到文件」的原因', copy: '"C:\\Program Files"', tags: ['空格', 'space', 'kg'] },
          { k: '%TEMP% \\ %APPDATA%', v: '环境变量当路径片段用', note: 'CMD 用 %VAR%，PowerShell 用 $env:VAR', copy: '%TEMP%', tags: ['环境变量', 'env', 'hjbl'] },
          { k: '\\\\server\\share', v: 'UNC 路径（网络共享）', note: '没有盘符的路径，映射网络驱动器后才有 Z: 这种', copy: '\\\\', tags: ['网络路径', 'unc', 'wllj'] },
          { k: '路径长度上限', v: '传统 260 字符（MAX_PATH）', note: '深层 node_modules 报错就是这个；Win10 可开启长路径支持', copy: '', tags: ['长路径', 'maxpath', 'clj'] },
        ],
      },
      {
        name: '环境变量',
        items: [
          { k: 'PATH', v: '系统去哪找可执行程序', note: '输 `gcc` 能找到，就是因为 gcc 所在目录在 PATH 里', copy: '%PATH%', tags: ['PATH', 'path', 'lj'] },
          { k: '为什么改完要重开终端', v: '终端启动时**复制**了一份环境变量', note: '改 PATH 只影响之后新开的窗口，已开的读的是旧快照', copy: '', tags: ['环境变量', 'env', 'hjbl'] },
          { k: '「不是内部或外部命令」', v: 'PATH 里没有这个程序，或名字打错', note: '用 `where 名字` 确认；装完没重启终端也会这样', copy: 'where', tags: ['报错', 'notfound', 'bc'] },
          { k: 'PATH 顺序有影响', v: '前面的目录优先', note: '装了两个版本 Python/gcc 时，排前面的那个生效', copy: '', tags: ['顺序', 'order', 'sx'] },
          { k: '用户变量 vs 系统变量', v: '用户只对当前账号生效', note: '改系统变量要管理员权限；两个都有 PATH 时会合并', copy: '', tags: ['用户变量', 'system', 'yhbl'] },
        ],
      },
      {
        name: '编码与乱码',
        items: [
          { k: '控制台中文乱码', v: 'chcp 65001 切到 UTF-8', note: '只对当前窗口有效；程序里可 system("chcp 65001")，但不推荐', copy: 'chcp 65001', tags: ['乱码', 'chcp', 'lm'] },
          { k: '源文件编码', v: '保存为 UTF-8 或 GBK 要统一', note: 'MSVC 默认按本地代码页读源文件；gcc 可用 -finput-charset', copy: '', tags: ['源文件', 'encoding', 'ywj'] },
          { k: '中文写成 3 个字节', v: 'UTF-8 下 strlen 得到的不是字数', note: '要在终端对齐表格，必须按显示宽度而不是字节数补空格', copy: '', tags: ['宽度', 'width', 'kd'] },
          { k: '为什么 Dev-C++ 里中文正常', v: '它用 GBK 存源文件 + GBK 控制台，两边一致', note: '换到 UTF-8 环境就乱 → 统一编码才是根治', copy: '', tags: ['DevC++', 'devcpp', 'zw'] },
          { k: 'BOM 头', v: 'UTF-8 文件开头的 EF BB BF 三个字节', note: '会让某些工具把第一行读错；Linux 脚本带 BOM 会报错', copy: '', tags: ['BOM', 'bom', 'b'] },
        ],
      },
      {
        name: '报错定位与开发环境',
        items: [
          { k: 'fatal error: xxx.h', v: '预处理阶段：找不到头文件', note: '检查拼写；用 -I 加搜索路径', copy: '', tags: ['预处理', 'include', 'ycl'] },
          { k: 'error: expected ...', v: '编译阶段：语法/类型错', note: '**看报错行的上一行**——很多是上一行漏了分号', copy: '', tags: ['编译错', 'syntax', 'byc'] },
          { k: 'undefined reference', v: '链接阶段：符号没定义', note: '①忘了把 .c 加进来 ②函数名拼错 ③忘了 -l库名（如 -lm）', copy: '', tags: ['链接错', 'link', 'ljc'] },
          { k: 'Segmentation fault', v: '运行阶段：访问了不该访问的内存', note: '不是编译问题；先怀疑空指针、越界、野指针', copy: '', tags: ['段错误', 'segfault', 'd cw'] },
          { k: 'system("pause") 为什么不好', v: '调外部命令、不可移植、有安全风险', note: '调试用 getchar() 或断点；交作业时用它是坏习惯', copy: '', tags: ['暂停', 'pause', 'zt'] },
          { k: 'gcc -Wall -g 是什么组合', v: '开警告 + 带调试信息', note: '日常开发的最小组合；再想查内存问题加 -fsanitize=address', copy: '-Wall -g', tags: ['编译参数', 'flags', 'bycs'] },
        ],
      },
    ],
  },

  /* ============================ 8. 概念与名词 ============================ */
  {
    id: 'concept',
    name: '概念与名词',
    short: '概念',
    icon: 'lightbulb',
    desc: '平时天天听到、但没人正经解释过的词 · 每条：是什么 → 所以 → 别碰什么',
    groups: [
      {
        name: '文件与磁盘',
        concepts: [
          {
            term: '文件夹（目录树）',
            what: '文件系统用一个「树」来组织文件：从盘符 C:\\ 长出来，每个文件夹下面可以放文件或子文件夹，同一个文件只有一条唯一路径能到达它。',
            so: '「找不到文件」几乎都是路径写错，和代码对不对无关。写代码时尽量用相对路径或让用户传进来，别硬编码 C:\\Users\\你的名字\\...，换台机器就崩。',
            avoid: '别在 C:\\ 根目录和 Program Files 里存自己的作业——前者容易误删，后者需要管理员权限，编译出来的 exe 会写不进去。',
          },
          {
            term: '文件扩展名',
            what: 'Windows 靠文件名最后那一段（.c / .exe / .txt）决定「双击时用什么程序打开」，这个对应关系存在注册表里。文件内容本身不携带这个信息。',
            so: '改后缀名**不会**转换格式：把 a.txt 改成 a.jpg，它还是文本，只是打不开了。反过来，病毒常伪装成 报告.pdf.exe，看起来像 PDF。',
            avoid: '先在资源管理器里打开「文件扩展名」显示（查看 → 勾选），否则你永远看不到真实的最后一段。',
          },
          {
            term: '快捷方式（.lnk）',
            what: '一个只有几百字节的小文件，里面存的是「原文件在哪、用什么参数启动」。它不是副本，也不占原文件的空间。',
            so: '删快捷方式不会删原文件；反过来，把快捷方式拷到别的电脑上会失效（它记的是本机路径）。桌面上的图标大多是快捷方式。',
            avoid: '别把「发送到桌面快捷方式」当成备份——原文件删了，快捷方式就成了死链。',
          },
          {
            term: '隐藏文件与系统文件',
            what: '只是文件属性里的一个标记位（Hidden / System），不是加密也不是权限保护。资源管理器默认不显示它们，但程序照样能读写。',
            so: '「找不到 AppData」是因为它被标成隐藏了。勾上「显示隐藏的项目」就能看见。真正的保护是 NTFS 权限，不是这个标记。',
            avoid: '隐藏 ≠ 安全。病毒把自己设成隐藏只是为了不被你看见，该删还是要删；而 C 盘根目录下的系统文件（如 pagefile.sys）删了会开不了机。',
          },
          {
            term: '回收站',
            what: '删除文件时，系统只是把它**移动**到每个盘下的 $Recycle.Bin 目录，并在元数据里记一笔。文件内容一个字节都没擦除。',
            so: '所以「删除」很快，也因为如此，误删后大概率能恢复（用恢复软件，且**别再往那个盘写东西**）。Shift+Delete 才是跳过回收站。',
            avoid: 'U 盘和网络盘默认**不进**回收站，在 U 盘上按 Delete 就是永久删除；另外清空回收站之后，普通手段基本救不回来。',
          },
          {
            term: '磁盘分区（C 盘 / D 盘）',
            what: '把一块物理硬盘切成几个逻辑区域，每个区域有自己的文件系统和盘符。对系统来说，C 和 D 就像两块独立的硬盘。',
            so: '重装系统通常只格式化 C 盘，D 盘的资料还在——这是「分两个盘」最实际的好处。但 D 盘满了不会让 C 盘变空，两者空间不共享。',
            avoid: '别用第三方工具随便「合并/调整分区」，操作中断会丢分区表；真要动先备份数据。',
          },
          {
            term: 'Program Files (x86)',
            what: '64 位 Windows 把 32 位程序装到 Program Files (x86)，64 位程序装到 Program Files，靠两个目录隔开。',
            so: '看到目录名带 (x86)，就说明那是 32 位程序。找某个软件的安装位置时，要先知道它是几位，否则会在错的目录里翻。',
            avoid: '别手动把一个程序从 (x86) 挪到另一个目录——注册表里记的还是旧路径，挪完就打不开了。',
          },
          {
            term: 'AppData',
            what: '每个用户的软件配置、缓存、存档都放在 C:\\Users\\你的名字\\AppData 下，默认隐藏。里面分三份：Roaming（跟着账号漫游）、Local（只在本机）、LocalLow（低权限程序）。',
            so: '「卸载重装还是原来的设置」就是因为配置留在这里没删。想彻底重置某个软件，得手动清它的 AppData 目录。',
            avoid: '别整个删 AppData——那是所有软件的家。只删出问题的那一个软件的文件夹，而且删之前先关掉它。',
          },
        ],
      },
      {
        name: '系统机制',
        concepts: [
          {
            term: '注册表',
            what: '一个层级式的配置数据库（不是普通文件，是几个 hive 文件），存着系统设置、软件配置、文件关联、开机启动项等。用 regedit 打开，长得像文件夹树。',
            so: '很多「设置里找不到」的选项能在注册表里改。但它**没有撤销键**：改错一个值，轻则某个功能失效，重则开不了机。',
            avoid: '改之前必须做两件事：文件 → 导出（备份那一支）、创建一个系统还原点。网上抄来的 .reg 文件尤其要看清它改的是哪个键。',
          },
          {
            term: '服务（Windows Service）',
            what: '没有窗口、后台常驻、可以在开机时自动启动的程序。由「服务管理器」（services.msc）统一管，不依赖你登录哪个账号。',
            so: 'MySQL、pm2、Docker 这类都是服务。网站打不开、数据库连不上，第一步就是去看服务是不是停了（状态列写着「正在运行」才对）。',
            avoid: '别随手把不认识的系统服务设成「禁用」——有些是网络、音频、更新的依赖，关了会出现莫名其妙的问题。要关就先改成「手动」。',
          },
          {
            term: '驱动（Driver）',
            what: '操作系统和硬件之间的翻译层。系统只认标准接口，具体怎么驱动这块显卡/网卡，由厂商写的驱动负责。',
            so: '「显卡花屏」「网卡时断时续」「USB 插上没反应」——先怀疑驱动，而不是硬件坏了。设备管理器里有黄色感叹号就是驱动有问题。',
            avoid: '别用「驱动大师」这类工具一键装全部驱动，版本混乱比缺驱动更难查。要用就去厂商官网下对应型号的。',
          },
          {
            term: 'UAC 与管理员权限',
            what: '那个「是否允许此应用对你的设备进行更改」的弹窗，就是 UAC。它保证普通程序即使以你的账号运行，也没有管理员权限。',
            so: '「装软件要弹窗」「改 C:\\Program Files 要弹窗」「改系统环境变量要弹窗」都是它。这也是为什么有些程序必须「以管理员身份运行」才能正常工作。',
            avoid: '别为了省事把 UAC 关掉或永远用管理员账户——那等于拆掉唯一一道防线。日常用标准账户，需要时再提权。',
          },
          {
            term: '开机启动项',
            what: '开机时被自动拉起的程序清单。它散落在三个地方：注册表的 Run 键、启动文件夹、以及任务计划程序里的「登录时触发」任务。',
            so: '「开机越来越慢」大多不是系统老化，是启动项变多。任务管理器 → 启动 标签页能看到大部分，并按「启动影响」排序。',
            avoid: '别用第三方「优化大师」一键禁用全部启动项——输入法、显卡控制面板、同步工具被禁了会出现各种小毛病。只禁你认识的。',
          },
          {
            term: '系统还原点',
            what: '系统在某个时刻给**注册表和系统文件**拍的快照。出问题时可以回滚到那个时间点，个人文档不受影响（也不被保护）。',
            so: '装了个可疑软件、改坏了注册表、更新后蓝屏——还原点是最快的后悔药，比重装系统轻得多。',
            avoid: '**它不是备份**：你的 .c 文件、照片、代码全都不在里面。真正的备份要另外做，别指望它。',
          },
          {
            term: '蓝屏（BSOD）',
            what: '内核遇到无法继续的错误时主动停机，并把错误码写在屏幕最下面一行（如 0xC00000FD、IRQL_NOT_LESS_OR_EQUAL）。',
            so: '光说「蓝屏了」没有任何信息量，**那一行错误码才是线索**（0xC00000FD 是栈溢出、0x0000007B 常是硬盘模式问题）。拍张照比记「蓝屏了」有用一百倍。',
            avoid: '反复蓝屏先看事件查看器里的系统日志，别急着重装——重装往往解决不了硬件或驱动层面的问题。',
          },
        ],
      },
      {
        name: '网络常识',
        concepts: [
          {
            term: 'IP 地址 vs MAC 地址',
            what: 'IP 是「门牌号」：由网络分配、会变（换 WiFi 就变）。MAC 是「身份证」：烧在网卡上、出厂固化、理论上全球唯一。',
            so: '同一台电脑换个网络，IP 变了但 MAC 没变。所以「封 IP」容易被绕过（重连换个 IP），「封 MAC」难一些。局域网内通信最终靠 MAC 找机器。',
            avoid: 'MAC 地址可以用软件改（叫 MAC spoofing），所以它不是可靠的身份凭证；别把「绑定 MAC」当成安全措施。',
          },
          {
            term: '端口（Port）',
            what: '一个 0~65535 的编号。一台机器只有一个 IP，但可以同时跑很多服务，靠端口区分是谁的数据。',
            so: '网站默认 80（HTTP）/ 443（HTTPS），MySQL 是 3306，SSH 是 22。本地起服务报「端口被占用」，就是已有程序在监听这个号。',
            avoid: '1024 以下是系统保留端口，普通程序绑不上（要管理员权限）；换端口比强杀占用进程更省事。',
          },
          {
            term: 'DNS',
            what: '把域名翻译成 IP 的分布式「电话簿」。你输入 yanxishi.cn，系统先问 DNS 服务器「这名字对应哪个 IP」。',
            so: '「能 ping 通 IP 但打不开网站」基本就是 DNS 的问题；「刚配好域名要等生效」也是 DNS 缓存/传播的锅。',
            avoid: '别乱改 DNS 成来路不明的地址——那等于把「电话簿」交给别人，可以被指向钓鱼站。要用就用公共 DNS（如 223.5.5.5）。',
          },
          {
            term: '局域网与 NAT',
            what: '家里的手机电脑共用一个公网 IP 上网，靠路由器做地址转换（NAT）：内部用 192.168.x.x 这类私有地址，出门时换成公网地址并记账。',
            so: '192.168 / 10.x / 172.16~31 都是内网地址，**外网直接访问不到**。想让别人访问你本地的服务，要么端口映射，要么用内网穿透。',
            avoid: '别把路由器的 DMZ 或端口映射当默认操作——那等于把内网机器直接暴露在公网上，风险很高。',
          },
          {
            term: '代理与 VPN',
            what: '代理是「替你去访问」，通常只接管某个应用的流量（浏览器、git）；VPN 是在系统层建一条隧道，接管整台机器的网络。',
            so: '配了代理之后 git / curl / npm 连不上，多半是它们读了 http_proxy 环境变量。要单独给某个工具配代理，也得改它自己的配置。',
            avoid: '代理设置是「全局生效」的常见坑：关掉代理软件但没清环境变量，网络会一直是坏的。排查时先 echo %HTTP_PROXY%。',
          },
        ],
      },
      {
        name: '硬件与开发',
        concepts: [
          {
            term: '内存 vs 硬盘',
            what: '内存是「桌子」：快（纳秒级）、容量小、断电就没。硬盘是「柜子」：慢（毫秒级）、容量大、断电还在。程序运行时从硬盘搬到内存，CPU 只跟内存打交道。',
            so: '「开太多程序卡」是内存不够（系统开始用硬盘冒充内存，叫虚拟内存，会变得极慢）；「存不下东西」才是硬盘不够。两者完全不是一回事。',
            avoid: '别把虚拟内存关掉「省空间」——物理内存一满程序就直接崩，而不是变慢。',
          },
          {
            term: '32 位与 64 位',
            what: '指一次能处理多少位数据，也决定能用到多少内存：32 位程序最多寻址约 4 GB，64 位可以到 TB 级。',
            so: '32 位程序能在 64 位系统上跑（系统有兼容层），但反过来不行。这也是 Program Files 要分两个目录的原因。',
            avoid: '写 C 代码时别假设 long 是 8 字节——Windows 上它是 4 字节；要固定宽度就用 int64_t。',
          },
          {
            term: '编译 vs 解释',
            what: '编译是「先整体翻译成机器码，再运行」；解释是「边读边执行」。C 属于前者，Python 属于后者（严格说是先编译成字节码再由虚拟机解释）。',
            so: '所以 C 改一行就要重新编译；Python 改完直接跑。C 运行快、能贴近硬件，代价是编译期和链接期的一堆报错。',
            avoid: '别把「C 是编译型」理解成「没有运行时」——它仍然要链接库、要加载器、要操作系统配合。',
          },
          {
            term: 'Git 与版本控制',
            what: '给代码拍快照的工具：每次提交记下「改了什么、谁改的、为什么」，可以回退、可以对比、可以多人并行开发再合并。',
            so: '本地那个隐藏的 .git 目录就是全部历史。删了它，所有提交记录和分支就都没了（文件本身还在，但历史没了）。',
            avoid: '别在 .git 目录里手动改文件；也别把 node_modules、编译产物、密码提交进去（用 .gitignore）。',
          },
        ],
      },
    ],
  },
];
