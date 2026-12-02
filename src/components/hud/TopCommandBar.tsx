"use client";

import { useState, type FormEvent } from "react";
import {
  PRESET_CATALOG,
  getUiCopy,
  pickLocalized,
  type Locale,
  type PresetId,
} from "@/lib/i18n";
import type { CastleBlueprint } from "@/lib/schema";

interface TopCommandBarProps {
  blueprint: CastleBlueprint;
  activePresetId: PresetId | null;
  repoInputValue: string;
  prMode: boolean;
  litCount: number;
  totalCount: number;
  locale: Locale;
  isScanning?: boolean;
  isCheckingPrDiff?: boolean;
  canCheckLivePrDiff?: boolean;
  onRepoInputChange: (value: string) => void;
  onScanSubmit: (repoUrl: string) => void;
  onSelectPreset: (presetId: PresetId) => void;
  onTogglePrMode: (enabled: boolean) => void;
  onToggleLocale: () => void;
}

export function TopCommandBar({
  blueprint,
  activePresetId,
  repoInputValue,
  prMode,
  litCount,
  totalCount,
  locale,
  isScanning = false,
  isCheckingPrDiff = false,
  canCheckLivePrDiff = false,
  onRepoInputChange,
  onScanSubmit,
  onSelectPreset,
  onTogglePrMode,
  onToggleLocale,
}: TopCommandBarProps) {
  const copy = getUiCopy(locale);
  const [inputFocused, setInputFocused] = useState(false);

  const pct = totalCount > 0 ? Math.round((litCount / totalCount) * 100) : 0;
  const hasPrBranch = Boolean(blueprint.prBranchName);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onScanSubmit(repoInputValue);
  };

  return (
    <header className="fixed top-3.5 right-4 left-4 z-40 flex h-[58px] items-center justify-between gap-2.5 rounded-[14px] border border-slate-400/16 bg-[#120f1f]/90 px-3.5 shadow-[0_14px_36px_rgba(0,0,0,0.55)] backdrop-blur-xl">
      {/* Left: Brand + Repo URL Scan + 3 Instant Presets */}
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-[9px] bg-gradient-to-br from-violet-600 to-amber-600 text-[17px] shadow-[0_0_16px_rgba(124,58,237,0.5)]">
            🏰
          </div>
          <span className="hidden text-[14.5px] font-bold tracking-[-0.01em] whitespace-nowrap text-slate-50 xl:inline">
            {copy.brand.title}
          </span>
        </div>

        {/* URL Scan Bar (Sprint 3 live endpoint ready) */}
        <form
          onSubmit={handleSubmit}
          className={`flex shrink-0 items-center gap-1.5 rounded-[9px] border bg-[#090812]/80 py-1 pr-1.5 pl-2.5 transition-colors ${
            inputFocused ? "border-purple-500/70" : "border-slate-400/22"
          }`}
        >
          <span aria-hidden="true" className="text-xs opacity-80">
            🔗
          </span>
          <input
            type="text"
            aria-label="GitHub repository URL"
            value={repoInputValue}
            placeholder={copy.commandBar.repoPlaceholder}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onChange={(event) => onRepoInputChange(event.target.value)}
            className="w-[165px] bg-transparent font-mono text-[12px] text-slate-200 outline-none placeholder:text-slate-500 2xl:w-[215px]"
          />
          <button
            type="submit"
            disabled={isScanning}
            data-testid="scan-submit-btn"
            className="cursor-pointer rounded-md bg-gradient-to-br from-violet-600 to-purple-600 px-2.5 py-1 text-[11.5px] font-semibold text-white transition-[filter,transform] duration-150 hover:-translate-y-px hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
          >
            {isScanning
              ? copy.commandBar.scanningAction
              : copy.commandBar.scanAction}
          </button>
        </form>

        {/* 3 Instant Preset Switcher Pills */}
        <nav
          aria-label={copy.commandBar.presetsAriaLabel}
          className="flex min-w-0 items-center gap-1.5 overflow-x-auto"
        >
          {PRESET_CATALOG.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`preset-pill-${preset.id}`}
                aria-pressed={isActive}
                onClick={() => onSelectPreset(preset.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-all ${
                  isActive
                    ? "border-amber-400 bg-amber-600/20 text-amber-100 shadow-[0_0_12px_rgba(245,158,11,0.22)]"
                    : "border-slate-400/20 bg-[#1e1b2e]/85 text-slate-300 hover:border-amber-400/60 hover:text-amber-100"
                }`}
              >
                <span aria-hidden="true">⚡</span>
                <span>{pickLocalized(preset.label, locale)}</span>
                <span className="hidden text-[10px] opacity-75 2xl:inline">
                  ({pickLocalized(preset.tag, locale)})
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Right: Branch / PR Diff + Illumination Progress + Locale Switcher */}
      <div className="flex shrink-0 items-center gap-2">
        <select
          aria-label="Branch comparison mode"
          data-testid="branch-mode-select"
          disabled={isCheckingPrDiff}
          value={prMode && hasPrBranch ? "pr" : "main"}
          onChange={(event) => onTogglePrMode(event.target.value === "pr")}
          className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium outline-none transition-colors disabled:cursor-wait disabled:opacity-60 ${
            prMode && hasPrBranch
              ? "border-rose-500/70 bg-rose-950/60 text-rose-100 shadow-[0_0_14px_rgba(244,63,94,0.28)]"
              : "border-slate-400/25 bg-slate-900/85 text-slate-200 hover:border-slate-300/40"
          }`}
        >
          <option value="main" className="bg-[#120f1f] text-slate-100">
            🔀 {copy.commandBar.branchMainLabel(blueprint.defaultBranch)}
          </option>
          {hasPrBranch ? (
            <option value="pr" className="bg-[#120f1f] text-rose-200">
              🚨 {copy.commandBar.branchPrLabel(blueprint.prBranchName!)}
            </option>
          ) : canCheckLivePrDiff ? (
            <option value="pr" className="bg-[#120f1f] text-amber-200">
              🔍{" "}
              {isCheckingPrDiff
                ? copy.commandBar.branchCheckingPrLabel
                : copy.commandBar.branchProbePrLabel}
            </option>
          ) : (
            <option
              value="pr"
              disabled
              className="bg-[#120f1f] text-slate-500"
            >
              — {copy.commandBar.branchNoPrLabel}
            </option>
          )}
        </select>

        {/* Illumination Meter */}
        <div
          data-testid="illumination-meter"
          className="flex items-center gap-2 rounded-[10px] border border-amber-400/30 bg-[#090812]/75 px-2.5 py-1.5"
        >
          <span aria-hidden="true" className="text-sm leading-none">
            🕯️
          </span>
          <div className="h-[7px] w-[68px] overflow-hidden rounded-full bg-slate-700/75">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 shadow-[0_0_10px_#f59e0b] transition-[width] duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span
            data-testid="illumination-label"
            className="text-[11.5px] font-bold whitespace-nowrap text-amber-300 tabular-nums"
          >
            {copy.commandBar.illuminationLabel(litCount, totalCount, pct)}
          </span>
        </div>

        {/* EN / 中文 Switcher */}
        <button
          type="button"
          data-testid="locale-toggle-btn"
          onClick={onToggleLocale}
          className="cursor-pointer rounded-lg border border-slate-400/28 bg-slate-400/14 px-2.5 py-1.5 text-[11.5px] font-semibold whitespace-nowrap text-slate-50 transition-colors hover:border-amber-400/50 hover:bg-slate-400/22"
        >
          {copy.commandBar.langToggle}
        </button>
      </div>
    </header>
  );
}
