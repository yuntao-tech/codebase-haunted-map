# AGENTS.md — Codebase Haunted Map AI 协作开发总纲

> 本文件为 AI 编程助手（Kiro IDE、Cursor、Claude Code CLI、Antigravity `agy` 等）的最高优先级上下文索引与工程铁律。开始任何编码任务前，请先完整阅读本文件。

---

## 1. 项目一句话定位
**Codebase Haunted Map（代码古堡探照灯）** 是一款面向 **Kiroween 2026 Hackathon** 的开源架构可视化与重构驱动工具：无需 `git clone`，在 **5 秒内**将任意公开 GitHub 仓库渲染为**“业务侧翼 + 功能房间”双层哥特古堡平面图**，用毒舌但讨喜的小幽灵揪出超大文件、零单测、双向循环依赖等架构隐患，并一键生成符合 EARS 规范的 **`.kiro/specs/` 重构三件套**，逐个驱魔点亮整座古堡。

---

## 2. 宿主开发环境约束（macOS Apple Silicon 专用）
- **硬件与架构**：Apple Silicon（`arm64` / M 系列芯片），macOS 环境。
- **默认终端**：`zsh`（所有脚本、命令示例、环境变量注入均以 macOS `zsh` 语法为准，严禁输出 Windows PowerShell / CMD 命令或路径格式）。
- **包管理器**：统一使用 `pnpm`（若缺失可通过 `corepack enable pnpm` 启用）。
- **ARM64 原生依赖铁律**：
  - 严禁引入依赖本地 C++ Graphviz 或老旧 `node-gyp` 编译链的绘图包（避免在 Apple Silicon ARM64 与云端 Linux 部署环境间出现架构编译错误）。
  - 图布局统一采用纯 JS 实现的 **`elkjs`**，画布统一采用 **`@xyflow/react` (v12+)**，ZIP 打包统一采用浏览器端纯 JS 的 **`jszip`**。

---

## 3. 参赛红线与安全铁律（违反任意一条直接失去评奖资格）
1. **强制保留 `/.kiro` 目录**：
   - 根目录下的 `/.kiro/`（含 `steering/`、`specs/`、`hooks/`）是官方评审必查项。
   - **绝对禁止**在 `.gitignore` 中忽略 `.kiro`；必须在 `.gitignore` 显式写入 `!.kiro/` 与 `!.kiro/**`。
2. **零 API Key 泄露（Zero Secret Leakage）**：
   - 公开仓库（Public Repo）中严禁硬编码任何 `GITHUB_TOKEN`、`OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`GEMINI_API_KEY` 或真实凭证。
   - 所有外部 API 调用必须封装在 Next.js Server Route Handlers（`src/app/api/**/route.ts`）内，仅通过 `process.env.*` 读取。
   - 前端组件（`"use client"`）及 `public/presets/*.json` 严禁包含任何敏感 Token。
3. **免登录零等待体验（Zero-Auth & Instant Load）**：
   - **不开发任何注册/登录系统**（遵循官方视频与评审规则：打开即用）。
   - 首屏内置 3 个静态缓存预设（`public/presets/*.json`），首屏加载与切换耗时必须 **< 300ms**。
   - 实时扫描公开 GitHub 仓库采用免 Clone 漏斗，端到端耗时控制在 **< 5 秒**；若遇 GitHub API 限流或网络超时，优雅降级提示并引导一键体验预设仓库。
4. **“Scare Me, Then Make It Easy” 交互准则**：
   - 每个闹鬼房间的幽灵吐槽（`ghostRoast`）必须采用**第一人称幽默/微毒舌口吻**，结合真实代码指标（行数、0 单测、循环引用），英文严格控制在 **25 词以内**（中文 45 字以内）。
   - 任何警告气泡或报错弹窗下方**只允许出现唯一一个主行动按钮（Primary CTA）**，让用户笑完立刻知道下一步点哪里。

---

## 4. 仓库文档导航（Single Source of Truth）
编码实现时请按以下文档对齐细节，切勿凭空猜测：
- `README.md`：面向国际评委与 GitHub 访客的英文主文档（通过 30-second test）。
- `docs/01-项目整体说明.md`：项目背景、评委得分映射、核心用户旅程与 MVP 范围边界。
- `docs/02-全视图架构设计.md`：业务架构、功能架构、技术架构、免 Clone 解析算法与完整 `Zod` 数据契约（`CastleBlueprintSchema`）。
- `docs/03-开发任务清单.md`：从 Phase 0 到 Phase 6 的原子任务拆解（实施完一项请勾选 `[x]`）。
- `docs/04-整体冲刺计划与视频脚本.md`：截止时间锁、4 天排期、2 分 15 秒 YouTube 逐秒脚本与 Devpost 提交文案。
- `docs/05-原型图与交互视觉规范.md`：单屏 HUD 五大分区、配色 Token、节点尺寸与动效状态机规范。
- `prototype/codebase_haunted_map.html`：**高保真可交互视觉真值原型**（开发前端组件时请直接对齐其中的配色、探照灯、房间卡片、幽灵气泡与驱魔抽屉交互）。
- `.kiro/steering/*` & `.kiro/specs/*`：Kiro 原生规范文档，生成导出物与编写业务代码时同步遵循。

---

## 5. 推荐目标代码目录结构
初始化 Next.js 工程后，按以下目录组织源码：
```text
codebase-haunted-map/
├── .kiro/                          # [必留] Kiro Steering / Specs / Hooks
├── docs/                           # 项目设计、架构与任务文档
├── prototype/                      # 高保真 HTML 原型参考
├── public/
│   └── presets/                    # 3 个零延迟静态预设 JSON（如 legacy-shop-api.json）
├── src/
│   ├── app/
│   │   ├── layout.tsx              # 全局字体与暗黑主题装载
│   │   ├── page.tsx                # 100vw x 100vh 单屏 HUD 主工作台
│   │   └── api/
│   │       ├── scan/route.ts       # 免 Clone GitHub 仓库实时扫描接口
│   │       └── diff/route.ts       # 可选分支/PR 增量“新鬼入侵”检测接口
│   ├── components/
│   │   ├── hud/
│   │   │   ├── TopCommandBar.tsx   # 顶部 URL 输入、预设切换、分支对比、点亮进度条、中英切换
│   │   │   ├── SpotlightOverlay.tsx# 跟随鼠标坐标的 CSS 探照灯遮罩层
│   │   │   ├── ExorcismDrawer.tsx  # 右侧滑出驱魔台（展示高危文件 + Kiro Spec 三件套 Tabs）
│   │   │   └── VictoryModal.tsx    # 100% 净化全屏金色星尘与整仓 .kiro ZIP 下载弹窗
│   │   └── castle/
│   │       ├── CastleCanvas.tsx    # @xyflow/react 画布主容器 + MiniMap + 图例
│   │       ├── WingGroupNode.tsx   # 父节点：古堡业务侧翼容器
│   │       ├── CastleRoomNode.tsx  # 子节点：功能房间卡片 + 锚定幽灵吐槽气泡
│   │       └── CorridorEdge.tsx    # 正交走廊连线（支持双向红色脉冲死锁与净化恢复）
│   └── lib/
│       ├── schema.ts               # 前后端共用 Zod 数据契约（CastleBlueprintSchema）
│       ├── elk-layout.ts           # elkjs INCLUDE_CHILDREN 双层正交自动排布计算
│       ├── github-scanner.ts       # GitHub Trees API 骨架提取与大文件/循环引用静态扫描
│       ├── llm-architect.ts        # 结构化生成古堡蓝图与 EARS Kiro Specs
│       ├── kiro-zip.ts             # jszip 浏览器端打包导出 .kiro/specs/{slug}/
│       └── i18n.ts                 # EN / 中文 界面文案字典（默认 EN）
└── scripts/
    └── bootstrap-macos.zsh         # macOS 环境初始化与密钥安检脚本
```

---

## 6. AI 代理执行工作流（Implementation Loop）
1. **先读规范后写码**：每次开始新模块前，对照 `docs/02-全视图架构设计.md` 的 Schema 与 `.kiro/specs/` 中的验收标准。
2. **小步验证**：每完成一个阶段任务，在 `zsh` 运行：
   - 类型检查：`pnpm exec tsc --noEmit`
   - 生产构建验证：`pnpm build`
   - 密钥泄露扫描：`grep -rnE "(ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z-_]{35})" src/ public/ .kiro/ || echo "Clean"`
3. **同步更新进度**：每完成 `docs/03-开发任务清单.md` 中的任务，及时勾选状态，确保全链路可追踪。
