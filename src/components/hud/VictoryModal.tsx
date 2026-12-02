"use client";

import type { CSSProperties } from "react";
import { Package } from "lucide-react";
import { getUiCopy, type Locale } from "@/lib/i18n";

interface VictoryModalProps {
  isOpen: boolean;
  locale: Locale;
  repoFullName: string;
  specCount: number;
  onDownloadAll: () => Promise<void> | void;
  onClose: () => void;
}

interface StardustParticle {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  opacity: number;
}

// Deterministic 40 golden stardust particles (no Math.random in render)
const STARDUST_PARTICLES: readonly StardustParticle[] = Array.from(
  { length: 40 },
  (_, index) => ({
    id: index,
    leftPct: ((index * 37 + 11) % 98) + 1,
    sizePx: 4 + (index % 5) * 1.5,
    durationSec: 3.4 + (index % 7) * 0.55,
    delaySec: (index % 10) * 0.35,
    driftPx: ((index % 2 === 0 ? 1 : -1) * (16 + (index % 5) * 10)),
    opacity: 0.65 + (index % 4) * 0.08,
  }),
);

export function VictoryModal({
  isOpen,
  locale,
  repoFullName,
  specCount,
  onDownloadAll,
  onClose,
}: VictoryModalProps) {
  if (!isOpen) return null;

  const copy = getUiCopy(locale);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-modal-title"
      data-testid="victory-modal"
      onClick={onClose}
      className="fixed inset-0 z-70 flex items-center justify-center overflow-hidden bg-[#080710]/78 backdrop-blur-md"
    >
      {/* 40 Golden Stardust Particles */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        {STARDUST_PARTICLES.map((particle) => {
          const style: CSSProperties & {
            "--duration": string;
            "--delay": string;
            "--drift": string;
          } = {
            left: `${particle.leftPct}%`,
            top: "-16px",
            width: `${particle.sizePx}px`,
            height: `${particle.sizePx}px`,
            opacity: particle.opacity,
            "--duration": `${particle.durationSec}s`,
            "--delay": `${particle.delaySec}s`,
            "--drift": `${particle.driftPx}px`,
          };
          return (
            <span
              key={particle.id}
              style={style}
              className="stardust-particle absolute rounded-full bg-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.95)]"
            />
          );
        })}
      </div>

      {/* Golden Celebration Card */}
      <div
        onClick={(event) => event.stopPropagation()}
        className="animate-pop-in relative z-10 w-[452px] max-w-[calc(100vw-32px)] rounded-[18px] border-[1.5px] border-amber-400 bg-gradient-to-b from-[#1e182e] to-[#120f1f] p-7 text-center shadow-[0_0_64px_rgba(251,191,36,0.34)]"
      >
        <div aria-hidden="true" className="text-[44px] leading-none">
          🕯️🏰✨
        </div>
        <h2
          id="victory-modal-title"
          className="mt-3 mb-2 text-[22px] font-extrabold tracking-tight text-amber-200"
        >
          {copy.victory.title}
        </h2>
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/12 px-3 py-0.5 font-mono text-[11px] text-amber-200">
          <span>{repoFullName}</span>
          <span>·</span>
          <span>{specCount} .kiro specs</span>
        </div>
        <p className="mb-5 text-[13.5px] leading-[1.58] text-slate-300">
          {copy.victory.description}
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="download-full-roadmap-btn"
            onClick={() => void onDownloadAll()}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-gradient-to-br from-amber-500 to-amber-600 px-4 py-2.5 text-[13px] font-extrabold text-[#090812] shadow-[0_0_22px_rgba(245,158,11,0.45)] transition-[filter,transform] duration-150 hover:brightness-108 active:scale-[0.99]"
          >
            <Package className="h-4 w-4 shrink-0" />
            <span>{copy.victory.downloadAllCta}</span>
          </button>

          <button
            type="button"
            data-testid="close-victory-btn"
            onClick={onClose}
            className="w-full cursor-pointer rounded-lg border border-slate-400/25 bg-slate-400/12 px-4 py-2 text-[12.5px] font-medium text-slate-200 transition-colors hover:border-slate-300/40 hover:bg-slate-400/18"
          >
            {copy.victory.keepExploringCta}
          </button>
        </div>
      </div>
    </div>
  );
}
