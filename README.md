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

## 开发约定

1. **README 范围约定**：README 只记录项目层面的信息（项目概述、技术栈、快速开始、目录结构、后端服务与部署运维、通用开发约定等），**不记录具体功能细节与功能变更日志**。
2. **Wot UI 组件类型声明**：新增页面里首次使用某个 `wd-xxx` 组件时，需同步在 `src/wot-components.d.ts` 的 `GlobalComponents` 接口中补充声明（不使用全量 `@wot-ui/ui/global`，避免类型检查检查库内所有未用组件源码报错）。
3. **Wot UI 函数式组件引入路径**：`useToast` 从 `@wot-ui/ui/components/wd-toast` 引入，`useDialog` 从 `@wot-ui/ui/components/wd-dialog` 引入；同时页面中需放置 `<wd-toast />` / `<wd-dialog />` 挂载点，并保证页面顶层包裹 `<wd-config-provider>` 且调用了 `useConfigProvider({ themeVars })` 以继承动态主题。
4. **新工具接入**：工具列表**只放已上线、可直接使用的工具**，不再添加未开发的占位卡片；新工具开发完成并在 `src/pages.json` 注册好页面路由后，再往 `src/pages/tools/index.vue` 的 `tools` 数组中追加对应项（`path` 为必填字段）。
