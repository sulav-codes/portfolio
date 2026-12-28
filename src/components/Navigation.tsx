"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  animate,
  motion,
  AnimatePresence,
  Variants,
  useMotionValue,
} from "framer-motion";
import { createPortal } from "react-dom";
import { LuMenu, LuPlane, LuX } from "react-icons/lu";
import { Button } from "@/components/ui/button";
import { smoothScrollToId } from "@/lib/utils";
import { ThemeToggle } from "@/components/ThemeToggle";

const navItems = [
  { label: "About", href: "#about" },
  { label: "Projects", href: "#projects" },
  { label: "Contact", href: "#contact" },
];

type LogoPointerDrag = {
  pointerId: number;
  startX: number;
  startY: number;
  grabX: number;
  grabY: number;
  width: number;
  height: number;
  fromCopy: boolean;
  moved: boolean;
};

type PlaneFogStamp = {
  x: number;
  y: number;
  angle: number;
  createdAt: number;
};

const LOGO_MAGNET_RADIUS = 88;
const PLANE_FOG_SPACING = 12;
const PLANE_FOG_LIFETIME = 1050;

// Animation variants extracted for clarity and reuse
const backdropVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
  exit: { opacity: 0 },
};

const drawerVariants: Variants = {
  hidden: { x: "100%" },
  visible: {
    x: 0,
    transition: {
      type: "spring",
      damping: 30,
      stiffness: 300,
      mass: 0.8,
    },
  },
  exit: {
    x: "100%",
    transition: {
      type: "spring",
      damping: 30,
      stiffness: 300,
      mass: 0.8,
    },
  },
};

const navItemVariants = {
  hidden: { opacity: 0, x: 20 },
  visible: (index: number) => ({
    opacity: 1,
    x: 0,
    transition: {
      delay: index * 0.05,
      duration: 0.2,
    },
  }),
};

const createRainbowFogSprite = (isDark: boolean) => {
  const sprite = document.createElement("canvas");
  sprite.width = 128;
  sprite.height = 64;
  const context = sprite.getContext("2d");
  if (!context) return null;

  const puffs = [
    { x: 12, y: 34, radiusX: 26, radiusY: 19, hue: 344 },
    { x: 32, y: 26, radiusX: 29, radiusY: 20, hue: 292 },
    { x: 55, y: 34, radiusX: 32, radiusY: 22, hue: 238 },
    { x: 78, y: 27, radiusX: 31, radiusY: 20, hue: 190 },
    { x: 101, y: 34, radiusX: 29, radiusY: 19, hue: 132 },
    { x: 119, y: 29, radiusX: 24, radiusY: 18, hue: 44 },
  ];

  for (const puff of puffs) {
    context.save();
    context.beginPath();
    context.ellipse(
      puff.x,
      puff.y,
      puff.radiusX,
      puff.radiusY,
      0,
      0,
      Math.PI * 2,
    );
    context.clip();

    const color = context.createRadialGradient(
      puff.x,
      puff.y,
      0,
      puff.x,
      puff.y,
      puff.radiusX,
    );
    color.addColorStop(
      0,
      `hsla(${puff.hue}, 100%, ${isDark ? 78 : 62}%, ${isDark ? 0.74 : 0.62})`,
    );
    color.addColorStop(
      0.48,
      `hsla(${puff.hue}, 96%, ${isDark ? 74 : 58}%, ${isDark ? 0.5 : 0.4})`,
    );
    color.addColorStop(1, `hsla(${puff.hue}, 100%, 70%, 0)`);
    context.fillStyle = color;
    context.fillRect(
      puff.x - puff.radiusX,
      puff.y - puff.radiusY,
      puff.radiusX * 2,
      puff.radiusY * 2,
    );
    context.restore();
  }

  const pearl = context.createRadialGradient(62, 31, 0, 62, 31, 34);
  pearl.addColorStop(0, `rgba(255, 255, 255, ${isDark ? 0.3 : 0.26})`);
  pearl.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = pearl;
  context.fillRect(22, 0, 80, 64);

  return sprite;
};

export function Navigation() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [hasLogoCopy, setHasLogoCopy] = useState(false);
  const [isLogoSourceFaded, setIsLogoSourceFaded] = useState(false);
  const [isLogoCopyDragging, setIsLogoCopyDragging] = useState(false);
  const [isLogoNearOrigin, setIsLogoNearOrigin] = useState(false);
  const [logoCopySize, setLogoCopySize] = useState({ width: 40, height: 40 });
  const logoCopyX = useMotionValue(0);
  const logoCopyY = useMotionValue(0);
  const logoSourceRef = useRef<HTMLDivElement>(null);
  const planeSourceRef = useRef<HTMLSpanElement>(null);
  const planeFogCanvasRef = useRef<HTMLCanvasElement>(null);
  const planeFogStamps = useRef<PlaneFogStamp[]>([]);
  const planeFogFrame = useRef<number | null>(null);
  const schedulePlaneFogFrame = useRef<(() => void) | null>(null);
  const logoPointerDrag = useRef<LogoPointerDrag | null>(null);
  const lastFogPoint = useRef<{ x: number; y: number } | null>(null);
  const draggedLogo = useRef(false);
  const ignoreNextLogoClick = useRef(false);
  const ignoreNextCopyClick = useRef(false);
  const lastTouchTap = useRef<{
    time: number;
    x: number;
    y: number;
    fromCopy: boolean;
  } | null>(null);
  const dragClickTimer = useRef<number | null>(null);
  const logoResetGeneration = useRef(0);

  const resetLogo = useCallback(() => {
    const sourceBounds = planeSourceRef.current?.getBoundingClientRect();
    if (!sourceBounds || !hasLogoCopy) return;
    const generation = ++logoResetGeneration.current;
    lastFogPoint.current = null;
    const finishReset = () => {
      if (logoResetGeneration.current !== generation) return;
      setHasLogoCopy(false);
      setIsLogoSourceFaded(false);
      setIsLogoCopyDragging(false);
      setIsLogoNearOrigin(false);
      lastTouchTap.current = null;
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      logoCopyX.set(sourceBounds.left);
      logoCopyY.set(sourceBounds.top);
      finishReset();
      return;
    }

    const transition = { type: "spring" as const, stiffness: 420, damping: 34 };
    Promise.all([
      animate(logoCopyX, sourceBounds.left, transition),
      animate(logoCopyY, sourceBounds.top, transition),
    ]).then(finishReset);
  }, [hasLogoCopy, logoCopyX, logoCopyY]);

  const clampLogoCopyPosition = (
    left: number,
    top: number,
    width: number,
    height: number,
  ) => ({
    x: Math.max(0, Math.min(left, window.innerWidth - width)),
    y: Math.max(0, Math.min(top, window.innerHeight - height)),
  });

  const updateLogoMagnet = (
    left: number,
    top: number,
    width: number,
    height: number,
  ) => {
    const sourceBounds = planeSourceRef.current?.getBoundingClientRect();
    if (!sourceBounds) return;
    const distance = Math.hypot(
      left + width / 2 - (sourceBounds.left + sourceBounds.width / 2),
      top + height / 2 - (sourceBounds.top + sourceBounds.height / 2),
    );
    const isNearOrigin = distance <= LOGO_MAGNET_RADIUS;
    if (isLogoNearOrigin !== isNearOrigin) {
      setIsLogoNearOrigin(isNearOrigin);
    }
  };

  const emitPlaneFog = (x: number, y: number) => {
    const previous = lastFogPoint.current;
    if (!previous) {
      lastFogPoint.current = { x, y };
      return;
    }

    const deltaX = x - previous.x;
    const deltaY = y - previous.y;
    const distance = Math.hypot(deltaX, deltaY);
    const availableCount = Math.floor(distance / PLANE_FOG_SPACING);
    if (availableCount < 1) return;
    const stampCount = Math.min(availableCount, 8);
    const spacing =
      availableCount > stampCount ? distance / stampCount : PLANE_FOG_SPACING;
    const angle = Math.atan2(deltaY, deltaX);
    const now = performance.now();

    for (let index = 1; index <= stampCount; index += 1) {
      const progress = (index * spacing) / distance;
      planeFogStamps.current.push({
        x: previous.x + deltaX * progress,
        y: previous.y + deltaY * progress,
        angle,
        createdAt: now,
      });
    }

    lastFogPoint.current = {
      x,
      y,
    };
    if (planeFogStamps.current.length > 36) {
      planeFogStamps.current.splice(0, planeFogStamps.current.length - 36);
    }
    schedulePlaneFogFrame.current?.();
  };

  const moveLogoCopyBy = (x: number, y: number) => {
    const sourceBounds = planeSourceRef.current?.getBoundingClientRect();
    const width = hasLogoCopy ? logoCopySize.width : sourceBounds?.width ?? 24;
    const height = hasLogoCopy ? logoCopySize.height : sourceBounds?.height ?? 24;
    const left = hasLogoCopy ? logoCopyX.get() : sourceBounds?.left ?? 0;
    const top = hasLogoCopy ? logoCopyY.get() : sourceBounds?.top ?? 0;
    const position = clampLogoCopyPosition(left + x, top + y, width, height);

    logoResetGeneration.current += 1;
    logoCopyX.stop();
    logoCopyY.stop();
    if (!hasLogoCopy) {
      setLogoCopySize({ width, height });
      setHasLogoCopy(true);
      setIsLogoSourceFaded(true);
    }
    logoCopyX.set(position.x);
    logoCopyY.set(position.y);
    updateLogoMagnet(position.x, position.y, width, height);
  };

  const handleLogoClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (draggedLogo.current) {
      draggedLogo.current = false;
      if (dragClickTimer.current !== null) window.clearTimeout(dragClickTimer.current);
      dragClickTimer.current = null;
      return;
    }
    if (ignoreNextLogoClick.current) {
      ignoreNextLogoClick.current = false;
      return;
    }
    if (event.detail > 1 && hasLogoCopy) {
      resetLogo();
      return;
    }

    smoothScrollToId("#hero-top", { offset: 0, duration: 550 });
  };

  const handleLogoKeyDown = (
    event: ReactKeyboardEvent<HTMLAnchorElement>,
  ) => {
    if (event.key === "Escape") {
      event.preventDefault();
      resetLogo();
      return;
    }
    const direction: Record<string, [number, number]> = {
      ArrowUp: [0, -24],
      ArrowDown: [0, 24],
      ArrowLeft: [-24, 0],
      ArrowRight: [24, 0],
    };
    const movement = direction[event.key];
    if (!movement) return;
    event.preventDefault();
    moveLogoCopyBy(...movement);
  };

  const handleLogoPointerDown = (
    event: ReactPointerEvent<HTMLElement>,
    fromCopy: boolean,
  ) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const bounds = fromCopy
      ? event.currentTarget.getBoundingClientRect()
      : planeSourceRef.current?.getBoundingClientRect() ??
        event.currentTarget.getBoundingClientRect();
    logoResetGeneration.current += 1;
    logoCopyX.stop();
    logoCopyY.stop();
    planeFogStamps.current.length = 0;
    lastFogPoint.current = {
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
    };
    schedulePlaneFogFrame.current?.();
    logoPointerDrag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      grabX: event.clientX - bounds.left,
      grabY: event.clientY - bounds.top,
      width: bounds.width,
      height: bounds.height,
      fromCopy,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleLogoPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = logoPointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (
      !drag.moved &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6
    ) {
      return;
    }

    if (!drag.moved) {
      drag.moved = true;
      draggedLogo.current = true;
      lastTouchTap.current = null;
      setLogoCopySize({ width: drag.width, height: drag.height });
      setHasLogoCopy(true);
      setIsLogoSourceFaded(true);
      setIsLogoCopyDragging(true);
    }

    const position = clampLogoCopyPosition(
      event.clientX - drag.grabX,
      event.clientY - drag.grabY,
      drag.width,
      drag.height,
    );
    logoCopyX.set(position.x);
    logoCopyY.set(position.y);
    emitPlaneFog(
      position.x + drag.width / 2,
      position.y + drag.height / 2,
    );
    updateLogoMagnet(position.x, position.y, drag.width, drag.height);
  };

  const handleLogoPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = logoPointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    logoPointerDrag.current = null;
    setIsLogoCopyDragging(false);

    if (drag.moved) {
      lastFogPoint.current = null;
      if (dragClickTimer.current !== null) window.clearTimeout(dragClickTimer.current);
      dragClickTimer.current = window.setTimeout(() => {
        draggedLogo.current = false;
        dragClickTimer.current = null;
      }, 180);
      const sourceBounds = planeSourceRef.current?.getBoundingClientRect();
      if (sourceBounds) {
        const distance = Math.hypot(
          logoCopyX.get() + drag.width / 2 - (sourceBounds.left + sourceBounds.width / 2),
          logoCopyY.get() + drag.height / 2 - (sourceBounds.top + sourceBounds.height / 2),
        );
        if (distance <= LOGO_MAGNET_RADIUS) {
          resetLogo();
          return;
        }
      }
      setIsLogoNearOrigin(false);
      return;
    }

    if (event.pointerType !== "touch") return;
    const now = Date.now();
    const previousTap = lastTouchTap.current;
    if (
      hasLogoCopy &&
      previousTap &&
      previousTap.fromCopy === drag.fromCopy &&
      now - previousTap.time < 350 &&
      Math.hypot(event.clientX - previousTap.x, event.clientY - previousTap.y) <
        28
    ) {
      if (drag.fromCopy) ignoreNextCopyClick.current = true;
      else ignoreNextLogoClick.current = true;
      lastTouchTap.current = null;
      resetLogo();
      return;
    }
    lastTouchTap.current = {
      time: now,
      x: event.clientX,
      y: event.clientY,
      fromCopy: drag.fromCopy,
    };
  };

  const handleLogoPointerCancel = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = logoPointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    logoPointerDrag.current = null;
    draggedLogo.current = false;
    lastFogPoint.current = null;
    setIsLogoCopyDragging(false);
    lastTouchTap.current = null;
  };

  const handleLogoCopyClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (ignoreNextCopyClick.current) {
      ignoreNextCopyClick.current = false;
      return;
    }
    if (event.detail > 1 || event.detail === 0) resetLogo();
  };

  const handleLogoCopyKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    if (event.key === "Escape") {
      event.preventDefault();
      resetLogo();
      return;
    }
    const direction: Record<string, [number, number]> = {
      ArrowUp: [0, -24],
      ArrowDown: [0, 24],
      ArrowLeft: [-24, 0],
      ArrowRight: [24, 0],
    };
    const movement = direction[event.key];
    if (!movement) return;
    event.preventDefault();
    moveLogoCopyBy(...movement);
  };

  const clearDragClickTimer = useCallback(() => {
    if (dragClickTimer.current === null) return;
    window.clearTimeout(dragClickTimer.current);
    dragClickTimer.current = null;
  }, []);

  useEffect(
    () => () => {
      clearDragClickTimer();
    },
    [clearDragClickTimer],
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!mounted || !hasLogoCopy) return;
    const canvas = planeFogCanvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const lightFog = createRainbowFogSprite(false);
    const darkFog = createRainbowFogSprite(true);
    if (!lightFog || !darkFog) return;
    let previousBounds: {
      left: number;
      top: number;
      right: number;
      bottom: number;
    } | null = null;

    const resizeCanvas = () => {
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(window.innerWidth * pixelRatio);
      canvas.height = Math.round(window.innerHeight * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      previousBounds = null;
    };

    const drawTrail = () => {
      planeFogFrame.current = null;
      if (previousBounds) {
        context.clearRect(
          previousBounds.left - 2,
          previousBounds.top - 2,
          previousBounds.right - previousBounds.left + 4,
          previousBounds.bottom - previousBounds.top + 4,
        );
      }
      const now = performance.now();
      const isDark = document.documentElement.classList.contains("dark");
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const lifetime = reduceMotion
        ? PLANE_FOG_LIFETIME * 0.35
        : PLANE_FOG_LIFETIME;
      let nextBounds: typeof previousBounds = null;
      context.globalCompositeOperation = isDark ? "screen" : "source-over";

      for (let index = 0; index < planeFogStamps.current.length; ) {
        const stamp = planeFogStamps.current[index];
        if (!stamp) {
          planeFogStamps.current.splice(index, 1);
          continue;
        }
        const progress = (now - stamp.createdAt) / lifetime;
        if (progress >= 1) {
          planeFogStamps.current.splice(index, 1);
          continue;
        }

        const drift = reduceMotion ? 0 : progress * 14;
        const scale = reduceMotion ? 1 : 0.9 + progress * 0.4;
        const x = stamp.x - Math.cos(stamp.angle) * drift;
        const y = stamp.y - Math.sin(stamp.angle) * drift;
        context.save();
        context.globalAlpha = Math.pow(1 - progress, 0.75) * 0.94;
        context.translate(x, y);
        context.rotate(stamp.angle);
        context.scale(scale, scale);
        context.drawImage(
          isDark ? darkFog : lightFog,
          -68,
          -34,
          136,
          68,
        );
        context.restore();

        const extent = Math.hypot(68, 34) * scale + 2;
        if (!nextBounds) {
          nextBounds = {
            left: x - extent,
            top: y - extent,
            right: x + extent,
            bottom: y + extent,
          };
        } else {
          nextBounds.left = Math.min(nextBounds.left, x - extent);
          nextBounds.top = Math.min(nextBounds.top, y - extent);
          nextBounds.right = Math.max(nextBounds.right, x + extent);
          nextBounds.bottom = Math.max(nextBounds.bottom, y + extent);
        }
        index += 1;
      }

      previousBounds = nextBounds;
      if (planeFogStamps.current.length > 0) {
        planeFogFrame.current = requestAnimationFrame(drawTrail);
      }
    };

    const scheduleDraw = () => {
      if (planeFogFrame.current === null) {
        planeFogFrame.current = requestAnimationFrame(drawTrail);
      }
    };
    const handleResize = () => {
      resizeCanvas();
      scheduleDraw();
    };

    resizeCanvas();
    schedulePlaneFogFrame.current = scheduleDraw;
    if (planeFogStamps.current.length > 0) scheduleDraw();
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      if (planeFogFrame.current !== null) {
        cancelAnimationFrame(planeFogFrame.current);
      }
      planeFogFrame.current = null;
      schedulePlaneFogFrame.current = null;
    };
  }, [hasLogoCopy, mounted]);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsScrolled(window.scrollY > 50);
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    const root = document.documentElement;
    if (isMobileMenuOpen) {
      // Save current scroll position to prevent layout shift
      const scrollY = window.scrollY;
      root.style.setProperty("--scroll-y", `${scrollY}px`);
      document.body.style.overflow = "hidden";
      document.body.style.touchAction = "none";
    } else {
      document.body.style.overflow = "";
      document.body.style.touchAction = "";
      root.style.removeProperty("--scroll-y");
    }
    return () => {
      document.body.style.overflow = "";
      document.body.style.touchAction = "";
      root.style.removeProperty("--scroll-y");
    };
  }, [isMobileMenuOpen]);

  // Close menu on Escape key — accessibility best practice
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenuOpen]);

  const closeMobileMenu = useCallback(() => setIsMobileMenuOpen(false), []);

  const scrollToSection = useCallback(
    (href: string) => {
      smoothScrollToId(href, { offset: 86, duration: 650 });
      closeMobileMenu();
    },
    [closeMobileMenu],
  );

  const toggleMobileMenu = useCallback(
    () => setIsMobileMenuOpen((prev) => !prev),
    [],
  );

  return (
    <>
      <motion.nav
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 will-change-transform ${
          isScrolled ? "glass-nav" : "bg-transparent"
        }`}
        style={{ transform: "translateZ(0)" }}
      >
        <div className="relative container mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-14 sm:h-16">
            {/* Logo */}
            <motion.a
              href="#"
              onClick={handleLogoClick}
              onKeyDown={handleLogoKeyDown}
              aria-label="Sulav Neupane home. Drag the plane to move it; double-tap or press Escape to reset."
              aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Escape"
              title="Drag the plane to move it; double-tap or press Escape to reset"
              draggable={false}
              className="cursor-pointer group"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="relative">
                  <motion.div
                    ref={logoSourceRef}
                    className={`flex h-9 w-9 select-none items-center justify-center rounded-xl active:cursor-grabbing cursor-grab touch-none sm:h-10 sm:w-10 ${
                      isLogoSourceFaded
                        ? `plane-source-placeholder ${
                            isLogoNearOrigin
                              ? "plane-source-placeholder--magnetic"
                              : ""
                          }`
                        : "glass-badge"
                    }`}
                    style={{
                      background: isLogoSourceFaded
                        ? undefined
                        : "linear-gradient(135deg, hsl(var(--primary) / 0.85) 0%, hsl(var(--primary) / 0.65) 100%)",
                      boxShadow: isLogoSourceFaded
                        ? undefined
                        : "0 4px 20px hsl(var(--primary) / 0.35), inset 0 1px 0 rgba(255,255,255,0.35)",
                    }}
                    animate={{
                      scale: isLogoNearOrigin ? 1.05 : 1,
                    }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    onPointerDown={(event) =>
                      handleLogoPointerDown(event, false)
                    }
                    onPointerMove={handleLogoPointerMove}
                    onPointerUp={handleLogoPointerUp}
                    onPointerCancel={handleLogoPointerCancel}
                    draggable={false}
                  >
                    <span
                      ref={planeSourceRef}
                      className={`flex h-5 w-5 items-center justify-center sm:h-6 sm:w-6 ${
                        isLogoSourceFaded ? "text-primary" : "text-white"
                      }`}
                    >
                      {isLogoSourceFaded ? (
                        <LuPlane
                          aria-hidden="true"
                          className="h-full w-full"
                          strokeWidth={2.2}
                        />
                      ) : (
                        <span className="text-lg leading-none sm:text-xl">
                          🛩️
                        </span>
                      )}
                    </span>
                  </motion.div>
                  <motion.div
                    className="absolute inset-0 rounded-xl bg-primary/25 blur-md -z-10 group-hover:bg-primary/40 transition-colors"
                    animate={{
                      opacity: isLogoNearOrigin
                        ? 0.8
                        : isLogoSourceFaded
                          ? 0.2
                          : 1,
                    }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  />
                </div>
              </div>
            </motion.a>

            {hasLogoCopy &&
              mounted &&
              typeof document !== "undefined" &&
              createPortal(
                <canvas
                  ref={planeFogCanvasRef}
                  className="plane-rainbow-wake"
                  aria-hidden="true"
                />,
                document.body,
              )}

            {hasLogoCopy &&
              typeof document !== "undefined" &&
              createPortal(
                <motion.button
                  type="button"
                  className="fixed left-0 top-0 z-[60] flex cursor-grab select-none items-center justify-center border-0 bg-transparent p-0 text-primary active:cursor-grabbing touch-none"
                  style={{
                    width: logoCopySize.width,
                    height: logoCopySize.height,
                    x: logoCopyX,
                    y: logoCopyY,
                  }}
                  animate={{
                    scale: isLogoNearOrigin
                      ? 1.08
                      : isLogoCopyDragging
                        ? 1.16
                        : 1,
                    rotate: isLogoNearOrigin
                      ? 0
                      : isLogoCopyDragging
                        ? -3
                        : 0,
                  }}
                  transition={{ type: "spring", stiffness: 360, damping: 28 }}
                  aria-label="Detached plane. Double-tap to return it."
                  aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Escape"
                  onPointerDown={(event) =>
                    handleLogoPointerDown(event, true)
                  }
                  onPointerMove={handleLogoPointerMove}
                  onPointerUp={handleLogoPointerUp}
                  onPointerCancel={handleLogoPointerCancel}
                  onClick={handleLogoCopyClick}
                  onKeyDown={handleLogoCopyKeyDown}
                >
                  <span
                    aria-hidden="true"
                    className="text-lg leading-none sm:text-xl"
                    style={{
                      filter:
                        "drop-shadow(0 2px 6px hsl(var(--primary) / 0.45))",
                    }}
                  >
                    🛩️
                  </span>
                </motion.button>,
                document.body,
              )}

            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-4 lg:gap-6">
              {navItems.map((item) => (
                <motion.a
                  key={item.label}
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.href);
                  }}
                  className="text-sm lg:text-base font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer relative group"
                  whileHover={{ y: -3, scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  {item.label}
                  <motion.div
                    className="absolute -bottom-1 left-0 right-0 h-0.5 bg-primary origin-left"
                    initial={{ scaleX: 0 }}
                    whileHover={{ scaleX: 1 }}
                    transition={{ duration: 0.3 }}
                  />
                </motion.a>
              ))}
              {mounted && <ThemeToggle />}
            </div>

            {/* Mobile controls */}
            <div className="flex items-center gap-2 md:hidden">
              {mounted && <ThemeToggle />}
              <Button
                variant="ghost"
                size="icon"
                className="relative z-50 active:scale-95 touch-manipulation"
                onClick={toggleMobileMenu}
                aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-menu"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isMobileMenuOpen ? (
                    <motion.span
                      key="close"
                      initial={{ rotate: -90, opacity: 0 }}
                      animate={{ rotate: 0, opacity: 1 }}
                      exit={{ rotate: 90, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      <LuX className="h-6 w-6" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="menu"
                      initial={{ rotate: 90, opacity: 0 }}
                      animate={{ rotate: 0, opacity: 1 }}
                      exit={{ rotate: -90, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      <LuMenu className="h-6 w-6" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </Button>
            </div>
          </div>
        </div>
      </motion.nav>

      <AnimatePresence mode="wait">
        {isMobileMenuOpen && (
          <>
            <motion.div
              key="mobile-backdrop"
              variants={backdropVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={{ duration: 0.2 }}
              onClick={closeMobileMenu}
              aria-hidden="true"
              className={[
                "fixed inset-0 z-30",
                "bg-background/60 backdrop-blur-sm",
                "md:hidden",
              ].join(" ")}
              style={{ WebkitTapHighlightColor: "transparent" }}
            />
            <motion.div
              key="mobile-drawer"
              id="mobile-menu"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              variants={drawerVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className={[
                "fixed top-0 right-0 z-40",
                "w-4/5 max-w-xs h-dvh",
                "md:hidden",
                "flex flex-col",
                "bg-background/95 backdrop-blur-xl",
                "border-l border-border/50",
                "shadow-2xl",
                "will-change-transform",
              ].join(" ")}
              style={{ touchAction: "pan-y" }}
            >
              {/* Top padding accounts for the fixed nav bar height */}
              <nav
                className="flex flex-col flex-1 gap-3 overflow-y-auto px-6 pt-20 pb-8"
                aria-label="Mobile navigation"
              >
                {navItems.map((item, index) => (
                  <motion.a
                    key={item.label}
                    href={item.href}
                    custom={index}
                    variants={navItemVariants}
                    initial="hidden"
                    animate="visible"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(item.href);
                    }}
                    className={[
                      "flex items-center gap-4 p-4 rounded-2xl",
                      "text-xl font-semibold",
                      "text-foreground hover:text-primary active:text-primary",
                      "glass glass-interactive",
                      "hover:border-primary/40",
                      "shadow-sm",
                      "transition-all",
                      "active:scale-[0.98] touch-manipulation",
                    ].join(" ")}
                    style={{ WebkitTapHighlightColor: "transparent" }}
                  >
                    <span>{item.label}</span>
                  </motion.a>
                ))}
              </nav>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
