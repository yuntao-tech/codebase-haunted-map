import type { GhostType, LocalizedText, ScanErrorCode } from "./schema";

export type Locale = "en" | "zh";

export const DEFAULT_LOCALE: Locale = "en";

export type PresetId =
  | "legacy-shop-api"
  | "clean-saas-kit"
  | "agent-workflow-hub";

export interface PresetMeta {
  id: PresetId;
  repoFullName: string;
  url: string;
  label: LocalizedText;
  tag: LocalizedText;
  supportsPrDiff: boolean;
}

export const DEFAULT_PRESET_ID: PresetId = "legacy-shop-api";

export const PRESET_CATALOG: readonly PresetMeta[] = [
  {
    id: "legacy-shop-api",
    repoFullName: "acme-corp/legacy-shop-api",
    url: "/presets/legacy-shop-api.json",
    label: {
      en: "legacy-shop-api",
      zh: "legacy-shop-api",
    },
    tag: {
      en: "E-Commerce",
      zh: "电商遗留",
    },
    supportsPrDiff: true,
  },
  {
    id: "clean-saas-kit",
    repoFullName: "indie-dev/clean-saas-kit",
    url: "/presets/clean-saas-kit.json",
    label: {
      en: "clean-saas-kit",
      zh: "clean-saas-kit",
    },
    tag: {
      en: "1 Left!",
      zh: "仅剩 1 间",
    },
    supportsPrDiff: false,
  },
  {
    id: "agent-workflow-hub",
    repoFullName: "orbit-labs/agent-workflow-hub",
    url: "/presets/agent-workflow-hub.json",
    label: {
      en: "agent-workflow-hub",
      zh: "agent-workflow-hub",
    },
    tag: {
      en: "AI Agents",
      zh: "AI 多代理",
    },
    supportsPrDiff: true,
  },
] as const;

export function getPresetById(id: string): PresetMeta {
  return (
    PRESET_CATALOG.find((preset) => preset.id === id) ?? PRESET_CATALOG[0]
  );
}

export function pickLocalized(text: LocalizedText, locale: Locale): string {
  return text[locale];
}

export interface UiCopy {
  brand: {
    title: string;
    overviewPrefix: string;
  };
  commandBar: {
    repoPlaceholder: string;
    scanAction: string;
    scanningAction: string;
    presetsAriaLabel: string;
    branchMainLabel: (branch: string) => string;
    branchPrLabel: (prBranch: string) => string;
    branchProbePrLabel: string;
    branchCheckingPrLabel: string;
    branchNoPrLabel: string;
    illuminationLabel: (lit: number, total: number, pct: number) => string;
    langToggle: string;
  };
  canvas: {
    deadlockBadge: string;
    newGhostBadge: string;
    specReadyChip: string;
    locUnit: string;
    testsUnit: string;
    circularUnit: string;
    healthyRoomToast: string;
    prAlertToast: (branch: string, count: number) => string;
    noOpenPrToast: string;
    scanCompleteToast: (seconds: string) => string;
    radarTitle: string;
    legendHaunted: string;
    legendLit: string;
    legendDeadlock: string;
    spotlightOn: string;
    spotlightOff: string;
    ghostTypes: Record<GhostType, string>;
  };
  popover: {
    primaryCta: string;
  };
  drawer: {
    closeAriaLabel: string;
    highRiskFilesTitle: string;
    metricsLoc: string;
    metricsTests: string;
    metricsCircular: string;
    specPreviewTitle: string;
    tabRequirements: string;
    tabDesign: string;
    tabTasks: string;
    exportAndLightCta: string;
    alreadyExorcisedCta: string;
    copyKiroPromptCta: string;
    copiedPromptToast: string;
    exportedRoomToast: (slug: string) => string;
  };
  victory: {
    title: string;
    description: string;
    downloadAllCta: string;
    downloadAllToast: string;
    keepExploringCta: string;
  };
  errors: {
    bannerTitle: string;
    fallbackCta: string;
    messages: Record<ScanErrorCode, string>;
  };
}

export const UI_COPY: Record<Locale, UiCopy> = {
  en: {
    brand: {
      title: "Codebase Haunted Map",
      overviewPrefix: "30s Overview:",
    },
    commandBar: {
      repoPlaceholder: "https://github.com/owner/repo",
      scanAction: "Scan",
      scanningAction: "Scanning...",
      presetsAriaLabel: "Built-in repository presets",
      branchMainLabel: (branch) => `Branch: ${branch}`,
      branchPrLabel: (prBranch) => `PR Diff: ${prBranch}`,
      branchProbePrLabel: "Probe Open PR Diff...",
      branchCheckingPrLabel: "Checking PR Diff...",
      branchNoPrLabel: "No Active PR Diff",
      illuminationLabel: (lit, total, pct) => `${lit} / ${total} Lit (${pct}%)`,
      langToggle: "EN / 中文",
    },
    canvas: {
      deadlockBadge: "Circular Deadlock",
      newGhostBadge: "NEW GHOST",
      specReadyChip: "Spec Ready",
      locUnit: "LOC",
      testsUnit: "Tests",
      circularUnit: "Circular",
      healthyRoomToast: "Warm & healthy module — zero ghosts hiding here!",
      prAlertToast: (branch, count) =>
        `PR Diff (${branch}): ${count} new architectural ghost(s) detected!`,
      noOpenPrToast: "No open Pull Request detected on this repository right now.",
      scanCompleteToast: (seconds) =>
        `No-Clone Funnel: Castle blueprint synthesized in ${seconds}s!`,
      radarTitle: "Castle Radar",
      legendHaunted: "Haunted Debt",
      legendLit: "Lit / Spec Ready",
      legendDeadlock: "Circular Import",
      spotlightOn: "Spotlight: ON",
      spotlightOff: "Full Light",
      ghostTypes: {
        monolith: "Monolith Ghost",
        untested: "Untested Phantom",
        deadlock: "Circular Deadlock",
        legacy_crypt: "Legacy Crypt",
      },
    },
    popover: {
      primaryCta: "Exorcise with Kiro Spec →",
    },
    drawer: {
      closeAriaLabel: "Close Exorcism Drawer",
      highRiskFilesTitle: "High-Risk Source Files & Metrics",
      metricsLoc: "Est. LOC",
      metricsTests: "Unit Tests",
      metricsCircular: "Circular Links",
      specPreviewTitle: "Kiro Spec Bundle (.kiro/specs)",
      tabRequirements: "requirements.md",
      tabDesign: "design.md",
      tabTasks: "tasks.md",
      exportAndLightCta: "Export .kiro Spec & Light Room",
      alreadyExorcisedCta: "Download .kiro Spec Again",
      copyKiroPromptCta: "Copy Kiro IDE Refactor Prompt",
      copiedPromptToast: "Copied Kiro execution prompt to clipboard!",
      exportedRoomToast: (slug) =>
        `Exported .kiro/specs/${slug}/ — Room Illuminated!`,
    },
    victory: {
      title: "100% Castle Illuminated!",
      description:
        "Every architectural ghost has been exorcised into structured EARS specs. Drop /.kiro/specs/ straight into your repository!",
      downloadAllCta: "Download Full /.kiro Refactoring Roadmap",
      downloadAllToast: "Downloaded complete /.kiro/specs/ roadmap archive!",
      keepExploringCta: "Keep Exploring Blueprint",
    },
    errors: {
      bannerTitle: "Ghost at the Drawbridge",
      fallbackCta: "Load Instant Preset Castle →",
      messages: {
        INVALID_URL:
          "My lantern only maps public github.com/owner/repo gates—check that URL format!",
        REPO_NOT_FOUND_OR_PRIVATE:
          "The drawbridge is locked! That repo is either private or vanished into the mist.",
        RATE_LIMITED:
          "GitHub's gargoyles throttled our lantern! Explore an instant preset while the mist clears.",
        SCAN_TIMEOUT:
          "That labyrinth is too vast for a 5-second sprint—try a smaller repo or instant preset!",
        LLM_UNAVAILABLE:
          "Our castle architect ghost is napping right now—load an instant preset to keep exploring!",
        BLUEPRINT_VALIDATION_FAILED:
          "The ghost scribbled crooked blueprints! Try scanning again or explore an instant preset.",
        UNKNOWN_ERROR:
          "A poltergeist tripped over the cable—tap below to jump straight into a haunted preset!",
      },
    },
  },
  zh: {
    brand: {
      title: "代码古堡探照灯",
      overviewPrefix: "30秒全貌：",
    },
    commandBar: {
      repoPlaceholder: "https://github.com/owner/repo",
      scanAction: "极速扫描",
      scanningAction: "扫描中...",
      presetsAriaLabel: "内置极速预设仓库",
      branchMainLabel: (branch) => `主分支: ${branch}`,
      branchPrLabel: (prBranch) => `PR 对比: ${prBranch}`,
      branchProbePrLabel: "探测活跃 PR 增量...",
      branchCheckingPrLabel: "检测 PR 差异中...",
      branchNoPrLabel: "暂无 PR 对比分支",
      illuminationLabel: (lit, total, pct) => `点亮 ${lit} / ${total} (${pct}%)`,
      langToggle: "EN / 中文",
    },
    canvas: {
      deadlockBadge: "双向循环依赖死锁",
      newGhostBadge: "新鬼入侵",
      specReadyChip: "已生成 Spec",
      locUnit: "行",
      testsUnit: "单测",
      circularUnit: "循环依赖",
      healthyRoomToast: "该房间代码健康常亮，没有幽灵盘踞！",
      prAlertToast: (branch, count) =>
        `PR 增量对比（${branch}）：检测到 ${count} 处新鬼入侵！`,
      noOpenPrToast: "当前仓库暂无活跃开放的 Pull Request。",
      scanCompleteToast: (seconds) =>
        `免 Clone 探针：${seconds} 秒完成古堡架构蓝图绘制！`,
      radarTitle: "古堡全局雷达",
      legendHaunted: "闹鬼技术债",
      legendLit: "常亮 / 已净化",
      legendDeadlock: "双向循环死锁",
      spotlightOn: "探照灯: 开",
      spotlightOff: "全局常亮",
      ghostTypes: {
        monolith: "巨型文件幽灵",
        untested: "裸奔零单测幽灵",
        deadlock: "双向循环死锁",
        legacy_crypt: "祖传工具墓穴",
      },
    },
    popover: {
      primaryCta: "生成 Kiro Spec 驱魔方案 →",
    },
    drawer: {
      closeAriaLabel: "关闭驱魔诊断台",
      highRiskFilesTitle: "关联高危源码文件与客观指标",
      metricsLoc: "估算行数",
      metricsTests: "单测数量",
      metricsCircular: "循环引用",
      specPreviewTitle: "Kiro Spec 三件套预览（.kiro/specs）",
      tabRequirements: "requirements.md",
      tabDesign: "design.md",
      tabTasks: "tasks.md",
      exportAndLightCta: "导出 .kiro Spec 并点亮房间",
      alreadyExorcisedCta: "重新下载 .kiro Spec 压缩包",
      copyKiroPromptCta: "复制 Kiro IDE 执行指令",
      copiedPromptToast: "已复制 Kiro 执行指令到剪贴板！",
      exportedRoomToast: (slug) =>
        `已导出 .kiro/specs/${slug}/ —— 房间成功点亮！`,
    },
    victory: {
      title: "100% 全堡净化点亮达成！",
      description:
        "所有技术债幽灵均已转化为标准 EARS 重构契约，可直接导入本地仓库 /.kiro/specs/ 一键执行！",
      downloadAllCta: "打包下载整仓 /.kiro 重构路线图",
      downloadAllToast: "已打包下载整仓完整 /.kiro/specs/ 重构路线图！",
      keepExploringCta: "继续探索古堡蓝图",
    },
    errors: {
      bannerTitle: "古堡吊桥幽灵拦路",
      fallbackCta: "一键体验内置古堡预设 →",
      messages: {
        INVALID_URL:
          "探照灯只认公开的 github.com/owner/repo 城门，请检查仓库链接格式！",
        REPO_NOT_FOUND_OR_PRIVATE:
          "吊桥锁死了！这个仓库可能是私有的，或者早已消失在迷雾里。",
        RATE_LIMITED:
          "GitHub 石像鬼触发了限流！先逛逛内置古堡预设，稍等片刻再扫。",
        SCAN_TIMEOUT:
          "这座代码迷宫太大，5 秒探针没跑完——换个轻量仓库或先看内置预设！",
        LLM_UNAVAILABLE:
          "古堡架构师幽灵正在打盹，点击下方立即体验零延迟内置预设！",
        BLUEPRINT_VALIDATION_FAILED:
          "小幽灵把蓝图画歪了，请重试一次或直接体验内置古堡预设！",
        UNKNOWN_ERROR:
          "调皮幽灵绊断了探照灯电线，点击下方秒进内置古堡继续探索！",
      },
    },
  },
};

export function getUiCopy(locale: Locale): UiCopy {
  return UI_COPY[locale];
}

export function buildKiroRefactorPrompt(slug: string): string {
  return `Execute tasks in /.kiro/specs/${slug}/tasks.md following /.kiro/steering/ears-spec-standard.md`;
}
