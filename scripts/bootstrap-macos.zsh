#!/usr/bin/env zsh
# macOS (Apple Silicon ARM64) 一键初始化与提交前安全自检脚本
set -euo pipefail

MODE="${1:-help}"

if [[ "$MODE" == "init" ]]; then
  echo "🏰 [1/4] 检查 macOS Node & pnpm 环境 (Architecture: $(uname -m))..."
  if ! command -v pnpm &> /dev/null; then
    echo "未检测到 pnpm，正在通过 corepack 启用..."
    corepack enable pnpm
  fi

  if [[ ! -d ".git" ]]; then
    echo "🏰 [1.5/4] 初始化本地 Git 仓库..."
    git init
  fi

  if [[ ! -f "package.json" ]]; then
    echo "🏰 [2/4] 初始化 Next.js (App Router + TypeScript + Tailwind) 脚手架..."
    pnpm create next-app@latest temp-next-init --typescript --tailwind --eslint --app --src-dir --use-pnpm --disable-git --yes
    for item in temp-next-init/*(DN); do
      base="${item:t}"
      case "$base" in
        .|..|.git|.gitignore|README.md|.kiro|docs|prototype|presets-sample|scripts|.env|.env.*)
          continue
          ;;
      esac
      if [[ ! -e "$base" ]]; then
        mv "$item" "./$base"
      fi
    done
    rm -rf temp-next-init
  fi

  echo "🏰 [3/4] 安装纯 JS 图计算与动效依赖 (Apple Silicon ARM64 零编译兼容)..."
  pnpm add @xyflow/react elkjs framer-motion lucide-react zod jszip

  echo "🏰 [4/4] 准备本地预设目录与 .env.local..."
  mkdir -p public/presets
  if [[ ! -f "public/presets/legacy-shop-api.json" && -f "presets-sample/legacy-shop-api.json" ]]; then
    cp presets-sample/legacy-shop-api.json public/presets/legacy-shop-api.json
  fi
  if [[ ! -f ".env.local" ]]; then
    cp .env.example .env.local
    echo "✅ 已生成 .env.local（请填入你的 GITHUB_TOKEN 与 API Key）"
  fi
  echo "🎉 初始化完成！运行 'pnpm dev' 启动开发服务器，或运行 'open prototype/codebase_haunted_map.html' 查看高保真原型。"

elif [[ "$MODE" == "audit" ]]; then
  echo "🔍 [1/5] 检查 /.kiro 目录是否被 Git 正常追踪..."
  if git check-ignore -q .kiro 2>/dev/null; then
    echo "❌ 警告：/.kiro 被 .gitignore 忽略了！请检查 .gitignore 中的 !.kiro/ 规则。"
    exit 1
  else
    echo "✅ /.kiro 目录未被忽略。"
  fi

  echo "🔍 [2/5] 检查 .env.local 是否被严格屏蔽且未被 Git 跟踪..."
  if ! git check-ignore -q .env.local 2>/dev/null; then
    echo "❌ 警告：.env.local 未被 .gitignore 忽略！请检查 .gitignore 中的 .env* 规则。"
    exit 1
  fi
  if git ls-files --error-unmatch .env.local >/dev/null 2>&1; then
    echo "❌ 严重警告：.env.local 已被 Git 跟踪！请立即执行 git rm --cached .env.local。"
    exit 1
  fi
  echo "✅ .env.local 已被 .gitignore 屏蔽且未被 Git 跟踪。"

  echo "🔍 [3/5] 扫描源码与配置是否存在硬编码密钥或 NEXT_PUBLIC_ 密钥泄露..."
  if grep -rnE "(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35})" src/ public/ .kiro/ README.md docs/ scripts/ .env.example 2>/dev/null; then
    echo "❌ 严重警告：检测到疑似硬编码 API Key，请立即移入 .env.local！"
    exit 1
  fi
  if grep -rnE "NEXT_PUBLIC_[A-Z0-9_]*(TOKEN|KEY|SECRET)" src/ 2>/dev/null; then
    echo "❌ 严重警告：检测到客户端 NEXT_PUBLIC_ 敏感变量引用！"
    exit 1
  fi
  echo "✅ 未发现硬编码密钥或 NEXT_PUBLIC_ 敏感暴露。"

  echo "🔍 [4/5] 检查 11 项 /.kiro 评审资产、门面文档与 Hook JSON 合法性..."
  required_files=(
    ".kiro/steering/product-ux-ghost.md"
    ".kiro/steering/ears-spec-standard.md"
    ".kiro/steering/architecture-and-security.md"
    ".kiro/specs/castle-elk-canvas/requirements.md"
    ".kiro/specs/castle-elk-canvas/design.md"
    ".kiro/specs/castle-elk-canvas/tasks.md"
    ".kiro/specs/no-clone-scanner/requirements.md"
    ".kiro/specs/no-clone-scanner/design.md"
    ".kiro/specs/no-clone-scanner/tasks.md"
    ".kiro/hooks/api-key-exorcist.json"
    ".kiro/hooks/preset-schema-guard.json"
    "README.md"
    "LICENSE"
    "vercel.json"
  )
  for f in "${required_files[@]}"; do
    if [[ -f "$f" ]]; then
      echo "  ✓ $f"
    else
      echo "  ✗ 缺失: $f"
      exit 1
    fi
  done
  for hook_file in ".kiro/hooks/api-key-exorcist.json" ".kiro/hooks/preset-schema-guard.json"; do
    node -e 'const fs = require("node:fs"); JSON.parse(fs.readFileSync(process.argv[1], "utf8"));' "$hook_file"
    echo "  ✓ Hook JSON 解析通过: $hook_file"
  done

  echo "🔍 [5/5] 检查 Apple Silicon / Linux 纯 JS 依赖合规性..."
  node -e '
    const fs = require("node:fs");
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    for (const req of ["@xyflow/react", "elkjs", "jszip"]) {
      if (!deps[req]) {
        console.error("❌ 缺少核心纯 JS 依赖:", req);
        process.exit(1);
      }
    }
    for (const banned of ["graphviz", "node-gyp", "canvas", "sharp"]) {
      if (deps[banned]) {
        console.error("❌ 检测到高风险原生编译依赖:", banned);
        process.exit(1);
      }
    }
    console.log("  ✓ 核心依赖齐全且无原生 C++/node-gyp 编译风险 (@xyflow/react, elkjs, jszip)");
  '
  echo "🏆 全部参赛合规检查通过！"

else
  echo "用法："
  echo "  zsh scripts/bootstrap-macos.zsh init   # 在当前目录初始化 Next.js 与核心依赖"
  echo "  zsh scripts/bootstrap-macos.zsh audit  # 提交 GitHub 前运行安全与 Kiro 合规自检"
fi
