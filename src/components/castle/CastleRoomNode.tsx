"use client";

import { memo } from "react";
import { Handle, NodeToolbar, Position, type NodeProps } from "@xyflow/react";
import type { RoomFlowNode } from "@/lib/elk-layout";
import { getUiCopy, pickLocalized } from "@/lib/i18n";

const HIDDEN_HANDLE_CLASS =
  "!h-2 !w-2 !border-0 !bg-transparent !opacity-0 pointer-events-none";

function CastleRoomNodeComponent({ data }: NodeProps<RoomFlowNode>) {
  const {
    room,
    locale,
    isHaunted,
    isPrAlert,
    isExorcising,
    isRecentlyPurified,
    isSelected,
    onOpenDrawer,
  } = data;

  const copy = getUiCopy(locale);

  const stateClass = isPrAlert
    ? "room-pr-alert"
    : isHaunted
      ? "room-haunted"
      : "room-lit";

  const selectedClass = isSelected
    ? "ring-2 ring-amber-300 ring-offset-2 ring-offset-[#090812]"
    : "";

  const chipClass = isPrAlert
    ? "border-rose-400/45 bg-rose-950/55 text-rose-200"
    : isHaunted
      ? "border-purple-400/45 bg-purple-950/50 text-fuchsia-200"
      : "border-amber-400/40 bg-amber-950/40 text-amber-200";

  const showPopover = isSelected && isHaunted && Boolean(room.ghostRoast);

  return (
    <div className="relative h-full w-full">
      {/* 4-sided orthogonal handles for crisp corridor routing */}
      <Handle
        id="top-in"
        type="target"
        position={Position.Top}
        className={HIDDEN_HANDLE_CLASS}
      />
      <Handle
        id="top-out"
        type="source"
        position={Position.Top}
        className={HIDDEN_HANDLE_CLASS}
      />
      <Handle
        id="bottom-in"
        type="target"
        position={Position.Bottom}
        className={HIDDEN_HANDLE_CLASS}
      />
      <Handle
        id="bottom-out"
        type="source"
        position={Position.Bottom}
        className={HIDDEN_HANDLE_CLASS}
      />
      <Handle
        id="left-in"
        type="target"
        position={Position.Left}
        className={HIDDEN_HANDLE_CLASS}
      />
      <Handle
        id="left-out"
        type="source"
        position={Position.Left}
        className={HIDDEN_HANDLE_CLASS}
      />
      <Handle
        id="right-in"
        type="target"
        position={Position.Right}
        className={HIDDEN_HANDLE_CLASS}
      />
      <Handle
        id="right-out"
        type="source"
        position={Position.Right}
        className={HIDDEN_HANDLE_CLASS}
      />

      {/* Expanding golden aura ring upon room exorcism */}
      {isRecentlyPurified && (
        <div
          aria-hidden="true"
          className="animate-purify-ring pointer-events-none absolute -inset-1 rounded-xl border-2 border-amber-400 shadow-[0_0_30px_rgba(251,191,36,0.75)]"
        />
      )}

      {/* Room Card */}
      <div
        data-testid={`room-node-${room.id}`}
        data-room-status={isPrAlert ? "pr-alert" : isHaunted ? "haunted" : room.status}
        className={`relative flex h-full w-full cursor-pointer flex-col justify-between rounded-xl px-3.5 py-3 transition-[transform,box-shadow,background-color,border-color] duration-300 hover:-translate-y-0.5 ${stateClass} ${selectedClass}`}
      >
        {isPrAlert && (
          <div className="absolute -top-2.5 right-2.5 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white shadow-[0_0_12px_rgba(225,29,72,0.75)]">
            {copy.canvas.newGhostBadge}
          </div>
        )}

        {/* Top row: Room title + floating ghost or flickering candle */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[13.5px] font-bold leading-tight text-slate-50">
              {pickLocalized(room.name, locale)}
            </h3>
            {room.metrics.files[0] && (
              <p className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                {room.metrics.files[0]}
              </p>
            )}
          </div>

          <span
            aria-label={isHaunted ? "Haunted" : "Illuminated"}
            className={`inline-block shrink-0 text-[19px] leading-none ${
              isExorcising
                ? "animate-ghost-vanish"
                : isHaunted
                  ? "animate-ghost-bob"
                  : "animate-candle-flicker"
            }`}
          >
            {isHaunted || isExorcising ? "👻" : "🕯️"}
          </span>
        </div>

        {/* Bottom row: Objective metric chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded border px-1.5 py-0.5 font-mono text-[10.5px] leading-none ${chipClass}`}
          >
            {room.metrics.loc.toLocaleString()} {copy.canvas.locUnit}
          </span>

          {room.status === "exorcised" ? (
            <span className="rounded border border-amber-400/45 bg-amber-950/45 px-1.5 py-0.5 font-mono text-[10.5px] leading-none text-amber-200">
              ✨ {copy.canvas.specReadyChip}
            </span>
          ) : (
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10.5px] leading-none ${chipClass}`}
            >
              {room.metrics.testCount} {copy.canvas.testsUnit}
            </span>
          )}

          {isHaunted && room.metrics.circularDeps > 0 && (
            <span className="rounded border border-red-500/50 bg-red-950/60 px-1.5 py-0.5 font-mono text-[10.5px] leading-none text-red-200">
              ⚡ {copy.canvas.circularUnit} ×{room.metrics.circularDeps}
            </span>
          )}
        </div>
      </div>

      {/* Zone C: Anchored Ghost Roast Popover (< 25 words + single primary CTA) */}
      <NodeToolbar
        isVisible={showPopover}
        position={Position.Bottom}
        offset={12}
        align="center"
        className="nodrag nopan z-40"
      >
        {room.ghostRoast && (
          <div
            data-testid={`ghost-popover-${room.id}`}
            onClick={(event) => event.stopPropagation()}
            className="animate-pop-in w-[296px] rounded-[13px] border-[1.5px] border-purple-500 bg-[#160e26]/97 p-3.5 shadow-[0_18px_42px_rgba(0,0,0,0.75),0_0_24px_rgba(168,85,247,0.34)] backdrop-blur-md"
          >
            <p className="mb-3 text-[12.5px] leading-[1.48] text-purple-100 italic">
              &ldquo;{pickLocalized(room.ghostRoast, locale)}&rdquo;
            </p>
            <button
              type="button"
              data-testid={`open-exorcism-cta-${room.id}`}
              onClick={(event) => {
                event.stopPropagation();
                onOpenDrawer(room.id);
              }}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-gradient-to-br from-amber-600 to-purple-600 px-3 py-2 text-[12.5px] font-bold text-white shadow-[0_4px_14px_rgba(168,85,247,0.42)] transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.99]"
            >
              <span aria-hidden="true">✨</span>
              <span>{copy.popover.primaryCta}</span>
            </button>
          </div>
        )}
      </NodeToolbar>
    </div>
  );
}

export const CastleRoomNode = memo(CastleRoomNodeComponent);
