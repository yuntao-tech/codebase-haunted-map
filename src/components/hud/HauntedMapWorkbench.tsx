"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CastleCanvas } from "@/components/castle/CastleCanvas";
import { ExorcismDrawer } from "@/components/hud/ExorcismDrawer";
import { GhostErrorBanner } from "@/components/hud/GhostErrorBanner";
import { SpotlightOverlay } from "@/components/hud/SpotlightOverlay";
import { TopCommandBar } from "@/components/hud/TopCommandBar";
import { VictoryModal } from "@/components/hud/VictoryModal";
import {
  buildCastleFlowElements,
  computeCastleGeometry,
  isRoomHaunted,
  type CastleLayoutGeometry,
} from "@/lib/elk-layout";
import {
  DEFAULT_LOCALE,
  DEFAULT_PRESET_ID,
  PRESET_CATALOG,
  UI_COPY,
  getUiCopy,
  pickLocalized,
  type Locale,
  type PresetId,
} from "@/lib/i18n";
import {
  exportFullCastleKiroZip,
  exportRoomKiroSpecZip,
} from "@/lib/kiro-zip";
import {
  DiffApiResponseSchema,
  ScanApiResponseSchema,
  type CastleBlueprint,
  type CastleRoom,
  type ScanErrorCode,
  type ScanErrorResponse,
} from "@/lib/schema";

interface HauntedMapWorkbenchProps {
  presets: Record<PresetId, CastleBlueprint>;
  initialGeometries: Record<PresetId, CastleLayoutGeometry>;
}

const GITHUB_URL_PATTERN =
  /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i;

function cloneBlueprint(blueprint: CastleBlueprint): CastleBlueprint {
  return structuredClone(blueprint);
}

function buildClientScanError(
  code: ScanErrorCode,
  fallbackPresetId = DEFAULT_PRESET_ID,
): ScanErrorResponse {
  return {
    ok: false,
    code,
    ghostMessage: {
      en: UI_COPY.en.errors.messages[code],
      zh: UI_COPY.zh.errors.messages[code],
    },
    fallbackPresetId,
  };
}

export function HauntedMapWorkbench({
  presets,
  initialGeometries,
}: HauntedMapWorkbenchProps) {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const [activePresetId, setActivePresetId] = useState<PresetId | null>(
    DEFAULT_PRESET_ID,
  );
  const [blueprint, setBlueprint] = useState<CastleBlueprint>(() =>
    cloneBlueprint(presets[DEFAULT_PRESET_ID]),
  );
  const [geometry, setGeometry] = useState<CastleLayoutGeometry>(
    () => initialGeometries[DEFAULT_PRESET_ID],
  );
  const [repoInputValue, setRepoInputValue] = useState<string>(
    `https://github.com/${presets[DEFAULT_PRESET_ID].repoFullName}`,
  );
  const [liveRepoUrl, setLiveRepoUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isCheckingPrDiff, setIsCheckingPrDiff] = useState<boolean>(false);
  const [prDiffChecked, setPrDiffChecked] = useState<boolean>(false);
  const [scanError, setScanError] = useState<ScanErrorResponse | null>(null);
  const [scanRevision, setScanRevision] = useState<number>(0);

  const [prMode, setPrMode] = useState<boolean>(false);
  const [spotlightOn, setSpotlightOn] = useState<boolean>(true);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [drawerRoomId, setDrawerRoomId] = useState<string | null>(null);
  const [exorcisingRoomId, setExorcisingRoomId] = useState<string | null>(null);
  const [recentlyPurifiedRoomId, setRecentlyPurifiedRoomId] = useState<
    string | null
  >(null);
  const [victoryModalOpen, setVictoryModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const exorcismTimerRef = useRef<number | null>(null);
  const purifyRingTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);

  const copy = getUiCopy(locale);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const clearPendingRitualTimers = useCallback(() => {
    if (exorcismTimerRef.current !== null) {
      window.clearTimeout(exorcismTimerRef.current);
      exorcismTimerRef.current = null;
    }
    if (purifyRingTimerRef.current !== null) {
      window.clearTimeout(purifyRingTimerRef.current);
      purifyRingTimerRef.current = null;
    }
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      clearPendingRitualTimers();
    };
  }, [clearPendingRitualTimers]);

  // Escape key closes modals/drawers/popovers/banners cleanly
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (victoryModalOpen) {
        setVictoryModalOpen(false);
      } else if (drawerRoomId) {
        setDrawerRoomId(null);
      } else if (selectedRoomId) {
        setSelectedRoomId(null);
      } else if (scanError) {
        setScanError(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerRoomId, scanError, selectedRoomId, victoryModalOpen]);

  const { litCount, totalCount, isFullyIlluminated, specCount } = useMemo(() => {
    const total = blueprint.rooms.length;
    const lit = blueprint.rooms.filter(
      (room) => !isRoomHaunted(room, prMode),
    ).length;
    const specs = blueprint.rooms.filter((room) => room.kiroSpec !== null).length;
    return {
      litCount: lit,
      totalCount: total,
      isFullyIlluminated: total > 0 && lit === total,
      specCount: specs,
    };
  }, [blueprint.rooms, prMode]);

  const effectiveSpotlightOn = spotlightOn && !isFullyIlluminated;

  const drawerRoom = useMemo(
    () => blueprint.rooms.find((room) => room.id === drawerRoomId) ?? null,
    [blueprint.rooms, drawerRoomId],
  );

  const handleOpenDrawer = useCallback((roomId: string) => {
    setScanError(null);
    setSelectedRoomId(null);
    setDrawerRoomId(roomId);
  }, []);

  const { nodes, edges } = useMemo(
    () =>
      buildCastleFlowElements(blueprint, geometry, {
        locale,
        prMode,
        selectedRoomId,
        exorcisingRoomId,
        recentlyPurifiedRoomId,
        onOpenDrawer: handleOpenDrawer,
      }),
    [
      blueprint,
      exorcisingRoomId,
      geometry,
      handleOpenDrawer,
      locale,
      prMode,
      recentlyPurifiedRoomId,
      selectedRoomId,
    ],
  );

  const handleSelectPreset = useCallback(
    (presetId: PresetId) => {
      clearPendingRitualTimers();
      const nextBlueprint = cloneBlueprint(presets[presetId]);
      setActivePresetId(presetId);
      setLiveRepoUrl(null);
      setPrDiffChecked(false);
      setScanError(null);
      setBlueprint(nextBlueprint);
      setGeometry(initialGeometries[presetId]);
      setRepoInputValue(`https://github.com/${nextBlueprint.repoFullName}`);
      setPrMode(false);
      setSelectedRoomId(null);
      setDrawerRoomId(null);
      setExorcisingRoomId(null);
      setRecentlyPurifiedRoomId(null);
      setVictoryModalOpen(false);
    },
    [clearPendingRitualTimers, initialGeometries, presets],
  );

  const handleTogglePrMode = useCallback(
    async (enabled: boolean) => {
      if (!enabled) {
        setPrMode(false);
        setSelectedRoomId(null);
        return;
      }

      if (blueprint.prBranchName) {
        setPrMode(true);
        setSelectedRoomId(null);
        const newGhostCount = blueprint.rooms.filter(
          (room) => room.isNewGhostInPr && room.status !== "exorcised",
        ).length;
        if (newGhostCount > 0) {
          setVictoryModalOpen(false);
          showToast(
            copy.canvas.prAlertToast(blueprint.prBranchName, newGhostCount),
          );
        }
        return;
      }

      if (!liveRepoUrl || prDiffChecked || isCheckingPrDiff) {
        return;
      }

      setIsCheckingPrDiff(true);
      setScanError(null);
      try {
        const response = await fetch("/api/diff", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repoUrl: liveRepoUrl,
            blueprint,
          }),
        });
        const rawJson: unknown = await response.json();
        const parsed = DiffApiResponseSchema.safeParse(rawJson);

        if (!parsed.success) {
          setScanError(buildClientScanError("UNKNOWN_ERROR"));
          return;
        }

        if (!parsed.data.ok) {
          setScanError(parsed.data);
          return;
        }

        setPrDiffChecked(true);
        if (!parsed.data.hasOpenPr || !parsed.data.prBranchName) {
          showToast(`🕯️ ${copy.canvas.noOpenPrToast}`);
          return;
        }

        const nextGeometry = await computeCastleGeometry(parsed.data.blueprint);
        setBlueprint(parsed.data.blueprint);
        setGeometry(nextGeometry);
        setPrMode(true);
        setSelectedRoomId(null);

        const newGhostCount = parsed.data.blueprint.rooms.filter(
          (room) => room.isNewGhostInPr && room.status !== "exorcised",
        ).length;
        if (newGhostCount > 0) {
          setVictoryModalOpen(false);
          showToast(
            copy.canvas.prAlertToast(parsed.data.prBranchName, newGhostCount),
          );
        }
      } catch {
        setScanError(buildClientScanError("UNKNOWN_ERROR"));
      } finally {
        setIsCheckingPrDiff(false);
      }
    },
    [
      blueprint,
      copy.canvas,
      isCheckingPrDiff,
      liveRepoUrl,
      prDiffChecked,
      showToast,
    ],
  );

  const handleSelectRoom = useCallback(
    (roomId: string) => {
      setScanError(null);
      const room = blueprint.rooms.find((candidate) => candidate.id === roomId);
      if (!room) return;

      if (isRoomHaunted(room, prMode)) {
        setDrawerRoomId(null);
        setSelectedRoomId(roomId);
        return;
      }

      if (room.status === "exorcised" && room.kiroSpec) {
        setSelectedRoomId(null);
        setDrawerRoomId(roomId);
        return;
      }

      setSelectedRoomId(null);
      setDrawerRoomId(null);
      showToast(`🕯️ ${copy.canvas.healthyRoomToast}`);
    },
    [blueprint.rooms, copy.canvas.healthyRoomToast, prMode, showToast],
  );

  const handlePaneClick = useCallback(() => {
    setSelectedRoomId(null);
  }, []);

  const handleExportAndLight = useCallback(
    async (room: CastleRoom) => {
      if (!room.kiroSpec) return;

      const slug = room.kiroSpec.slug;
      await exportRoomKiroSpecZip(room.kiroSpec);

      if (!isRoomHaunted(room, prMode)) {
        showToast(`📜 ${copy.drawer.exportedRoomToast(slug)}`);
        return;
      }

      setExorcisingRoomId(room.id);
      setDrawerRoomId(null);
      setSelectedRoomId(null);

      exorcismTimerRef.current = window.setTimeout(() => {
        exorcismTimerRef.current = null;
        const remainingHaunted = blueprint.rooms.filter((candidate) =>
          candidate.id === room.id ? false : isRoomHaunted(candidate, prMode),
        ).length;

        setBlueprint((prev) => ({
          ...prev,
          rooms: prev.rooms.map((candidate) =>
            candidate.id === room.id
              ? { ...candidate, status: "exorcised" as const }
              : candidate,
          ),
        }));

        setExorcisingRoomId(null);
        setRecentlyPurifiedRoomId(room.id);
        showToast(`📜 ${copy.drawer.exportedRoomToast(slug)}`);

        purifyRingTimerRef.current = window.setTimeout(() => {
          purifyRingTimerRef.current = null;
          setRecentlyPurifiedRoomId(null);
        }, 850);

        if (remainingHaunted === 0) {
          victoryTimerRef.current = window.setTimeout(() => {
            victoryTimerRef.current = null;
            setVictoryModalOpen(true);
          }, 480);
        }
      }, 420);
    },
    [blueprint.rooms, copy.drawer, prMode, showToast],
  );

  const handleDownloadAllSpecs = useCallback(async () => {
    await exportFullCastleKiroZip(blueprint);
    setVictoryModalOpen(false);
    showToast(`📦 ${copy.victory.downloadAllToast}`);
  }, [blueprint, copy.victory.downloadAllToast, showToast]);

  const handleScanSubmit = useCallback(
    async (rawUrl: string) => {
      if (isScanning) return;
      const trimmed = rawUrl.trim();
      const match = GITHUB_URL_PATTERN.exec(trimmed);
      if (!match) {
        setScanError(buildClientScanError("INVALID_URL"));
        return;
      }

      const normalizedRepo = `${match[1]}/${match[2]}`.toLowerCase();
      const matchedPreset = PRESET_CATALOG.find(
        (preset) => preset.repoFullName.toLowerCase() === normalizedRepo,
      );

      if (matchedPreset) {
        handleSelectPreset(matchedPreset.id);
        showToast(`⚡ ${copy.canvas.scanCompleteToast("0.1")}`);
        return;
      }

      setScanError(null);
      setIsScanning(true);

      try {
        const response = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repoUrl: trimmed,
            lang: locale,
            includePrDiff: true,
          }),
        });

        const rawJson: unknown = await response.json();
        const parsed = ScanApiResponseSchema.safeParse(rawJson);

        if (!parsed.success) {
          setScanError(buildClientScanError("UNKNOWN_ERROR"));
          return;
        }

        if (!parsed.data.ok) {
          setScanError(parsed.data);
          return;
        }

        const nextBlueprint = parsed.data.blueprint;
        const nextGeometry = await computeCastleGeometry(nextBlueprint);

        clearPendingRitualTimers();
        setActivePresetId(null);
        setLiveRepoUrl(`https://github.com/${nextBlueprint.repoFullName}`);
        setRepoInputValue(`https://github.com/${nextBlueprint.repoFullName}`);
        setPrDiffChecked(true);
        setBlueprint(nextBlueprint);
        setGeometry(nextGeometry);
        setPrMode(false);
        setSelectedRoomId(null);
        setDrawerRoomId(null);
        setExorcisingRoomId(null);
        setRecentlyPurifiedRoomId(null);
        setVictoryModalOpen(false);
        setScanRevision((rev) => rev + 1);

        const seconds = (parsed.data.scanDurationMs / 1000).toFixed(1);
        showToast(`⚡ ${copy.canvas.scanCompleteToast(seconds)}`);
      } catch {
        setScanError(buildClientScanError("UNKNOWN_ERROR"));
      } finally {
        setIsScanning(false);
      }
    },
    [
      clearPendingRitualTimers,
      copy.canvas,
      handleSelectPreset,
      isScanning,
      locale,
      showToast,
    ],
  );

  const blueprintKey = `${blueprint.repoFullName}::${activePresetId ?? `live-${scanRevision}`}`;
  const canCheckLivePrDiff = Boolean(
    activePresetId === null && liveRepoUrl && !blueprint.prBranchName && !prDiffChecked,
  );

  return (
    <div className="castle-blueprint-bg relative h-screen w-screen overflow-hidden select-none">
      {/* Mouse-Following Spotlight Layer */}
      <SpotlightOverlay enabled={effectiveSpotlightOn} />

      {/* Zone A: Floating Top Command HUD */}
      <TopCommandBar
        blueprint={blueprint}
        activePresetId={activePresetId}
        repoInputValue={repoInputValue}
        prMode={prMode}
        litCount={litCount}
        totalCount={totalCount}
        locale={locale}
        isScanning={isScanning}
        isCheckingPrDiff={isCheckingPrDiff}
        canCheckLivePrDiff={canCheckLivePrDiff}
        onRepoInputChange={setRepoInputValue}
        onScanSubmit={handleScanSubmit}
        onSelectPreset={handleSelectPreset}
        onTogglePrMode={handleTogglePrMode}
        onToggleLocale={() =>
          setLocale((prev) => (prev === "en" ? "zh" : "en"))
        }
      />

      {/* Ghost Error Banner ("Scare Me, Then Make It Easy" single-CTA fallback) */}
      <GhostErrorBanner
        error={scanError}
        locale={locale}
        onDismiss={() => setScanError(null)}
        onLoadFallbackPreset={(presetId) => {
          setScanError(null);
          handleSelectPreset(presetId);
        }}
      />

      {/* 30-Second Overview Pitch Ribbon */}
      <div
        data-testid="repo-summary-ribbon"
        className="pointer-events-none fixed top-[84px] left-4 z-25 max-w-[min(680px,calc(100vw-470px))] rounded-r-lg border border-slate-400/12 border-l-[3px] border-l-purple-500 bg-[#120f1f]/82 px-3.5 py-2 text-[12.5px] leading-snug text-slate-300 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-md"
      >
        <strong className="mr-1.5 text-slate-50">
          {copy.brand.overviewPrefix}
        </strong>
        <span>{pickLocalized(blueprint.summary, locale)}</span>
      </div>

      {/* Zone B & C & E: Dual-Layer Castle Floorplan Canvas */}
      <main className="h-full w-full pt-[72px]">
        <CastleCanvas
          nodes={nodes}
          edges={edges}
          blueprintKey={blueprintKey}
          locale={locale}
          spotlightOn={effectiveSpotlightOn}
          onToggleSpotlight={() => setSpotlightOn((prev) => !prev)}
          onSelectRoom={handleSelectRoom}
          onPaneClick={handlePaneClick}
        />
      </main>

      {/* Zone D: Right Slide-Over Exorcism Drawer */}
      <ExorcismDrawer
        key={drawerRoom?.id ?? "drawer-empty"}
        room={drawerRoom}
        isOpen={Boolean(drawerRoom)}
        isHaunted={drawerRoom ? isRoomHaunted(drawerRoom, prMode) : false}
        isExorcising={
          drawerRoom ? exorcisingRoomId === drawerRoom.id : false
        }
        locale={locale}
        onClose={() => setDrawerRoomId(null)}
        onExportAndLight={handleExportAndLight}
        onCopiedPrompt={() => showToast(`✅ ${copy.drawer.copiedPromptToast}`)}
      />

      {/* Floating Feedback Toast */}
      <div
        role="status"
        aria-live="polite"
        data-testid="hud-toast"
        className={`pointer-events-none fixed bottom-16 left-1/2 z-60 -translate-x-1/2 rounded-full border border-amber-400/80 bg-[#141224]/96 px-4 py-2 text-[12.5px] font-semibold whitespace-nowrap text-amber-100 shadow-[0_12px_32px_rgba(0,0,0,0.65),0_0_20px_rgba(245,158,11,0.25)] transition-all duration-250 ${
          toastMessage
            ? "translate-y-0 opacity-100"
            : "translate-y-4 opacity-0"
        }`}
      >
        {toastMessage}
      </div>

      {/* 100% Castle Illuminated Celebration Modal */}
      <VictoryModal
        isOpen={victoryModalOpen}
        locale={locale}
        repoFullName={blueprint.repoFullName}
        specCount={specCount}
        onDownloadAll={handleDownloadAllSpecs}
        onClose={() => setVictoryModalOpen(false)}
      />
    </div>
  );
}
