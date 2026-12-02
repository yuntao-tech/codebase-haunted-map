"use client";

import { memo } from "react";
import type { NodeProps } from "@xyflow/react";
import type { WingFlowNode } from "@/lib/elk-layout";
import { pickLocalized } from "@/lib/i18n";

function WingGroupNodeComponent({ data }: NodeProps<WingFlowNode>) {
  const { wing, roomCount, litCount, hauntedCount, locale } = data;
  const isWingFullyLit = hauntedCount === 0 && roomCount > 0;

  return (
    <div
      data-testid={`wing-node-${wing.id}`}
      className={`pointer-events-none relative h-full w-full rounded-2xl backdrop-blur-md transition-colors duration-500 ${
        isWingFullyLit
          ? "border-[1.5px] border-dashed border-amber-400/35 bg-[#191522]/72 shadow-[inset_0_0_28px_rgba(245,158,11,0.06)]"
          : "border-[1.5px] border-dashed border-violet-500/38 bg-[#131122]/74 shadow-[inset_0_0_28px_rgba(124,58,237,0.08)]"
      }`}
    >
      {/* Top 64px Header Zone matching ELK wing top padding */}
      <div className="flex h-[56px] flex-col justify-center border-b border-slate-400/12 px-4 pt-2 pb-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true" className="text-sm leading-none">
              🏰
            </span>
            <h2 className="truncate text-[13px] font-bold tracking-[0.015em] text-purple-200">
              {pickLocalized(wing.title, locale)}
            </h2>
          </div>

          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
              isWingFullyLit
                ? "border-amber-400/35 bg-amber-500/15 text-amber-200"
                : "border-purple-400/35 bg-purple-500/15 text-purple-200"
            }`}
          >
            {isWingFullyLit ? `🕯️ ${litCount}/${roomCount}` : `👻 ${hauntedCount}`}
          </span>
        </div>

        <p className="mt-0.5 truncate text-[11px] leading-snug text-slate-400">
          {pickLocalized(wing.purpose, locale)}
        </p>
      </div>
    </div>
  );
}

export const WingGroupNode = memo(WingGroupNodeComponent);
