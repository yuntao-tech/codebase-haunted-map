"use client";

import { useEffect, useRef } from "react";

interface SpotlightOverlayProps {
  enabled: boolean;
}

export function SpotlightOverlay({ enabled }: SpotlightOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let rafId: number | null = null;
    let nextX = window.innerWidth / 2;
    let nextY = window.innerHeight / 2;

    const flushCoordinates = () => {
      rafId = null;
      const el = overlayRef.current;
      if (!el) return;
      el.style.setProperty("--mx", `${nextX}px`);
      el.style.setProperty("--my", `${nextY}px`);
    };

    const handlePointerMove = (event: MouseEvent) => {
      nextX = event.clientX;
      nextY = event.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushCoordinates);
      }
    };

    window.addEventListener("mousemove", handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handlePointerMove);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [enabled]);

  return (
    <div
      ref={overlayRef}
      aria-hidden="true"
      data-testid="spotlight-overlay"
      className={`spotlight-mask ${enabled ? "" : "off"}`}
    />
  );
}
