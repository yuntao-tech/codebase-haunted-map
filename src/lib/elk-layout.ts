import ELK, { type ElkNode } from "elkjs";
import type { Edge, Node } from "@xyflow/react";
import type { Locale } from "./i18n";
import type {
  CastleBlueprint,
  CastleCorridor,
  CastleRoom,
  CastleWing,
} from "./schema";

export const ROOM_WIDTH = 248;
export const ROOM_HEIGHT = 118;
export const WING_PADDING = "[top=64,left=28,bottom=28,right=28]";
export const WING_MIN_WIDTH = 312;
export const WING_MIN_HEIGHT = 210;

export interface WingNodeData extends Record<string, unknown> {
  wing: CastleWing;
  wingIndex: number;
  roomCount: number;
  litCount: number;
  hauntedCount: number;
  locale: Locale;
}

export interface RoomNodeData extends Record<string, unknown> {
  room: CastleRoom;
  locale: Locale;
  prMode: boolean;
  isHaunted: boolean;
  isPrAlert: boolean;
  isExorcising: boolean;
  isRecentlyPurified: boolean;
  isSelected: boolean;
  onOpenDrawer: (roomId: string) => void;
}

export interface CorridorEdgeData extends Record<string, unknown> {
  corridor: CastleCorridor;
  isDeadlockActive: boolean;
  locale: Locale;
}

export type WingFlowNode = Node<WingNodeData, "wing">;
export type RoomFlowNode = Node<RoomNodeData, "room">;
export type CastleFlowNode = WingFlowNode | RoomFlowNode;
export type CastleFlowEdge = Edge<CorridorEdgeData, "corridor">;

export interface CastleLayoutGeometry {
  wings: Record<string, { x: number; y: number; width: number; height: number }>;
  rooms: Record<
    string,
    {
      x: number;
      y: number;
      width: number;
      height: number;
      absX: number;
      absY: number;
    }
  >;
  bounds: {
    width: number;
    height: number;
    fitViewPadding: number;
  };
}

export interface CastleLayoutResult {
  nodes: CastleFlowNode[];
  edges: CastleFlowEdge[];
  bounds: {
    width: number;
    height: number;
    fitViewPadding: number;
  };
  fitViewOptions: {
    padding: number;
    minZoom: number;
    maxZoom: number;
    duration: number;
  };
  geometry: CastleLayoutGeometry;
}

export interface CastleLayoutRuntimeOptions {
  locale?: Locale;
  prMode?: boolean;
  selectedRoomId?: string | null;
  exorcisingRoomId?: string | null;
  recentlyPurifiedRoomId?: string | null;
  onOpenDrawer?: (roomId: string) => void;
}

let elkInstance: InstanceType<typeof ELK> | null = null;

function getElk(): InstanceType<typeof ELK> {
  if (!elkInstance) {
    elkInstance = new ELK();
  }
  return elkInstance;
}

const geometryCache = new Map<string, CastleLayoutGeometry>();

export function isRoomHaunted(room: CastleRoom, prMode: boolean): boolean {
  return (
    room.status === "haunted" ||
    (prMode && room.isNewGhostInPr && room.status !== "exorcised")
  );
}

export function isRoomPrAlert(room: CastleRoom, prMode: boolean): boolean {
  return prMode && room.isNewGhostInPr && room.status !== "exorcised";
}

export function isCorridorDeadlockActive(
  corridor: CastleCorridor,
  roomsById: ReadonlyMap<string, CastleRoom>,
  prMode: boolean,
): boolean {
  if (!corridor.bidirectionalCircular) return false;
  const sourceRoom = roomsById.get(corridor.source);
  const targetRoom = roomsById.get(corridor.target);
  if (!sourceRoom || !targetRoom) return false;
  return isRoomHaunted(sourceRoom, prMode) && isRoomHaunted(targetRoom, prMode);
}

function getGeometryCacheKey(blueprint: CastleBlueprint): string {
  const wingSig = blueprint.wings.map((w) => w.id).join(",");
  const roomSig = blueprint.rooms.map((r) => `${r.id}@${r.wingId}`).join(",");
  const edgeSig = blueprint.corridors
    .map((c) => `${c.id}:${c.source}->${c.target}`)
    .join(",");
  return `${blueprint.repoFullName}|${wingSig}|${roomSig}|${edgeSig}`;
}

function resolveHandlePair(
  sourceRect: { absX: number; absY: number; width: number; height: number },
  targetRect: { absX: number; absY: number; width: number; height: number },
): { sourceHandle: string; targetHandle: string } {
  const sx = sourceRect.absX + sourceRect.width / 2;
  const sy = sourceRect.absY + sourceRect.height / 2;
  const tx = targetRect.absX + targetRect.width / 2;
  const ty = targetRect.absY + targetRect.height / 2;
  const dx = tx - sx;
  const dy = ty - sy;

  if (Math.abs(dx) > Math.abs(dy) * 1.15) {
    return dx >= 0
      ? { sourceHandle: "right-out", targetHandle: "left-in" }
      : { sourceHandle: "left-out", targetHandle: "right-in" };
  }

  return dy >= 0
    ? { sourceHandle: "bottom-out", targetHandle: "top-in" }
    : { sourceHandle: "top-out", targetHandle: "bottom-in" };
}

export async function computeCastleGeometry(
  blueprint: CastleBlueprint,
): Promise<CastleLayoutGeometry> {
  const cacheKey = getGeometryCacheKey(blueprint);
  const cached = geometryCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const roomsByWing = new Map<string, CastleRoom[]>();
  for (const wing of blueprint.wings) {
    roomsByWing.set(wing.id, []);
  }
  for (const room of blueprint.rooms) {
    const list = roomsByWing.get(room.wingId);
    if (list) {
      list.push(room);
    }
  }

  const elkGraph: ElkNode = {
    id: "castle-root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.spacing.nodeNodeBetweenLayers": "52",
      "elk.spacing.nodeNode": "36",
      "elk.spacing.edgeNode": "24",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.padding": "[top=24,left=24,bottom=24,right=24]",
    },
    children: blueprint.wings.map((wing) => {
      const wingRooms = roomsByWing.get(wing.id) ?? [];
      return {
        id: wing.id,
        layoutOptions: {
          "elk.padding": WING_PADDING,
          "elk.spacing.nodeNode": "32",
          "elk.layered.spacing.nodeNodeBetweenLayers": "38",
          "elk.nodeSize.constraints": "MINIMUM_SIZE",
          "elk.nodeSize.minimum": `(${WING_MIN_WIDTH}, ${WING_MIN_HEIGHT})`,
        },
        children: wingRooms.map((room) => ({
          id: room.id,
          width: ROOM_WIDTH,
          height: ROOM_HEIGHT,
        })),
      };
    }),
    edges: blueprint.corridors.map((corridor) => ({
      id: corridor.id,
      sources: [corridor.source],
      targets: [corridor.target],
    })),
  };

  const laidOut = await getElk().layout(elkGraph);

  const wings: CastleLayoutGeometry["wings"] = {};
  const rooms: CastleLayoutGeometry["rooms"] = {};
  let maxRight = 0;
  let maxBottom = 0;

  for (const elkWing of laidOut.children ?? []) {
    const wx = Math.round(elkWing.x ?? 0);
    const wy = Math.round(elkWing.y ?? 0);
    const ww = Math.round(Math.max(elkWing.width ?? WING_MIN_WIDTH, WING_MIN_WIDTH));
    const wh = Math.round(Math.max(elkWing.height ?? WING_MIN_HEIGHT, WING_MIN_HEIGHT));

    wings[elkWing.id] = { x: wx, y: wy, width: ww, height: wh };
    maxRight = Math.max(maxRight, wx + ww);
    maxBottom = Math.max(maxBottom, wy + wh);

    for (const elkRoom of elkWing.children ?? []) {
      const rx = Math.round(elkRoom.x ?? 28);
      const ry = Math.round(elkRoom.y ?? 64);
      const rw = Math.round(elkRoom.width ?? ROOM_WIDTH);
      const rh = Math.round(elkRoom.height ?? ROOM_HEIGHT);

      rooms[elkRoom.id] = {
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        absX: wx + rx,
        absY: wy + ry,
      };
    }
  }

  const geometry: CastleLayoutGeometry = {
    wings,
    rooms,
    bounds: {
      width: Math.max(maxRight, laidOut.width ?? 960),
      height: Math.max(maxBottom, laidOut.height ?? 560),
      fitViewPadding: 0.16,
    },
  };

  geometryCache.set(cacheKey, geometry);
  return geometry;
}

export function buildCastleFlowElements(
  blueprint: CastleBlueprint,
  geometry: CastleLayoutGeometry,
  options: CastleLayoutRuntimeOptions = {},
): Omit<CastleLayoutResult, "geometry"> {
  const {
    locale = "en",
    prMode = false,
    selectedRoomId = null,
    exorcisingRoomId = null,
    recentlyPurifiedRoomId = null,
    onOpenDrawer = () => {},
  } = options;

  const roomsById = new Map<string, CastleRoom>(
    blueprint.rooms.map((room) => [room.id, room]),
  );

  // Parent wing nodes MUST precede child room nodes in React Flow
  const wingNodes: WingFlowNode[] = blueprint.wings.map((wing, wingIndex) => {
    const pos = geometry.wings[wing.id] ?? {
      x: wingIndex * 360,
      y: 0,
      width: WING_MIN_WIDTH,
      height: WING_MIN_HEIGHT,
    };
    const wingRooms = blueprint.rooms.filter((room) => room.wingId === wing.id);
    const hauntedCount = wingRooms.filter((room) =>
      isRoomHaunted(room, prMode),
    ).length;
    const litCount = wingRooms.length - hauntedCount;

    return {
      id: wing.id,
      type: "wing",
      position: { x: pos.x, y: pos.y },
      width: pos.width,
      height: pos.height,
      style: {
        width: pos.width,
        height: pos.height,
      },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: 1,
      data: {
        wing,
        wingIndex,
        roomCount: wingRooms.length,
        litCount,
        hauntedCount,
        locale,
      },
    };
  });

  const roomNodes: RoomFlowNode[] = blueprint.rooms.map((room) => {
    const pos = geometry.rooms[room.id] ?? {
      x: 28,
      y: 64,
      width: ROOM_WIDTH,
      height: ROOM_HEIGHT,
      absX: 28,
      absY: 64,
    };
    const haunted = isRoomHaunted(room, prMode);
    const prAlert = isRoomPrAlert(room, prMode);

    return {
      id: room.id,
      type: "room",
      parentId: room.wingId,
      extent: "parent",
      position: { x: pos.x, y: pos.y },
      width: pos.width,
      height: pos.height,
      style: {
        width: pos.width,
        height: pos.height,
      },
      draggable: false,
      selectable: true,
      zIndex: selectedRoomId === room.id ? 25 : 10,
      data: {
        room,
        locale,
        prMode,
        isHaunted: haunted,
        isPrAlert: prAlert,
        isExorcising: exorcisingRoomId === room.id,
        isRecentlyPurified: recentlyPurifiedRoomId === room.id,
        isSelected: selectedRoomId === room.id,
        onOpenDrawer,
      },
    };
  });

  const edges: CastleFlowEdge[] = blueprint.corridors.map((corridor) => {
    const sourceRect = geometry.rooms[corridor.source];
    const targetRect = geometry.rooms[corridor.target];
    const handles =
      sourceRect && targetRect
        ? resolveHandlePair(sourceRect, targetRect)
        : { sourceHandle: "bottom-out", targetHandle: "top-in" };

    const deadlockActive = isCorridorDeadlockActive(corridor, roomsById, prMode);

    return {
      id: corridor.id,
      type: "corridor",
      source: corridor.source,
      target: corridor.target,
      sourceHandle: handles.sourceHandle,
      targetHandle: handles.targetHandle,
      zIndex: deadlockActive ? 14 : 6,
      data: {
        corridor,
        isDeadlockActive: deadlockActive,
        locale,
      },
    };
  });

  return {
    nodes: [...wingNodes, ...roomNodes],
    edges,
    bounds: geometry.bounds,
    fitViewOptions: {
      padding: geometry.bounds.fitViewPadding,
      minZoom: 0.45,
      maxZoom: 1.15,
      duration: 420,
    },
  };
}

export async function layoutCastleBlueprint(
  blueprint: CastleBlueprint,
  options: CastleLayoutRuntimeOptions = {},
): Promise<CastleLayoutResult> {
  const geometry = await computeCastleGeometry(blueprint);
  const elements = buildCastleFlowElements(blueprint, geometry, options);
  return {
    ...elements,
    geometry,
  };
}
