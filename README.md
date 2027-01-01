# 储物间

一个收集实用小工具的微信小程序（工具箱合集），把常用的小工具都收进「储物间」。

## 基础信息

- **应用名称**：储物间
- **微信小程序 AppID**：`wxa9a96ef4cda988b9`
- **仓库地址**：https://github.com/con-yu/congyu-storage
- **当前支持平台**：微信小程序（`mp-weixin`）
- **后端接口地址**：`https://www.conyu.top/storage-api`（自建 Node 服务，经 Cloudflare 隧道 + Nginx 反代提供 HTTPS）

## 技术栈

- **uni-app**：`3.0.0-5030920261208003`（官方正式稳定版，Vue 3 + `<script setup>` + TypeScript）
- **构建工具**：Vite `5.2.8`
- **组件库**：Wot UI（`@wot-ui/ui` `^2.6.0`，通过 `easycom` 按需引入）
- **样式**：原生 CSS + CSS 变量主题方案，Sass（供 Wot UI 编译）
- **后端**：Node.js 24 零第三方依赖（内置 `node:http` / `node:sqlite` / `node:crypto` / `fetch`），SQLite 持久化，JWT 鉴权，部署于 `118.178.224.228:/opt/storage-backend`

## 快速开始

```bash
# 1. 安装依赖（使用 --legacy-peer-deps 避免 uni-app 相关 peer 依赖冲突）
npm install --legacy-peer-deps

# 2. 开发模式编译（监听源码变化）
npm run dev:mp-weixin
# 编译产物目录：dist/dev/mp-weixin

# 3. 生产构建
npm run build:mp-weixin
# 编译产物目录：dist/build/mp-weixin

# 4. TypeScript 类型检查
npm run type-check
```

**微信开发者工具预览**：
1. 先运行 `npm run dev:mp-weixin`。
2. 打开微信开发者工具 →「导入项目」，目录选择 `dist/dev/mp-weixin`（生产预览则选 `dist/build/mp-weixin`），AppID 已内置在产物 `project.config.json` 中，会自动带入。

## 目录结构

```text
src/
├── App.vue                     # 应用入口（启动时恢复主题、尝试云端静默登录与同步）
├── manifest.json               # uni-app 应用配置（名称、微信 AppID 等）
├── pages.json                  # 页面路由、easycom 规则、原生 TabBar 配置
├── config.ts                   # 云端后端接口根地址（CLOUD_API_BASE）
├── utils/
│   ├── request.ts              # 微信静默登录、token 注入、401 自动重登重试、图片上传
│   ├── apiLog.ts               # 业务网络请求/响应控制台日志工具（敏感字段自动脱敏）
│   └── liveSocket.ts           # Chorus 直播 WebSocket 单例客户端（鉴权、心跳、重连、订阅分发）
├── composables/
│   ├── useTheme.ts             # 全局动态主题管理（预设色板、持久化、TabBar 换色）
│   ├── useIdeaNotes.ts         # 实验台便签数据模型、云端/本地双模式 CRUD、图片存删与纸色/标签常量
│   ├── usePasswordGen.ts       # 密码生成算法（拒绝采样随机数、规则约束、熵值评估、短语词库、剪贴板自动清理）
│   ├── useAiModels.ts          # 全局 AI 模型配置（云端/本地双模式）、供应商预置及 OpenAI 兼容请求
│   ├── useCloudSync.ts         # 首次登录迁移本机旧数据到云端、刷新本地镜像缓存、同步用户资料
│   ├── useUserProfile.ts       # 全局头像与昵称状态（共用后端 users 表、本地缓存、默认昵称头像）
│   ├── useNoteTags.ts          # 可配置便签分类状态（增删改、改名/删除联动便签、云端配置同步）
│   └── useFunFact.ts           # 首页 AI 冷知识状态（流式生成、启动自动刷新、内置精选兜底与本地缓存）
├── components/
│   ├── AiModelPopup.vue        # 添加/编辑 AI 模型弹窗（浅色主题风格、可折叠 Base URL）
│   ├── UserProfilePopup.vue    # 全局个人资料编辑弹窗（chooseAvatar 选头像 + nickname 昵称输入）
│   └── NoteTagManagerPopup.vue # 便签分类管理底部弹窗（新增、行内改名、删除确认与便签计数）
├── pages/
│   ├── tools/index.vue         # Tab 1：工具列表（AI 冷知识 Banner、工具搜索与已上线工具卡片）
│   ├── mine/index.vue          # Tab 2：我的（个人资料头像昵称编辑、主题外观面板、AI 模型接入）
│   ├── ai-model/
│   │   └── index.vue           # AI 模型管理页（拖拽排序、首位默认、连通性测试）
│   ├── password/
│   │   └── index.vue           # 密码生成工具页（极客仪表盘风、多模式与丰富规则配置）
│   ├── chorus/
│   │   ├── hall.vue            # Chorus 直播大厅（成员头像墙、正在直播列表、开启/进入/关播）
│   │   └── room.vue            # Chorus 直播间（共享公屏仅房主可改、飘屏弹幕、实时列表、观众面板）
│   └── lab/
│       ├── index.vue           # 便签笔记：便签拼贴墙主页
│       └── edit.vue            # 便签笔记：新建/编辑便签页
├── static/tabbar/              # 原生 TabBar 普通态及各主题选中态图标
└── wot-components.d.ts         # 按需声明实际使用的 Wot UI 全局组件类型

server/                         # 后端服务源码（部署到服务器 /opt/storage-backend）
├── server.js                   # Node HTTP 服务（登录/个人资料/便签/图片上传/AI 模型同步 + 挂载直播模块）
├── live.js                     # Chorus 直播模块（ws WebSocket、大厅/多房间广播、房主权限、72h 定时清理）
├── package.json                # 后端依赖声明（ws，本地打包上传 node_modules/ws 到服务器）
├── backup.js                   # 每日备份脚本（整个 storage.db 含直播表在线快照 + uploads，保留 14 天）
├── .env.example                # 环境变量示例（真实 .env 只在服务器保存）
└── deploy/
    ├── nginx.conf              # Nginx /storage-api/ 反代、ws Upgrade 精确匹配与 uploads 静态服务配置
    ├── storage-api.service     # systemd 服务定义
    └── storage-api-backup.cron # 每日 04:15 备份定时任务
```

## 后端服务与云端同步

### 在线服务信息

| 项 | 值 |
| --- | --- |
| 服务器 | `118.178.224.228`（Alibaba Cloud Linux 3，Node v24） |
| 服务目录 | `/opt/storage-backend/`（SQLite 数据库与上传图片在 `data/`） |
| 进程管理 | systemd 服务 `storage-api`（`/usr/bin/env node /opt/storage-backend/server.js`，监听 `127.0.0.1:5062`） |
| 对外接口 | `https://www.conyu.top/storage-api`（Cloudflare 隧道 → Nginx `/storage-api/` 反代；上传图片走 `/storage-api/uploads/` 静态服务） |
| 数据库 | `/opt/storage-backend/data/storage.db`（SQLite，WAL 模式） |
| 环境变量 | `/opt/storage-backend/.env`（权限 600，含 `WX_APPID`、`WX_APPSECRET`、`TOKEN_SECRET`） |
| 每日备份 | 04:15 自动打包到 `/root/backup/rolling/`，保留 14 天（日志 `/var/log/storage-api-backup.log`） |

### 首次启用云端同步的两步操作

1. **填入微信 AppSecret**：在微信公众平台「开发管理 → 开发设置」获取 AppSecret，SSH 登录服务器后编辑 `/opt/storage-backend/.env`，把 `WX_APPSECRET=` 填上并执行 `systemctl restart storage-api`（**不要提交到仓库或发到聊天里**）。
2. **配置小程序合法域名**：在微信公众平台「开发管理 → 开发设置 → 服务器域名」把 `https://www.conyu.top` 加入 `request 合法域名`、`uploadFile 合法域名`、`downloadFile 合法域名`。

> 未完成以上配置或接口不可达时，小程序会自动退回**纯本地模式**（现有功能不受影响）；配置就绪后下次进入自动静默登录并切换为云端同步，首次登录会把本机已有便签（含本地图片）与 AI 模型配置按 id 去重自动迁移上云。

### 域名与备案现状（当前阶段）

- 现有域名 `conyu.top` **尚未完成 ICP 备案**，正式版小程序在非调试模式下微信会拦截其请求。
- **当前阶段开发测试方式**：在微信开发者工具「详情 → 本地设置」勾选「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」（或真机开发版/体验版开启「调试模式」），云端接口可正常工作（已实测登录、便签、AI 模型同步均正常落库）；请求失败时小程序自动降级回纯本地模式，不影响使用。
- **正式发布前必须解决**（三选一）：
  1. 给 `conyu.top` 完成 ICP 备案（个人可备，周期约 1~3 周），之后在公众平台重新保存合法域名即可；
  2. 换用其他已备案域名：需同步改 `src/config.ts` 的 `CLOUD_API_BASE`、Cloudflare 隧道 Public Hostname、服务器 `.env` 的 `PUBLIC_BASE`（影响新上传图片 URL）。注意**已上传图片的旧 URL 仍指向旧域名**，需保留旧域名隧道转发，或对数据库 `notes.images_json` 批量替换域名前缀；
  3. 迁移到微信云开发（CloudBase）托管接口与存储（无需备案，但需改造后端与前端调用）。

### 接口速查（前缀 `https://www.conyu.top/storage-api`）

| 方法与路径 | 说明 |
| --- | --- |
| `GET /health` | 健康检查（无需登录） |
| `POST /auth/login` | 微信 `code` 换 `openid`，返回 30 天有效 JWT |
| `GET /me` | 获取当前用户资料（含 `id / nickname / avatarUrl / profileCustomized`，未设昵称返回默认 `旅人_XXXX`） |
| `PUT /me/profile` | 更新全局头像昵称（昵称 1~20 字；头像需 HTTPS URL；写入共用 `users.nickname / avatar_url` 列） |
| `GET /notes` · `POST /notes` | 当前用户便签列表 / 新建（支持同 id 幂等更新，便于迁移） |
| `PUT /notes/:id` · `DELETE /notes/:id` | 更新 / 删除（校验归属，自动清理被移除的图片文件） |
| `POST /upload` | 原始二进制上传图片（jpg/png/gif/webp，≤10MB，返回 HTTPS 地址） |
| `GET /ai-models` · `PUT /ai-models` | 读取 / 整表保存有序 AI 模型配置（API Key 以 AES-256-GCM 密文落库） |
| `GET /live/rooms` | 查询当前正在直播的房间列表（需 token） |
| `GET /note-tags` · `PUT /note-tags` | 获取 / 保存当前用户自定义便签分类（存 `note_tag_configs` 表，未自定义返回默认三项 `customized:false`）；PUT 支持携带 `renames`（事务内批量重命名便签分类）与 `removed`（把被删分类的便签改为无标签），分类最多 20 个、每个 1~10 字且不重复 |

### Chorus 直播 WebSocket（`wss://www.conyu.top/storage-api/ws`）

- 连接后首包必须发送 `{ "type": "auth", "token": "<JWT>", "device": "mobile|desktop" }`（token 不放 URL 参数防止写入 Nginx 访问日志），鉴权成功后服务端回 `ready`（含大厅成员列表与正在直播房间列表），并在失效 token 时关闭连接（code 4001）。
- 客户端 → 服务端消息：`ping`（应用层心跳，服务端回 `pong`；超 75s 无心跳服务端断开）、`open_room { title, reqId }`、`join_room { roomId, silent }`、`leave_room`、`chat { text }`（≤60 字、0.8s 限流）、`edit-screen { content }`（仅房主）、`room-settings { title }`（仅房主）、`revoke { id }`（本人弹幕或房主删他人）、`clear-room`（仅房主）、`close_room`（仅房主）。
- 服务端 → 客户端消息：`ready`、`hall-members`（大厅成员头像墙列表）、`rooms-list`（正在直播房间列表）、`room-opened`（仅发给开播请求者并带 `reqId`）、`room-state`（进房快照：最近 50 条消息 + 房间信息 + 在线人数）、`message`（含 `chat` 弹幕 / `join`「XXX来了」/ `system` 系统消息）、`room-users`、`screen`、`room-info`、`revoke`、`room-cleared`、`room-closed`、`error`。
- 数据与清理：新增 `live_rooms`、`live_messages` 两张表与 `users` 同库；历史弹幕关联 `users` 实时取最新昵称头像；定时任务**每 10 分钟（及进程启动时）**删除创建超过 **72 小时**的消息，并删除 `status='closed'` 且最后活跃超过 **72 小时**的房间及剩余消息；大厅只展示 `status='live'` 的房间。
- 注意当前 `conyu.top` 未备案：开发阶段微信开发者工具勾「不校验合法域名」或真机开启「调试模式」即可连 `wss://`；未来正式版需配置 `socket 合法域名`（wss 域名）。

### 后端更新部署

```bash
# 上传后端代码（server.js / live.js / package.json / deploy 配置）
bash ~/.codebuddy/skills/server-deploy/scripts/upload.sh "server" "/opt/storage-backend" server.js live.js backup.js package.json package-lock.json .env.example deploy/nginx.conf deploy/storage-api.service deploy/storage-api-backup.cron
# 若新增了依赖（如 ws），在本地 server/ 下 npm install 后打包 node_modules 上传解压（upload.sh 默认排除 node_modules）
COPYFILE_DISABLE=1 tar czf server/ws-deps.tar.gz -C server node_modules
bash ~/.codebuddy/skills/server-deploy/scripts/upload.sh "server" "/opt/storage-backend" ws-deps.tar.gz
bash ~/.codebuddy/skills/server-deploy/scripts/sshrun.sh "cd /opt/storage-backend && tar xzf ws-deps.tar.gz && rm -f ws-deps.tar.gz"
# 本地删除临时压缩包：rm -f server/ws-deps.tar.gz
# 重启服务并验证
bash ~/.codebuddy/skills/server-deploy/scripts/sshrun.sh "systemctl restart storage-api && curl -s http://127.0.0.1/storage-api/health"
```

修改 Nginx 配置后需在服务器执行 `nginx -t && nginx -s reload`。

## 功能与变更记录

| 日期 | 模块 / 功能点 | 说明 |
| --- | --- | --- |
| 2026-12-31 | 框架初始化 | 基于 uni-app `vite-ts` 官方模板初始化（Vue 3 + Vite + TS），配置应用名称「储物间」及微信 AppID `wxa9a96ef4cda988b9`。 |
| 2026-12-31 | 双 Tab 基础框架 | 新增「工具列表」（品牌横幅、本地搜索过滤、三列工具卡片宫格、预置 9 个工具占位）和「我的」（头像卡片、功能菜单）两个页面与原生 TabBar，配套四宫格/人形矢量图标。 |
| 2026-12-31 | 接入 Wot UI 组件库 | 引入新版 `@wot-ui/ui`（v2.x），配置 `easycom` 自动按需引入；工具页换用 `wd-search`、`wd-icon`、`wd-toast`（`useToast`），我的页换用 `wd-cell-group` / `wd-cell` 与 `wd-dialog`（`useDialog`）；通过 `src/wot-components.d.ts` 按需声明全局组件类型。 |
| 2026-12-31 | 动态主题切换 | 默认主题为「湖水青 `#0d9488`」；内置 8 套主题色板（湖水青、暖琥珀、摩卡棕、松柏绿、静谧蓝、鸢尾紫、赤陶橘、暗夜墨黑）；基于 `wd-config-provider` + `useConfigProvider` 实现页面与弹窗/Toast 同步换色；横幅、头像渐变使用主题 CSS 变量；TabBar 文字色与选中态图标同步切换；主题选择本地持久化；「我的」页新增「主题外观」色卡切换面板。 |
| 2026-12-31 | 奇思妙想实验台（首个正式工具） | 新增便签拼贴墙主页 `src/pages/lab/index.vue` 与独立编辑页 `src/pages/lab/edit.vue`；支持正文、独立备注、最多 9 张图片（`uni.saveFile` 持久化存储、预览、删除便签/移除图片时清理本地文件）、6 色便签纸切换、图钉置顶、3 类标签筛选及编辑打标签；视觉采用点阵实验板 + 纸胶带/立体图钉 + 6 色纸张 + 固定微倾斜角双列错落瀑布流；动效包含贴纸回弹入场、按压回正、揉纸消散删除、「灵感火花」脑洞换词翻牌、悬浮按钮旋转微交互；长按卡片或点右下角 ⋮ 弹出操作菜单，删除需二次确认；工具列表首位入口已接通跳转，整体跟随全局动态主题色。 |
| 2026-12-31 | 小程序更名「储物间」 | 去除原名称中的个人名字样：应用名改为「储物间」（`manifest.json` 的 `name`、页面导航栏标题、首页横幅）；「我的」页昵称改为「储物间主人」、头像单字改为「储」，页脚与「关于储物间」弹窗标题同步更新，README 全文同步替换。 |
| 2026-12-31 | 清理无效占位工具卡片 | 从工具列表移除尚未开发的 8 个占位卡片（单位换算、科学计算器、随机数、二维码工具、颜色转换、倒计时、日期计算、文本处理），首页只保留已上线可直接跳转的「奇思妙想实验台」和「密码生成」；`ToolItem.path` 改为必填字段，移除点击占位时的「敬请期待」Toast 逻辑及多余 `wd-toast` 挂载点，工具总数徽标与搜索过滤自动按 2 个已上线工具统计；更新开发约定第 4 条为新工具上线后再追加。 |
| 2026-12-31 | 密码生成工具上线 | 工具列表「密码生成」卡片接入独立页面 `src/pages/password/index.vue`，算法与配置逻辑位于 `src/composables/usePasswordGen.ts`，纯本地离线计算（不联网、不调用 AI）；采用极客仪表盘风（深墨保险柜密码屏、大小写/数字/符号四色分色高亮与图例、按信息熵计算比特数的强度等级条、点屏幕快速复制），点击「换一组」播放 0.46s 老虎机字符滚动从左到右逐个定格动效，调整配置时实时防抖刷新不打断；支持「随机字符密码」和「易记密码短语」两种模式：随机模式支持 4~64 位滑块+精确输入、大写/小写/数字/符号四类开关、「每类至少包含 1 个」、符号池直接自定义编辑与三种快捷模板（日常通用/高强度全符号/无括号引号）、排除易混淆字符（0/O/o、1/l/I）、避免连续重复字符（相邻替换法保证一遍收敛）、自定义排除字符输入框；易记短语模式基于约 300 词内置离线英文词库组合，支持 2~6 个单词滑块、三位数字插入（如 maple-river-482-cloud）、单词首字母大写开关和 4 种分隔符（- . _ 或无）；随机源优先使用运行时 `crypto.getRandomValues` 配合拒绝采样消除模偏差（不可用时回退 Math.random），字符池去重；支持批量候选 5 条一键换一批与点选复制；安全隐私功能包含「60 秒自动清空剪贴板」（默认可控开启，到期仅当剪贴板仍是该密码时才清空，离开页面定时器继续生效）和「可开关的本机复制历史」（默认关闭，开启后记录主动复制的密码最多 20 条，关闭开关自动清空历史）；用户配置自动持久化到本地；README 待上线清单移除密码生成。 |
| 2026-12-31 | 接入自建后端：微信登录 + 云端数据同步 | 在服务器 `118.178.224.228` 部署零依赖 Node 24 后端 `/opt/storage-backend`（systemd `storage-api`，监听 `127.0.0.1:5062`，Node 内置 `node:sqlite` 存 `data/storage.db`），通过现有 Cloudflare 隧道 + Nginx 暴露 `https://www.conyu.top/storage-api`（`/storage-api/uploads/` 静态服务随机文件名图片，Nginx 配置见 `server/deploy/nginx.conf`）；实现微信静默登录（`POST /auth/login` 用 `code2session` 换 openid 并签发 30 天 HS256 JWT）、便签 CRUD（按 user_id 隔离、同 id 幂等更新、删除/移除图片时自动清理服务器文件）、图片上传（原始二进制、魔数校验 jpg/png/gif/webp、10MB 限制）、AI 模型配置云同步（整表有序 PUT/GET，API Key 用 AES-256-GCM 密文落库不回显明文日志），并配置每日 04:15 SQLite 快照 + uploads 打包备份任务（`server/backup.js`，保留 14 天）；前端新增 `src/config.ts`、`src/utils/request.ts`（静默登录、token 注入、401 自动重登重试、`uni.uploadFile` 图片上传）与 `src/composables/useCloudSync.ts`（首次登录按 id 去重自动迁移本机旧便签及本地图片、旧 AI 模型配置到云端，并刷新本地镜像缓存）；`useIdeaNotes.ts` / `useAiModels.ts` 改为云端优先 + 本地镜像/本地降级双模式，实验台主页/编辑页、AI 模型页与「我的」页接入异步调用和失败提示；后端未配置 AppSecret 或未配合法域名/不可达时自动退回纯本地模式。 |
| 2026-12-31 | 云端同步现状说明（未备案域名本地测试） | 确认域名 `conyu.top` 暂未 ICP 备案，当前开发阶段在微信开发者工具勾选「不校验合法域名」进行本地测试，实测登录（users 1）、便签（notes 1）、AI 模型（ai_models 1）云端同步正常落库；README「后端服务与云端同步」补充域名备案现状、开发测试方式及正式发布前换域名/备案/云开发三种解决路径与旧图片 URL 兼容注意事项。 |
| 2026-12-31 | 调试日志：业务网络请求与响应打印 | 新增 `src/utils/apiLog.ts` 统一日志工具与 `src/config.ts` 的 `API_LOG_ENABLED` 开关（默认开启，正式发布前可改为 `false` 关闭）；为云端接口 `cloudRequest`、微信静默登录、图片上传 `uploadCloudImage`、AI 连通性测试、AI 普通对话与流式对话（`requestOpenAiChatStream` 记录最终内容/错误摘要与耗时）的每次请求输出 `[API 请求]`（场景/方法/URL/请求体）、`[API 响应]`（状态码/耗时/响应体）、`[API 失败]` 三态控制台日志；`token`/`apiKey`/`secret`/`password` 等敏感字段自动脱敏后再打印，流式请求按最终结果汇总输出避免逐 token 刷屏。 |
| 2026-12-31 | 全局头像与昵称（共用后端 users 表） | 后端 `users` 表平滑迁移新增 `nickname`、`avatar_url` 两列（`PRAGMA table_info` 检测后 `ALTER TABLE`），新增全局 `getUserProfile`（未设置时默认昵称 `旅人_XXXX`、首字彩色头像）、`PUT /me/profile` 资料更新接口（昵称去控制符 1~20 字、头像强制 HTTPS 校验），`/auth/login` 与 `GET /me` 返回完整资料对象；前端新增 `src/composables/useUserProfile.ts` 全局资料 store（本地缓存 + 云端同步、本地自定义昵称在云端未设昵称时自动上云）与通用编辑弹窗 `src/components/UserProfilePopup.vue`（使用微信官方「头像昵称填写能力」：`button open-type="chooseAvatar"` 选头像上传 + `input type="nickname"` 唤起微信昵称输入）；「我的」页个人卡升级为真实头像昵称展示并可点击编辑，首次云端登录未自定义昵称时弹一次可跳过引导（通过全局事件 `open-profile-editor` 打开资料弹窗）。 |
| 2026-12-31 | Chorus 直播上线（迁移 chorus 为大厅 + 多直播间实例） | 基于 `con-yu/chorus` 最新版迁移并重构产品架构：不再共用一个直播间，改为**大厅 + 每个用户最多同时开 1 间独立直播间**（工具列表新增第 3 张卡片「Chorus 直播」图标 `mic` 紫色系，路由 `pages/chorus/hall` 与 `pages/chorus/room`）；后端 `server/live.js` 使用 `ws` 库（本地打包依赖上传至 `/opt/storage-backend/node_modules`）集成进 `storage-api` 同一进程与 `users` 表，Nginx 新增精确匹配 `location = /storage-api/ws` Upgrade 长连接反代，对外地址 `wss://www.conyu.top/storage-api/ws`（首包发 JWT 鉴权，token 不入 URL 防写日志）；新增 `live_rooms` / `live_messages` 表；大厅页为深色风格含连接状态、我的身份卡（可直接改头像昵称）、大厅成员实时头像墙（显示空闲/观看中并可点击进 TA 所在房间）、正在直播房间卡片列表与底部开播/进入/关播按钮及房名输入弹窗；直播间为深色沉浸风含主播头像昵称与 LIVE 标签、在线人数观众面板（显示头像/昵称/主播标/设备端/最近发言时间，沿用 chorus 理念但改用 `user_id` 去重）、共享主题公屏（**仅房主可编辑、观众只读**，房主可改房名/清空本房弹幕/结束直播，取消原 chorus 日期密码管理员）、**4 轨道横向飘屏弹幕**（仅实时新发聊天内容以彩色昵称+白字胶囊横向飞过舞台，按文本长度计算时长并用 `translateX(calc(-100% - 100vw))` 保证完整飞出左边界）以及下方自动滚动弹幕列表（`XXX 来了` 琥珀色胶囊高亮插入列表、长按可撤回本人弹幕/房主删除他人弹幕、保留最近 50 条历史）；WS 客户端 `src/utils/liveSocket.ts` 采用单连接贯穿大厅与房间、25s 应用层心跳（75s 超时剔除）、指数退避重连、重连 `silent` 恢复房间不重复刷「来了」、订阅引用计数自动管理连接生命周期；3 天清理规则落地为每 10 分钟（及启动时）删除超 72h 消息并删除关播且最后活跃超 72h 的房间，大厅只展示直播中房间；已完成本地全量 WS/REST 测试与公网 `wss://` 冒烟测试。 |
| 2026-12-31 | 个人资料弹窗补充微信快捷头像昵称引导 | 在 `src/components/UserProfilePopup.vue` 编辑资料弹窗内新增主题色提示卡片，明确说明真机上「点头像选微信头像」「点昵称框在键盘上方点微信昵称」的快捷填入路径（官方 `chooseAvatar` + `type="nickname"` 能力；因微信隐私规则已不再支持 `getUserProfile` 静默获取真实资料，且开发者工具不会展示这两个手机原生快捷入口）。 |
| 2026-12-31 | 修复直播大厅连接报错 `task.onOpen is not a function` | 原因：`uni.connectSocket` 在不传回调参数时会被 uni-app 的 API Promise 化包装，实际返回 Promise 而非 `SocketTask`（此前还误以为类型定义标注有误），导致调用 `task.onOpen` 抛 `TypeError` 进不了大厅连接流程；修复：`src/utils/liveSocket.ts` 改用微信小程序原生 `wx.connectSocket`（原生接口始终同步返回 `WechatMiniprogram.SocketTask`，类型统一改用 `WechatMiniprogram.SocketTask`），非小程序端兜底调用 `uni.connectSocket` 时显式传入 `complete` 回调阻止 Promise 化。 |
| 2026-12-31 | 修正 WS 连接为真正原生 `globalThis.wx.connectSocket` | 进一步检查编译产物 `vendor.js` 发现 uni-app 的 Vite 插件不仅包装 `uni.connectSocket`，还会把源码里裸写的 `wx` 标识符改写成代理对象 `wx$1`（复制自原生的 proxy），只要调用 `connectSocket` 未传 `success/fail/complete` 回调，`Ut` 包装器同样会把它包成 Promise；最终修复：`src/utils/liveSocket.ts` 改用 `(globalThis as any).wx.connectSocket({ url })`（属性访问不会被裸标识符替换规则改写），编译产物已确认生成 `globalThis.wx.connectSocket(...)` 原生调用，同步返回真实 `SocketTask`。 |
| 2026-12-31 | 修复直播间消息分支漏 `v-else` 与取消主播进场提示 | 问题：直播间模板列表写了 `v-if="join"`、`v-else-if="system"`，但下方普通弹幕 `<view class="chat-row">` 漏加 `v-else`，导致每条进场提示和系统消息后面都额外渲染一行无 `text` 的普通聊天气泡（表现为「XXX 来了」下面多出一条空消息气泡），且「开启了直播间」同时出现居中系统字和聊天气泡两份；修复：补上 `v-else`（编译产物已验证生成 `wx:else`），前端收到消息时也过滤房主本人的进场提示；同时后端 `server/live.js` 改为**房主进自己的直播间不再写入/广播「来了」**（观众进房仍正常显示「XXX 来了」高亮），历史拉取与定时清理同步过滤/清除房主自进「来了」记录，已在服务器重启生效并清理历史多余行。 |
| 2026-12-31 | 「奇思妙想实验台」改名「便签笔记」并移除 AI 灵感卡片 | 应用与页面改名：`src/pages.json` 中 `pages/lab/index` 导航标题改为「便签笔记」，`pages/lab/edit` 标题改为「写便签」，`edit.vue` 动态导航标题改为「写便签 / 编辑便签」；工具列表卡片名称改为「便签笔记」、副标题改为「随手记录灵感与想法」、图标改为 `edit`（湖水青配色不变）；页面内空状态文案同步改为「便签本 / 写下第一张便签」。移除主页上方的「灵感火花 AI 生成」卡片：删除 `src/pages/lab/index.vue` 的 `.prompt-card` 模板、`nextPrompt / cleanAiPrompt / showConfigGuide` 及相关 `prompt*` 状态、`activeStream` 流式句柄与 `onUnload` 清理、AI 模块引用和全部 `.prompt-*` 动画样式；便签新增/编辑（含编辑页内保留的 AI 润色功能）、标签筛选、置顶、删除、图片与云端同步均不受影响（存储键 `idea_lab_notes_v1` 与页面路由保持不变，已有便签数据完整保留）。 |
| 2026-12-31 | 全面清理「灵感 / 脑洞 / 实验板」旧文案与分类标签更名 | 产品方向统一为「便签笔记」，清理所有用户可见的旧概念文案：工具列表卡片副标题改为「随手记录文字与日常」；编辑页正文占位改为「在这里记下今天的想法、备忘或待办…」、备注占位去掉「灵感来源」改为「补充一点备注、背景说明或下一步计划…」、「灵感分类」改为「便签分类」、「钉在实验板顶部」改为「置顶这张便签」、主按钮「保存灵感」改为「保存便签」；主页长按菜单「钉到实验板顶部 / 取消图钉置顶」改为「置顶便签 / 取消置顶」、删除弹窗「丢掉这张灵感？」改为「删除这张便签？」；AI 幽默润色提示词中的「脑洞趣味」改为「俏皮趣味」。分类标签 `NOTE_TAGS` 从「脑洞点子 / 生活灵感 / 待实现」更名为「**随手记 / 生活记录 / 待办事项**」，并在 `useIdeaNotes.ts` 新增 `normalizeTag` 兼容映射（读取本地缓存、云端同步与草稿保存时自动将旧标签映射为新标签，保证已有便签正常归入新分类且卡片标签角标显示新名称）。 |
| 2026-12-31 | 便签分类改为可配置的增删改管理 | 便签分类不再硬编码（移除 `NOTE_TAGS` 常量引用），默认仍为「随手记 / 生活记录 / 待办事项」，用户可自由新增、改名、删除（最多 20 个、每个 1~10 字、不允许重名或空名，支持全部删空后只显示「全部 / 未分类」）；新增通用底部管理弹窗 `src/components/NoteTagManagerPopup.vue`（展示每个分类下便签数、顶部输入框新增、行内改名、删除前二次确认提示影响便签数量）与共享状态模块 `src/composables/useNoteTags.ts`；**改名**会同步把该分类下所有便签改为新名字（云端模式由后端 `PUT /note-tags` 事务批量执行 `UPDATE notes SET tag` 后刷新本地镜像，本地模式直接重写本地便签存储），**删除分类**不删除便签、只把该分类下便签改为未分类；入口有两处：便签首页筛选栏末尾「管理分类」胶囊按钮、便签编辑页「便签分类」右侧「管理分类」按钮（弹窗 `changed` 事件会同步修正页面当前选中的分类值）；分类配置持久化在本地 `note_tags_config_v1` 并通过后端新增的 `note_tag_configs` 表与 `/note-tags` GET/PUT 接口云端同步（云端未自定义而本机改过则自动上云），已部署到服务器并通过接口测试。 |
| 2026-12-31 | 工具首页 Banner 改版为 AI 冷知识展示 | 将 `src/pages/tools/index.vue` 顶部原「储物间 / 实用小工具合集 · 持续收纳中」静态横幅替换为**冷知识横幅**（保留主题色渐变底与装饰圆，左上灯泡图标 +「冷知识」标签 +「AI 生成 / 精选知识」徽章，右上「换一条 / 生成中」刷新按钮带旋转图标，中间流式输出冷知识正文并带闪烁光标「▍」，底部小字说明刷新策略）；新增 `src/composables/useFunFact.ts` 调用全局默认模型 `requestOpenAiChatStream` 流式生成 35~60 字真实有趣的冷知识（提示词约束不要标题/序号/引号/“你知道吗”开头，并把最近 12 条历史冷知识作为避重上下文防止重复），清洗前缀与首尾引号后展示并缓存最近一条到本地（`home_fun_fact_cache_v1` 实现秒开）与最近记录（`home_fun_fact_recent_v1`）；**刷新时机为每次冷启动进入小程序自动刷新一条新冷知识**（在 `App.vue onLaunch` 与首页 `onShow` 调用 `refreshFunFactOnLaunch`，内置会话级标记保证同一次启动只自动请求一次，切换 Tab 不重复扣模型额度），也可随时点「换一条」手动刷新；未配置 AI 模型或 AI 请求失败/过短时自动切换至内置 15 条精选冷知识池轮换（徽章变为「精选知识」），不会弹阻断弹窗打扰首页，手动点击时给出 Toast 说明。 |
| 2026-12-31 | AI 润色支持多风格选择 | 便签编辑页 AI 润色新增 5 种预设风格：自然通顺（默认）、精炼短句、文艺有画面、轻松幽默、清晰正式，每种风格有独立的专属润色提示词（均约束保留原意事实、不加标题序号引号解释）；主按钮文案实时显示当前风格（如「AI 润色 · 文艺有画面」），点击直接按当前风格流式润色；下方一排风格胶囊支持点击即切换风格并立即开始润色（正文为空时仅切换不报错）；所选风格持久化到本地记忆；撤销由单次备份升级为多步历史栈（`undoStack`，上限 10 步），连续尝试多种风格可一步步撤销回原稿，撤销按钮显示剩余可撤销步数；某次润色失败只回退本次快照恢复原内容。 |
| 2026-12-31 | 便签书写新增「AI 润色」 | 便签独立编辑页 `src/pages/lab/edit.vue` 纸张卡下方新增「AI 润色」按钮，调用全局默认模型（`requestOpenAiChatStream`）流式将润色结果直接写回正文输入框；润色规则约束为修正错别字/语病、精炼自然、严格保留原意与语气，不扩写、不加标题序号引号解释，有备注时把备注作为背景上下文供模型理解但不写入正文；润色期间正文框暂时禁用防光标冲突、按钮显示旋转图标与「AI 润色中…」，正文为空或未配置模型时分别给出提示与跳转「AI 模型接入」引导；润色前自动备份原文，完成后显示「撤销润色」按钮一键还原，请求失败自动恢复原稿并提示原因；离开页面自动中止润色流，润色未完成时点击保存会被拦截提示。 |
| 2026-12-31 | 灵感火花升级为流式输出（SSE） | `useAiModels.ts` 新增 `requestOpenAiChatStream`：微信小程序端通过 `wx.request` 开启 `enableChunked: true` 配合 `RequestTask.onChunkReceived` 接收 SSE 分块流（基础库 ≥2.20.2），非小程序端自动回退非流式请求；实现纯 JS 增量 UTF-8 解码器防止跨 chunk 汉字截断乱码（不依赖 TextDecoder），维护 SSE 行缓冲区仅处理完整 `data:` 行、忽略 `[DONE]` 与心跳注释，只读取 `delta.content`（过滤推理模型的 `reasoning_content` 思考过程），同 chunk 内多个 token 合并回调减少 `setData`；实验台卡片逐字流式展示脑洞并带闪烁光标「▍」，首个内容 token 到达前显示「AI 正在构思脑洞…」等待态；流式文本更新不再重挂 DOM 节点（改按请求会话 key 触发一次翻牌动画）；若中途断网但已有部分内容则保留部分脑洞并提示，离开页面 `onUnload` 自动 `abort()` 中止请求。 |
| 2026-12-31 | 灵感火花升级为 AI 实时生成 | 奇思妙想实验台顶部「灵感火花」卡片不再使用固定文案池（移除 `LAB_PROMPTS`），改为调用「AI 模型接入」列表第一位的全局默认模型实时生成脑洞；带系统提示词约束输出格式（20~45 字、无序号引号解释）并在返回后清洗前缀与引号；将上一条脑洞作为上下文传给模型避免重复相似；生成中显示旋转刷新图标、「思考中」文案与半透明过渡态；结果缓存至本地（`idea_lab_ai_prompt_cache`），下次进入秒开显示上一条；未配置模型时弹窗一键引导跳转「AI 模型接入」；请求失败保留原脑洞并弹窗/Toast 展示具体原因（含合法域名未配置提示）；`useAiModels.ts` 新增可复用的通用对话请求函数 `requestOpenAiChat`（非流式、兼容字符串与数组 content、45s 超时，适配推理模型参数规范）。 |
| 2026-12-31 | 全局 AI 模型接入（展示优化与对齐修复） | 「我的」页「AI 模型接入」右侧改为显示当前默认模型名称（未配置时显示「未配置」，过长省略号）；修复菜单单元格左侧图标与文字未垂直居中的问题（开启 `center` 并统一内部 flex 对齐与图标行高）。 |
| 2026-12-31 | 全局 AI 模型接入 | 「我的」页新增「AI 模型接入」入口（显示已配置模型数量），进入独立管理页 `src/pages/ai-model/index.vue`；预置深度求索（DeepSeek）、硅基流动、通义千问、智谱 GLM、Kimi 及自定义供应商（均走 OpenAI 兼容接口协议），自动带出默认接口地址与常用模型；模型卡片支持自绘手柄拖拽排序（固定行高 FLIP 让位动画，`catchtouchmove` 防止页面滚动穿透），列表第一位自动作为全局默认模型（带「默认」角标）；支持连通性测试（请求 `/chat/completions` 最小消息并返回耗时或错误原因，弹窗可查看详情）；新增/编辑弹窗组件 `src/components/AiModelPopup.vue` 采用浅色跟随主题风格，含「需兼容 OpenAI 的 API」徽章、模型可输可选下拉框、密码显隐眼睛图标、「查看文档」一键复制链接、左下角铅笔图标展开 Base URL 输入框；点击模型卡片编辑、长按菜单可删除；API Key 本地 BYOK 持久化存储不上传服务器，页面附微信合法域名配置提示。 |

> 未上线的预置占位卡片（单位换算、科学计算器、随机数、二维码工具、颜色转换、倒计时、日期计算、文本处理）已于后续清理移除，工具列表只展示已上线可直接使用的工具。后续新工具开发完成并配置路由后，再追加到工具列表。

## 开发约定

1. **README 同步更新（重要）**：每次新增、修改或移除项目级功能点（例如新增工具模块、调整 TabBar、变更主题/全局配置、更换组件库或技术栈、改动核心交互等），都必须在本文档的 **「功能与变更记录」** 表格中补充一行记录（写明日期、模块与具体变更说明）。
2. **Wot UI 组件类型声明**：新增页面里首次使用某个 `wd-xxx` 组件时，需同步在 `src/wot-components.d.ts` 的 `GlobalComponents` 接口中补充声明（不使用全量 `@wot-ui/ui/global`，避免类型检查检查库内所有未用组件源码报错）。
3. **Wot UI 函数式组件引入路径**：`useToast` 从 `@wot-ui/ui/components/wd-toast` 引入，`useDialog` 从 `@wot-ui/ui/components/wd-dialog` 引入；同时页面中需放置 `<wd-toast />` / `<wd-dialog />` 挂载点，并保证页面顶层包裹 `<wd-config-provider>` 且调用了 `useConfigProvider({ themeVars })` 以继承动态主题。
4. **新工具接入**：工具列表**只放已上线、可直接使用的工具**，不再添加未开发的占位卡片；新工具开发完成并在 `src/pages.json` 注册好页面路由后，再往 `src/pages/tools/index.vue` 的 `tools` 数组中追加对应项（`path` 为必填字段）。
