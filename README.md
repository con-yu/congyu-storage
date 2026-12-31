# 储物间

一个收集实用小工具的微信小程序（工具箱合集），把常用的小工具都收进「储物间」。

## 基础信息

- **应用名称**：储物间
- **微信小程序 AppID**：`wxa9a96ef4cda988b9`
- **仓库地址**：https://github.com/con-yu/congyu-storage
- **当前支持平台**：微信小程序（`mp-weixin`）

## 技术栈

- **uni-app**：`3.0.0-5030920261208003`（官方正式稳定版，Vue 3 + `<script setup>` + TypeScript）
- **构建工具**：Vite `5.2.8`
- **组件库**：Wot UI（`@wot-ui/ui` `^2.6.0`，通过 `easycom` 按需引入）
- **样式**：原生 CSS + CSS 变量主题方案，Sass（供 Wot UI 编译）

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
├── App.vue                     # 应用入口（全局启动逻辑、全局样式）
├── manifest.json               # uni-app 应用配置（名称、微信 AppID 等）
├── pages.json                  # 页面路由、easycom 规则、原生 TabBar 配置
├── composables/
│   ├── useTheme.ts             # 全局动态主题管理（预设色板、持久化、TabBar 换色）
│   ├── useIdeaNotes.ts         # 实验台便签数据模型、本地持久化、图片存删与纸色/标签常量
│   └── useAiModels.ts          # 全局 AI 模型配置存取、供应商预置及 OpenAI 兼容连通性测试
├── components/
│   └── AiModelPopup.vue        # 添加/编辑 AI 模型弹窗（浅色主题风格、可折叠 Base URL）
├── pages/
│   ├── tools/index.vue         # Tab 1：工具列表
│   ├── mine/index.vue          # Tab 2：我的（含主题外观面板、AI 模型接入入口）
│   ├── ai-model/
│   │   └── index.vue           # AI 模型管理页（拖拽排序、首位默认、连通性测试）
│   └── lab/
│       ├── index.vue           # 奇思妙想实验台：灵感便签拼贴墙主页
│       └── edit.vue            # 奇思妙想实验台：新建/编辑便签页
├── static/tabbar/              # 原生 TabBar 普通态及各主题选中态图标
└── wot-components.d.ts         # 按需声明实际使用的 Wot UI 全局组件类型
```

## 功能与变更记录

| 日期 | 模块 / 功能点 | 说明 |
| --- | --- | --- |
| 2026-12-31 | 框架初始化 | 基于 uni-app `vite-ts` 官方模板初始化（Vue 3 + Vite + TS），配置应用名称「储物间」及微信 AppID `wxa9a96ef4cda988b9`。 |
| 2026-12-31 | 双 Tab 基础框架 | 新增「工具列表」（品牌横幅、本地搜索过滤、三列工具卡片宫格、预置 9 个工具占位）和「我的」（头像卡片、功能菜单）两个页面与原生 TabBar，配套四宫格/人形矢量图标。 |
| 2026-12-31 | 接入 Wot UI 组件库 | 引入新版 `@wot-ui/ui`（v2.x），配置 `easycom` 自动按需引入；工具页换用 `wd-search`、`wd-icon`、`wd-toast`（`useToast`），我的页换用 `wd-cell-group` / `wd-cell` 与 `wd-dialog`（`useDialog`）；通过 `src/wot-components.d.ts` 按需声明全局组件类型。 |
| 2026-12-31 | 动态主题切换 | 默认主题为「湖水青 `#0d9488`」；内置 8 套主题色板（湖水青、暖琥珀、摩卡棕、松柏绿、静谧蓝、鸢尾紫、赤陶橘、暗夜墨黑）；基于 `wd-config-provider` + `useConfigProvider` 实现页面与弹窗/Toast 同步换色；横幅、头像渐变使用主题 CSS 变量；TabBar 文字色与选中态图标同步切换；主题选择本地持久化；「我的」页新增「主题外观」色卡切换面板。 |
| 2026-12-31 | 奇思妙想实验台（首个正式工具） | 新增便签拼贴墙主页 `src/pages/lab/index.vue` 与独立编辑页 `src/pages/lab/edit.vue`；支持正文、独立备注、最多 9 张图片（`uni.saveFile` 持久化存储、预览、删除便签/移除图片时清理本地文件）、6 色便签纸切换、图钉置顶、3 类标签筛选及编辑打标签；视觉采用点阵实验板 + 纸胶带/立体图钉 + 6 色纸张 + 固定微倾斜角双列错落瀑布流；动效包含贴纸回弹入场、按压回正、揉纸消散删除、「灵感火花」脑洞换词翻牌、悬浮按钮旋转微交互；长按卡片或点右下角 ⋮ 弹出操作菜单，删除需二次确认；工具列表首位入口已接通跳转，整体跟随全局动态主题色。 |
| 2026-12-31 | 小程序更名「储物间」 | 去除原名称中的个人名字样：应用名改为「储物间」（`manifest.json` 的 `name`、页面导航栏标题、首页横幅）；「我的」页昵称改为「储物间主人」、头像单字改为「储」，页脚与「关于储物间」弹窗标题同步更新，README 全文同步替换。 |
| 2026-12-31 | AI 润色支持多风格选择 | 便签编辑页 AI 润色新增 5 种预设风格：自然通顺（默认）、精炼短句、文艺有画面、轻松幽默、清晰正式，每种风格有独立的专属润色提示词（均约束保留原意事实、不加标题序号引号解释）；主按钮文案实时显示当前风格（如「AI 润色 · 文艺有画面」），点击直接按当前风格流式润色；下方一排风格胶囊支持点击即切换风格并立即开始润色（正文为空时仅切换不报错）；所选风格持久化到本地记忆；撤销由单次备份升级为多步历史栈（`undoStack`，上限 10 步），连续尝试多种风格可一步步撤销回原稿，撤销按钮显示剩余可撤销步数；某次润色失败只回退本次快照恢复原内容。 |
| 2026-12-31 | 便签书写新增「AI 润色」 | 便签独立编辑页 `src/pages/lab/edit.vue` 纸张卡下方新增「AI 润色」按钮，调用全局默认模型（`requestOpenAiChatStream`）流式将润色结果直接写回正文输入框；润色规则约束为修正错别字/语病、精炼自然、严格保留原意与语气，不扩写、不加标题序号引号解释，有备注时把备注作为背景上下文供模型理解但不写入正文；润色期间正文框暂时禁用防光标冲突、按钮显示旋转图标与「AI 润色中…」，正文为空或未配置模型时分别给出提示与跳转「AI 模型接入」引导；润色前自动备份原文，完成后显示「撤销润色」按钮一键还原，请求失败自动恢复原稿并提示原因；离开页面自动中止润色流，润色未完成时点击保存会被拦截提示。 |
| 2026-12-31 | 灵感火花升级为流式输出（SSE） | `useAiModels.ts` 新增 `requestOpenAiChatStream`：微信小程序端通过 `wx.request` 开启 `enableChunked: true` 配合 `RequestTask.onChunkReceived` 接收 SSE 分块流（基础库 ≥2.20.2），非小程序端自动回退非流式请求；实现纯 JS 增量 UTF-8 解码器防止跨 chunk 汉字截断乱码（不依赖 TextDecoder），维护 SSE 行缓冲区仅处理完整 `data:` 行、忽略 `[DONE]` 与心跳注释，只读取 `delta.content`（过滤推理模型的 `reasoning_content` 思考过程），同 chunk 内多个 token 合并回调减少 `setData`；实验台卡片逐字流式展示脑洞并带闪烁光标「▍」，首个内容 token 到达前显示「AI 正在构思脑洞…」等待态；流式文本更新不再重挂 DOM 节点（改按请求会话 key 触发一次翻牌动画）；若中途断网但已有部分内容则保留部分脑洞并提示，离开页面 `onUnload` 自动 `abort()` 中止请求。 |
| 2026-12-31 | 灵感火花升级为 AI 实时生成 | 奇思妙想实验台顶部「灵感火花」卡片不再使用固定文案池（移除 `LAB_PROMPTS`），改为调用「AI 模型接入」列表第一位的全局默认模型实时生成脑洞；带系统提示词约束输出格式（20~45 字、无序号引号解释）并在返回后清洗前缀与引号；将上一条脑洞作为上下文传给模型避免重复相似；生成中显示旋转刷新图标、「思考中」文案与半透明过渡态；结果缓存至本地（`idea_lab_ai_prompt_cache`），下次进入秒开显示上一条；未配置模型时弹窗一键引导跳转「AI 模型接入」；请求失败保留原脑洞并弹窗/Toast 展示具体原因（含合法域名未配置提示）；`useAiModels.ts` 新增可复用的通用对话请求函数 `requestOpenAiChat`（非流式、兼容字符串与数组 content、45s 超时，适配推理模型参数规范）。 |
| 2026-12-31 | 全局 AI 模型接入（展示优化与对齐修复） | 「我的」页「AI 模型接入」右侧改为显示当前默认模型名称（未配置时显示「未配置」，过长省略号）；修复菜单单元格左侧图标与文字未垂直居中的问题（开启 `center` 并统一内部 flex 对齐与图标行高）。 |
| 2026-12-31 | 全局 AI 模型接入 | 「我的」页新增「AI 模型接入」入口（显示已配置模型数量），进入独立管理页 `src/pages/ai-model/index.vue`；预置深度求索（DeepSeek）、硅基流动、通义千问、智谱 GLM、Kimi 及自定义供应商（均走 OpenAI 兼容接口协议），自动带出默认接口地址与常用模型；模型卡片支持自绘手柄拖拽排序（固定行高 FLIP 让位动画，`catchtouchmove` 防止页面滚动穿透），列表第一位自动作为全局默认模型（带「默认」角标）；支持连通性测试（请求 `/chat/completions` 最小消息并返回耗时或错误原因，弹窗可查看详情）；新增/编辑弹窗组件 `src/components/AiModelPopup.vue` 采用浅色跟随主题风格，含「需兼容 OpenAI 的 API」徽章、模型可输可选下拉框、密码显隐眼睛图标、「查看文档」一键复制链接、左下角铅笔图标展开 Base URL 输入框；点击模型卡片编辑、长按菜单可删除；API Key 本地 BYOK 持久化存储不上传服务器，页面附微信合法域名配置提示。 |

> 未来计划上线的工具模块（当前在工具列表中以占位卡片展示）：单位换算、科学计算器、随机数、二维码工具、颜色转换、倒计时、密码生成、日期计算、文本处理。

## 开发约定

1. **README 同步更新（重要）**：每次新增、修改或移除项目级功能点（例如新增工具模块、调整 TabBar、变更主题/全局配置、更换组件库或技术栈、改动核心交互等），都必须在本文档的 **「功能与变更记录」** 表格中补充一行记录（写明日期、模块与具体变更说明）。
2. **Wot UI 组件类型声明**：新增页面里首次使用某个 `wd-xxx` 组件时，需同步在 `src/wot-components.d.ts` 的 `GlobalComponents` 接口中补充声明（不使用全量 `@wot-ui/ui/global`，避免类型检查检查库内所有未用组件源码报错）。
3. **Wot UI 函数式组件引入路径**：`useToast` 从 `@wot-ui/ui/components/wd-toast` 引入，`useDialog` 从 `@wot-ui/ui/components/wd-dialog` 引入；同时页面中需放置 `<wd-toast />` / `<wd-dialog />` 挂载点，并保证页面顶层包裹 `<wd-config-provider>` 且调用了 `useConfigProvider({ themeVars })` 以继承动态主题。
4. **新工具接入**：在 `src/pages/tools/index.vue` 的 `tools` 数组中为对应工具项补充页面路径 `path`（并注册到 `src/pages.json`），点击卡片会自动跳转。
