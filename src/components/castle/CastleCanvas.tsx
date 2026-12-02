"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
} from "@xyflow/react";
import type { CastleFlowEdge, CastleFlowNode, RoomFlowNode } from "@/lib/elk-layout";
import { getUiCopy, type Locale } from "@/lib/i18n";
import { CastleRoomNode } from "./CastleRoomNode";
import { CorridorEdge } from "./CorridorEdge";
import { WingGroupNode } from "./WingGroupNode";

const NODE_TYPES: NodeTypes = {
  wing: WingGroupNode,
  room: CastleRoomNode,
};

const EDGE_TYPES: EdgeTypes = {
  corridor: CorridorEdge,
};

interface CastleCanvasProps {
  nodes: CastleFlowNode[];
  edges: CastleFlowEdge[];
  blueprintKey: string;
  locale: Locale;
  spotlightOn: boolean;
  onToggleSpotlight: () => void;
  onSelectRoom: (roomId: string) => void;
  onPaneClick: () => void;
}

function CastleCanvasInner({
  nodes,
  edges,
  blueprintKey,
  locale,
  spotlightOn,
  onToggleSpotlight,
  onSelectRoom,
  onPaneClick,
}: CastleCanvasProps) {
  const { fitView } = useReactFlow<CastleFlowNode, CastleFlowEdge>();
  const lastFitKeyRef = useRef<string>("");
  const copy = getUiCopy(locale);

  useEffect(() => {
    if (nodes.length === 0) return;
    if (lastFitKeyRef.current === blueprintKey) return;
    lastFitKeyRef.current = blueprintKey;

    const timer = window.setTimeout(() => {
      void fitView({
        padding: 0.16,
        minZoom: 0.45,
        maxZoom: 1.08,
        duration: 420,
      });
    }, 40);

    return () => window.clearTimeout(timer);
  }, [blueprintKey, fitView, nodes.length]);

  const handleNodeClick: NodeMouseHandler<CastleFlowNode> = useCallback(
    (_event, node) => {
      if (node.type !== "room") return;
      onSelectRoom(node.id);
    },
    [onSelectRoom],
  );

  const miniMapNodeColor = useCallback((node: CastleFlowNode) => {
    if (node.type === "wing") {
      return "rgba(139, 92, 246, 0.16)";
    }
    const roomNode = node as RoomFlowNode;
    if (roomNode.data.isPrAlert) return "#f43f5e";
    if (roomNode.data.isHaunted) return "#a855f7";
    return "#f59e0b";
  }, []);

  const miniMapNodeStrokeColor = useCallback((node: CastleFlowNode) => {
    if (node.type === "wing") {
      return "rgba(139, 92, 246, 0.4)";
    }
    const roomNode = node as RoomFlowNode;
    if (roomNode.data.isPrAlert) return "#fda4af";
    if (roomNode.data.isHaunted) return "#d8b4fe";
    return "#fde68a";
  }, []);

  return (
    <div className="relative h-full w-full">
      <ReactFlow<CastleFlowNode, CastleFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        className="dark"
        fitView
        fitViewOptions={{ padding: 0.16, minZoom: 0.45, maxZoom: 1.08 }}
        minZoom={0.35}
        maxZoom={1.75}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        panOnDrag
        zoomOnScroll
        proOptions={{ hideAttribution: true }}
        onNodeClick={handleNodeClick}
        onPaneClick={onPaneClick}
      >
        <Controls
          position="bottom-left"
          showInteractive={false}
          className="!bottom-16 !left-4 !m-0"
        />

        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={miniMapNodeColor}
          nodeStrokeColor={miniMapNodeStrokeColor}
          nodeStrokeWidth={2}
          maskColor="rgba(9, 8, 18, 0.72)"
          className="!right-4 !bottom-4 !m-0 !h-[112px] !w-[184px]"
        />
      </ReactFlow>

      {/* Radar MiniMap label */}
      <div className="pointer-events-none fixed right-6 bottom-[130px] z-25 flex items-center gap-1 rounded-md border border-slate-400/18 bg-[#0c0a16]/90 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase backdrop-blur-sm">
        <span aria-hidden="true">🗺️</span>
        <span>{copy.canvas.radarTitle}</span>
      </div>

      {/* Zone E: Bottom-Left Legend + Spotlight Toggle */}
      <div className="fixed bottom-4 left-4 z-35 flex flex-wrap items-center gap-3 rounded-xl border border-slate-400/16 bg-[#120f1f]/90 px-3.5 py-2 text-[11.5px] text-slate-300 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md">
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-2.5 w-2.5 rounded-full bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.8)]" />
          <span>{copy.canvas.legendHaunted}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
          <span>{copy.canvas.legendLit}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
          <span>{copy.canvas.legendDeadlock}</span>
        </span>

        <button
          type="button"
          data-testid="spotlight-toggle-btn"
          onClick={onToggleSpotlight}
          className={`ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
            spotlightOn
              ? "border-purple-400/45 bg-purple-600/22 text-purple-200 hover:bg-purple-600/32"
              : "border-amber-400/45 bg-amber-500/18 text-amber-200 hover:bg-amber-500/28"
          }`}
        >
          <span aria-hidden="true">{spotlightOn ? "🔦" : "💡"}</span>
          <span>
            {spotlightOn ? copy.canvas.spotlightOn : copy.canvas.spotlightOff}
          </span>
        </button>
      </div>
    </div>
  );
}

export function CastleCanvas(props: CastleCanvasProps) {
  return (
    <ReactFlowProvider>
      <CastleCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
