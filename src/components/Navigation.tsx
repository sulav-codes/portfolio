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
import { LuMenu, LuX } from "react-icons/lu";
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

const LOGO_MAGNET_RADIUS = 88;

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
  const logoPointerDrag = useRef<LogoPointerDrag | null>(null);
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
    const sourceBounds = logoSourceRef.current?.getBoundingClientRect();
    if (!sourceBounds || !hasLogoCopy) return;
    const generation = ++logoResetGeneration.current;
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
    const sourceBounds = logoSourceRef.current?.getBoundingClientRect();
    if (!sourceBounds) return;
    const distance = Math.hypot(
      left + width / 2 - (sourceBounds.left + sourceBounds.width / 2),
      top + height / 2 - (sourceBounds.top + sourceBounds.height / 2),
    );
    setIsLogoNearOrigin(distance <= LOGO_MAGNET_RADIUS);
  };

  const moveLogoCopyBy = (x: number, y: number) => {
    const sourceBounds = logoSourceRef.current?.getBoundingClientRect();
    const width = hasLogoCopy ? logoCopySize.width : sourceBounds?.width ?? 40;
    const height = hasLogoCopy ? logoCopySize.height : sourceBounds?.height ?? 40;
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
    const bounds = event.currentTarget.getBoundingClientRect();
    const sourceBounds =
      logoSourceRef.current?.getBoundingClientRect() ?? bounds;
    logoResetGeneration.current += 1;
    logoCopyX.stop();
    logoCopyY.stop();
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
    }

    const position = clampLogoCopyPosition(
      event.clientX - drag.grabX,
      event.clientY - drag.grabY,
      drag.width,
      drag.height,
    );
    logoCopyX.set(position.x);
    logoCopyY.set(position.y);
    updateLogoMagnet(position.x, position.y, drag.width, drag.height);
    setIsLogoCopyDragging(true);
  };

  const handleLogoPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = logoPointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    logoPointerDrag.current = null;
    setIsLogoCopyDragging(false);

    if (drag.moved) {
      if (dragClickTimer.current !== null) window.clearTimeout(dragClickTimer.current);
      dragClickTimer.current = window.setTimeout(() => {
        draggedLogo.current = false;
        dragClickTimer.current = null;
      }, 180);
      const sourceBounds = logoSourceRef.current?.getBoundingClientRect();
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
              aria-label="Sulav Neupane home. Drag the SN mark to move it; double-tap or press Escape to reset."
              aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Escape"
              title="Drag to move; double-tap or press Escape to reset"
              draggable={false}
              className="cursor-pointer group"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="relative">
                  <motion.div
                    ref={logoSourceRef}
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl glass-badge flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none"
                    style={{
                      background:
                        "linear-gradient(135deg, hsl(var(--primary) / 0.85) 0%, hsl(var(--primary) / 0.65) 100%)",
                      boxShadow:
                        "0 4px 20px hsl(var(--primary) / 0.35), inset 0 1px 0 rgba(255,255,255,0.35)",
                    }}
                    animate={{
                      opacity: isLogoNearOrigin
                        ? 0.72
                        : isLogoSourceFaded
                          ? 0.32
                          : 1,
                    }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    onPointerDown={(event) =>
                      handleLogoPointerDown(event, false)
                    }
                    onPointerMove={handleLogoPointerMove}
                    onPointerUp={handleLogoPointerUp}
                    onPointerCancel={handleLogoPointerCancel}
                    draggable={false}
                    whileHover={{
                      rotate: [0, -5, 5, -5, 0],
                      transition: { duration: 0.5 },
                    }}
                  >
                    <span className="text-lg sm:text-xl font-bold text-white">
                      🛩️
                    </span>
                  </motion.div>
                  <motion.div
                    className="absolute inset-0 rounded-xl bg-primary/25 blur-md -z-10 group-hover:bg-primary/40 transition-colors"
                    animate={{
                      opacity: isLogoNearOrigin
                        ? 0.8
                        : isLogoSourceFaded
                          ? 0.12
                          : 1,
                    }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  />
                </div>
              </div>
            </motion.a>

            {hasLogoCopy &&
              typeof document !== "undefined" &&
              createPortal(
                <motion.button
                  type="button"
                  className="glass-badge fixed left-0 top-0 z-[60] flex cursor-grab select-none items-center justify-center rounded-xl border-0 p-0 text-white active:cursor-grabbing touch-none"
                  style={{
                    width: logoCopySize.width,
                    height: logoCopySize.height,
                    x: logoCopyX,
                    y: logoCopyY,
                    background:
                      "linear-gradient(135deg, hsl(var(--primary) / 0.92) 0%, hsl(var(--primary) / 0.72) 100%)",
                    boxShadow:
                      "0 12px 32px hsl(var(--primary) / 0.38), inset 0 1px 0 rgba(255,255,255,0.48)",
                  }}
                  animate={{
                    scale: isLogoNearOrigin
                      ? 1
                      : isLogoCopyDragging
                        ? 1.08
                        : 1,
                    rotate: isLogoNearOrigin
                      ? 0
                      : isLogoCopyDragging
                        ? -3
                        : 0,
                  }}
                  transition={{ type: "spring", stiffness: 360, damping: 28 }}
                  aria-label="Detached SN copy. Double-tap to return it."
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
                  <span className="text-lg font-bold sm:text-xl">🛩️</span>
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
