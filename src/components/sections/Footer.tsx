"use client";

import { motion } from "framer-motion";
import { LuArrowUp } from "react-icons/lu";
import { Button } from "@/components/ui/button";

export function Footer() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="relative py-8 sm:py-12 px-4 overflow-hidden" style={{ borderTop: '1px solid var(--glass-border-subtle)' }}>
      <div className="container mx-auto max-w-7xl">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-6 sm:gap-4">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-xs sm:text-sm text-muted-foreground flex flex-wrap items-center justify-center sm:justify-start gap-2 text-center sm:text-left"
          >
            <span className="whitespace-nowrap">
              © {new Date().getFullYear()} Sulav Neupane.
            </span>
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <Button
              onClick={scrollToTop}
              size="icon"
              variant="outline"
              className="rounded-full h-10 w-10 sm:h-11 sm:w-11 glass-badge transition-all touch-manipulation"
              style={{ boxShadow: 'var(--glass-shadow-hover)' }}
              aria-label="Scroll to top"
            >
              <motion.div
                whileHover={{
                  y: -4,
                  rotate: 360,
                  transition: { duration: 0.6 },
                }}
                whileTap={{ scale: 0.9 }}
              >
                <LuArrowUp className="h-4 w-4 sm:h-5 sm:w-5" />
              </motion.div>
            </Button>
          </motion.div>
        </div>
      </div>
    </footer>
  );
}
