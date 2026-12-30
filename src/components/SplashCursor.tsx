"use client";

import { useEffect, useRef } from "react";

/** Fluid colour that follows the pointer. Never blocks clicks. */
export function SplashCursor() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (
      !host ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let stop: (() => void) | undefined;
    let cancelled = false;
    import("@/lib/fluid").then(({ startFluid }) => {
      if (!cancelled) stop = startFluid(host);
    });

    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return <div ref={hostRef} className="splash-cursor" aria-hidden="true" />;
}
