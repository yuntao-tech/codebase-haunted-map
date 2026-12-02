"use client";

import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from "@xyflow/react";
import type { CastleFlowEdge } from "@/lib/elk-layout";
import { getUiCopy } from "@/lib/i18n";

function CorridorEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<CastleFlowEdge>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
    offset: 24,
  });

  const isDeadlockActive = Boolean(data?.isDeadlockActive);
  const locale = data?.locale ?? "en";
  const copy = getUiCopy(locale);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        className={
          isDeadlockActive ? "corridor-path-deadlock" : "corridor-path-normal"
        }
      />

      {isDeadlockActive && (
        <EdgeLabelRenderer>
          <div
            data-testid={`deadlock-badge-${id}`}
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "none",
            }}
            className="nodrag nopan rounded-full border border-red-500 bg-[#450a0a]/95 px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-red-200 shadow-[0_0_16px_rgba(239,68,68,0.65)] transition-all duration-300"
          >
            ⚡ {copy.canvas.deadlockBadge}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const CorridorEdge = memo(CorridorEdgeComponent);
