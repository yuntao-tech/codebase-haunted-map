"use client";

import { useState } from "react";
import { Check, Copy, Download, FileCode2, Sparkles, X } from "lucide-react";
import {
  buildKiroRefactorPrompt,
  getUiCopy,
  pickLocalized,
  type Locale,
} from "@/lib/i18n";
import type { CastleRoom } from "@/lib/schema";

type SpecTabKey = "requirements" | "design" | "tasks";

interface ExorcismDrawerProps {
  room: CastleRoom | null;
  isOpen: boolean;
  isHaunted: boolean;
  isExorcising: boolean;
  locale: Locale;
  onClose: () => void;
  onExportAndLight: (room: CastleRoom) => Promise<void> | void;
  onCopiedPrompt: () => void;
}

export function ExorcismDrawer({
  room,
  isOpen,
  isHaunted,
  isExorcising,
  locale,
  onClose,
  onExportAndLight,
  onCopiedPrompt,
}: ExorcismDrawerProps) {
  const [activeTab, setActiveTab] = useState<SpecTabKey>("requirements");
  const [copiedJustNow, setCopiedJustNow] = useState(false);

  const copy = getUiCopy(locale);
  const spec = room?.kiroSpec ?? null;

  const activeContent = spec
    ? activeTab === "requirements"
      ? spec.requirementsMd
      : activeTab === "design"
        ? spec.designMd
        : spec.tasksMd
    : "";

  const handleCopyPrompt = async () => {
    if (!spec) return;
    const promptText = buildKiroRefactorPrompt(spec.slug);
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; still notify cleanly
    }
    setCopiedJustNow(true);
    onCopiedPrompt();
    window.setTimeout(() => setCopiedJustNow(false), 1800);
  };

  return (
    <aside
      data-testid="exorcism-drawer"
      aria-hidden={!isOpen}
      className={`fixed top-[84px] right-4 bottom-4 z-45 flex w-[430px] max-w-[calc(100vw-32px)] flex-col rounded-2xl border border-purple-500/35 bg-[#0f0d1c]/96 p-4 shadow-[-16px_0_44px_rgba(0,0,0,0.68)] backdrop-blur-xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isOpen ? "translate-x-0" : "pointer-events-none translate-x-[470px]"
      }`}
    >
      {room && spec ? (
        <>
          {/* Drawer Header */}
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="text-lg leading-none">
                  {isHaunted ? "👻" : "🕯️"}
                </span>
                <h2 className="truncate text-[15.5px] font-bold text-amber-100">
                  {pickLocalized(room.name, locale)}
                </h2>
              </div>
              {room.ghostType && (
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="rounded-full border border-purple-400/35 bg-purple-950/60 px-2 py-0.5 text-[10.5px] font-semibold text-purple-200">
                    {copy.canvas.ghostTypes[room.ghostType]}
                  </span>
                  <span className="truncate font-mono text-[10.5px] text-slate-400">
                    .kiro/specs/{spec.slug}/
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="close-drawer-btn"
              aria-label={copy.drawer.closeAriaLabel}
              onClick={onClose}
              className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg bg-slate-400/14 text-slate-300 transition-colors hover:bg-slate-400/24 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* High-Risk Files & Objective Metrics */}
          <div className="mb-3 rounded-[10px] border border-slate-400/16 bg-[#090812]/78 p-3">
            <div className="mb-2 text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase">
              {copy.drawer.highRiskFilesTitle}
            </div>

            <div className="mb-2.5 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-slate-400/12 bg-slate-900/70 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">
                  {copy.drawer.metricsLoc}
                </div>
                <div className="font-mono text-[13px] font-bold text-slate-100">
                  {room.metrics.loc.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-slate-400/12 bg-slate-900/70 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">
                  {copy.drawer.metricsTests}
                </div>
                <div
                  className={`font-mono text-[13px] font-bold ${
                    room.metrics.testCount === 0
                      ? "text-purple-300"
                      : "text-amber-200"
                  }`}
                >
                  {room.metrics.testCount}
                </div>
              </div>
              <div className="rounded-lg border border-slate-400/12 bg-slate-900/70 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">
                  {copy.drawer.metricsCircular}
                </div>
                <div
                  className={`font-mono text-[13px] font-bold ${
                    room.metrics.circularDeps > 0
                      ? "text-red-300"
                      : "text-slate-200"
                  }`}
                >
                  {room.metrics.circularDeps}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              {room.metrics.files.map((filePath) => (
                <div
                  key={filePath}
                  className="flex items-center gap-1.5 font-mono text-[11.5px] text-purple-200"
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-purple-400" />
                  <span className="truncate">{filePath}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Kiro Spec Three-File Preview */}
          <div className="mb-1.5 text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase">
            {copy.drawer.specPreviewTitle}
          </div>

          <div className="mb-2 flex gap-1.5" role="tablist">
            {(
              [
                { key: "requirements", label: copy.drawer.tabRequirements },
                { key: "design", label: copy.drawer.tabDesign },
                { key: "tasks", label: copy.drawer.tabTasks },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`spec-tab-${tab.key}`}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex-1 cursor-pointer rounded-[7px] border px-2 py-1.5 font-mono text-[11px] transition-colors ${
                    selected
                      ? "border-purple-500 bg-violet-600/28 font-semibold text-slate-50"
                      : "border-slate-400/20 bg-[#1e1b30]/80 text-slate-400 hover:border-purple-400/40 hover:text-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <pre
            data-testid="spec-markdown-viewer"
            className="spec-scrollbar mb-3 flex-1 overflow-y-auto rounded-[10px] border border-slate-400/18 bg-[#07060e] p-3 font-mono text-[11.5px] leading-[1.58] whitespace-pre-wrap text-slate-200 select-text"
          >
            {activeContent}
          </pre>

          {/* Footer Actions */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={isExorcising}
              data-testid="export-and-light-btn"
              onClick={() => void onExportAndLight(room)}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[9px] bg-gradient-to-br from-amber-500 to-amber-600 px-3.5 py-2.5 text-[13px] font-extrabold text-[#090812] shadow-[0_0_20px_rgba(245,158,11,0.42)] transition-[filter,transform] duration-150 hover:brightness-108 active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
            >
              {isHaunted ? (
                <Sparkles className="h-4 w-4 shrink-0" />
              ) : (
                <Download className="h-4 w-4 shrink-0" />
              )}
              <span>
                {isHaunted
                  ? copy.drawer.exportAndLightCta
                  : copy.drawer.alreadyExorcisedCta}
              </span>
            </button>

            <button
              type="button"
              data-testid="copy-kiro-prompt-btn"
              onClick={() => void handleCopyPrompt()}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-400/25 bg-slate-400/12 px-3 py-2 text-[12px] font-medium text-slate-200 transition-colors hover:border-slate-300/40 hover:bg-slate-400/18"
            >
              {copiedJustNow ? (
                <Check className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-300" />
              )}
              <span>{copy.drawer.copyKiroPromptCta}</span>
            </button>
          </div>
        </>
      ) : null}
    </aside>
  );
}
