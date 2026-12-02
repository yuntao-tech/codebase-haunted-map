"use client";

import {
  getPresetById,
  getUiCopy,
  pickLocalized,
  type Locale,
  type PresetId,
} from "@/lib/i18n";
import type { ScanErrorResponse } from "@/lib/schema";

interface GhostErrorBannerProps {
  error: ScanErrorResponse | null;
  locale: Locale;
  onDismiss: () => void;
  onLoadFallbackPreset: (presetId: PresetId) => void;
}

export function GhostErrorBanner({
  error,
  locale,
  onDismiss,
  onLoadFallbackPreset,
}: GhostErrorBannerProps) {
  if (!error) return null;

  const copy = getUiCopy(locale);
  const fallbackPreset = getPresetById(error.fallbackPresetId);

  return (
    <aside
      role="alert"
      data-testid="ghost-error-banner"
      className="animate-pop-in fixed top-[84px] right-4 z-35 w-[min(420px,calc(100vw-32px))] rounded-2xl border border-purple-400/50 bg-[#141024]/95 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.75),0_0_28px_rgba(168,85,247,0.28)] backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="animate-ghost-bob inline-flex h-8 w-8 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-950/60 text-lg"
          >
            👻
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-[13px] font-bold text-slate-50">
                {copy.errors.bannerTitle}
              </h2>
              <span className="rounded-md border border-purple-400/35 bg-purple-950/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-200">
                {error.code}
              </span>
              {typeof error.retryAfterSeconds === "number" && (
                <span className="rounded-md border border-amber-400/35 bg-amber-950/50 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                  {error.retryAfterSeconds}s
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          aria-label="Dismiss error banner"
          onClick={onDismiss}
          className="cursor-pointer rounded-lg px-1.5 py-0.5 text-sm leading-none text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
        >
          ×
        </button>
      </div>

      <p className="mt-2.5 text-[12.5px] leading-relaxed text-slate-200">
        {pickLocalized(error.ghostMessage, locale)}
      </p>

      {/* Strictly ONE primary CTA per "Scare Me, Then Make It Easy" */}
      <div className="mt-3.5">
        <button
          type="button"
          data-testid="ghost-error-fallback-btn"
          onClick={() => onLoadFallbackPreset(fallbackPreset.id)}
          className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2 text-[12.5px] font-bold text-slate-950 shadow-[0_6px_20px_rgba(245,158,11,0.35)] transition-[filter,transform] duration-150 hover:-translate-y-px hover:brightness-110"
        >
          {copy.errors.fallbackCta}
        </button>
      </div>
    </aside>
  );
}
