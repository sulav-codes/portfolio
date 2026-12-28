"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { CSSProperties } from "react";

type SnowflakeStyle = CSSProperties & {
  "--size": string;
  "--left": string;
  "--left-ini": string;
  "--left-end": string;
  "--speed": string;
  "--delay": string;
};

type ClickGlow = {
  id: number;
  x: number;
  y: number;
};

const SNOWFLAKE_COUNT = 50;

function randomValue(index: number, offset: number) {
  const value = Math.sin((index + 1) * 12.9898 + offset * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

const snowflakes = Array.from({ length: SNOWFLAKE_COUNT }, (_, index) => {
  const style: SnowflakeStyle = {
    "--size": `${0.2 + randomValue(index, 1) * 0.8}vw`,
    "--left": `${randomValue(index, 2) * 100}vw`,
    "--left-ini": `${randomValue(index, 3) * 20 - 10}vw`,
    "--left-end": `${randomValue(index, 4) * 20 - 10}vw`,
    "--speed": `${5 + randomValue(index, 5) * 10}s`,
    "--delay": `${-randomValue(index, 6) * 10}s`,
  };

  return { id: index, style };
});

export function EasterEggs() {
  const [clickGlows, setClickGlows] = useState<ClickGlow[]>([]);
  const [isSnowing, setIsSnowing] = useState(false);
  const glowIdRef = useRef(0);
  const clickCountRef = useRef(0);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClick = useCallback((event: MouseEvent) => {
    glowIdRef.current += 1;
    const glow = {
      id: glowIdRef.current,
      x: event.clientX,
      y: event.clientY,
    };
    setClickGlows((current) => [...current.slice(-7), glow]);

    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }

    clickCountRef.current += 1;
    if (clickCountRef.current === 3) {
      setIsSnowing((snowing) => !snowing);
      clickCountRef.current = 0;
      return;
    }

    clickTimerRef.current = setTimeout(() => {
      clickCountRef.current = 0;
      clickTimerRef.current = null;
    }, 400);
  }, []);

  useEffect(() => {
    window.addEventListener("click", handleClick, { passive: true });

    return () => {
      window.removeEventListener("click", handleClick);
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
    };
  }, [handleClick]);

  return (
    <>
      {clickGlows.map((glow) => (
        <span
          key={glow.id}
          className="liquid-glow"
          style={{ left: glow.x, top: glow.y }}
          onAnimationEnd={() =>
            setClickGlows((current) =>
              current.filter((item) => item.id !== glow.id),
            )
          }
          aria-hidden="true"
        />
      ))}

      {isSnowing && (
        <div className="snowfall-overlay" aria-hidden="true">
          {snowflakes.map(({ id, style }) => (
            <span key={id} className="snowflake" style={style} />
          ))}
        </div>
      )}
    </>
  );
}
