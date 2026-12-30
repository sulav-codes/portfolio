"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import { Navigation } from "@/components/Navigation";
import { Hero } from "@/components/sections/Hero";
import SEO from "@/components/SEO";
import { SplashCursor } from "@/components/SplashCursor";

const About = dynamic(
  () =>
    import("@/components/sections/About").then((mod) => ({
      default: mod.About,
    })),
  { ssr: false },
);

const Projects = dynamic(
  () =>
    import("@/components/sections/Projects").then((mod) => ({
      default: mod.Projects,
    })),
  { ssr: false },
);

const Contact = dynamic(
  () =>
    import("@/components/sections/Contact").then((mod) => ({
      default: mod.Contact,
    })),
  { ssr: false },
);

const Footer = dynamic(
  () =>
    import("@/components/sections/Footer").then((mod) => ({
      default: mod.Footer,
    })),
  { ssr: false },
);

const FloatingActionButton = dynamic(
  () =>
    import("@/components/FloatingActionButton").then((mod) => ({
      default: mod.FloatingActionButton,
    })),
  { ssr: false },
);

const EasterEggs = dynamic(
  () =>
    import("@/components/EasterEggs").then((mod) => ({
      default: mod.EasterEggs,
    })),
  { ssr: false },
);

const SocialShare = dynamic(
  () =>
    import("@/components/SocialShare").then((mod) => ({
      default: mod.SocialShare,
    })),
  { ssr: false },
);

export default function HomeClient() {
  useEffect(() => {
    let activeSurface: HTMLElement | null = null;
    let pendingPointer: {
      target: EventTarget | null;
      clientX: number;
      clientY: number;
    } | null = null;
    let frame: number | null = null;

    const resetSurface = () => {
      if (!activeSurface) return;
      activeSurface.style.removeProperty("--glass-light-x");
      activeSurface.style.removeProperty("--glass-light-y");
      activeSurface.style.removeProperty("--glass-hue");
      activeSurface = null;
    };

    const clearPointer = () => {
      pendingPointer = null;
      resetSurface();
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
        frame = null;
      }
    };

    const updateHighlight = () => {
      frame = null;
      if (!pendingPointer) return;

      const { target, clientX, clientY } = pendingPointer;
      const element =
        target instanceof Element
          ? target.closest<HTMLElement>(
              ".glass, .glass-deep, .glass-nav, .glass-badge",
            )
          : null;
      pendingPointer = null;

      if (element !== activeSurface) {
        resetSurface();
        activeSurface = element;
      }
      if (!element) return;

      const bounds = element.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return;

      const x = Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width));
      const y = Math.min(1, Math.max(0, (clientY - bounds.top) / bounds.height));
      const hue = 196 + x * 35;

      element.style.setProperty("--glass-light-x", `${(x * 100).toFixed(1)}%`);
      element.style.setProperty("--glass-light-y", `${(y * 100).toFixed(1)}%`);
      element.style.setProperty("--glass-hue", `${hue}`);
    };

    const handlePointerPosition = (event: PointerEvent) => {
      pendingPointer = {
        target: event.target,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      if (frame === null) {
        frame = window.requestAnimationFrame(updateHighlight);
      }
    };

    const handlePointerEnd = (event: PointerEvent) => {
      if (event.pointerType === "touch") clearPointer();
    };

    const handlePointerOut = (event: PointerEvent) => {
      if (event.relatedTarget === null) clearPointer();
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    document.addEventListener("pointermove", handlePointerPosition, {
      passive: true,
    });
    document.addEventListener("pointerdown", handlePointerPosition, {
      passive: true,
    });
    document.addEventListener("pointerout", handlePointerOut);
    document.addEventListener("pointerup", handlePointerEnd);
    document.addEventListener("pointercancel", handlePointerEnd);
    window.addEventListener("blur", clearPointer);

    return () => {
      document.removeEventListener("pointermove", handlePointerPosition);
      document.removeEventListener("pointerdown", handlePointerPosition);
      document.removeEventListener("pointerout", handlePointerOut);
      document.removeEventListener("pointerup", handlePointerEnd);
      document.removeEventListener("pointercancel", handlePointerEnd);
      window.removeEventListener("blur", clearPointer);
      clearPointer();
    };
  }, []);

  return (
    <>
      <SEO />
      <EasterEggs />
      <SplashCursor />
      <motion.main
        initial={false}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="min-h-screen relative"
      >
        <Navigation />
        <Hero />
        <motion.div className="relative">
          <About />
        </motion.div>
        <motion.div
          className="relative"
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.7, delay: 0.1 }}
        >
          <Projects />
        </motion.div>
        <motion.div
          className="relative"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.6 }}
        >
          <Contact />
        </motion.div>
        <motion.div
          className="relative"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          <Footer />
        </motion.div>
        <FloatingActionButton />
        <SocialShare />
      </motion.main>
    </>
  );
}
