"use client";

import { LuArrowUp } from "react-icons/lu";
import { Button } from "@/components/ui/button";

export function Footer() {
  const scrollToTop = () => {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";
    window.scrollTo({ top: 0, behavior });
  };

  return (
    <footer className="relative py-8 sm:py-12 px-4 overflow-hidden" style={{ borderTop: '1px solid var(--glass-border-subtle)' }}>
      <div className="container mx-auto max-w-7xl">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-6 sm:gap-4">
          <p className="text-xs sm:text-sm text-muted-foreground flex flex-wrap items-center justify-center sm:justify-start gap-2 text-center sm:text-left">
            <span className="whitespace-nowrap">
              Pleased to meet you! 
              <br />
              Hope you guess my name!!
            </span>
          </p>

          <div>
            <Button
              onClick={scrollToTop}
              size="icon"
              variant="outline"
              className="h-10 w-10 sm:h-11 sm:w-11 touch-manipulation"
              aria-label="Scroll to top"
            >
              <LuArrowUp className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          </div>
        </div>
      </div>
    </footer>
  );
}
