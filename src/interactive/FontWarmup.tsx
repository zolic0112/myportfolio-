"use client";

import { useEffect } from "react";

// Before a work page opens, fetch the font slices its text needs: the work
// cards carry their page's characters (data-glyphs), and the first hint of
// intent (pointer over it, a finger down on it, keyboard focus) asks the
// browser to load Zev Hei for exactly those. By the time the page arrives the
// slices are usually in, so its text shows in the right font at once instead
// of swapping from the fallback.
const FAMILY = '400 16px "ZevHeiTC-N Web"';

export default function FontWarmup() {
  useEffect(() => {
    const done = new Set<string>();
    const warm = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.("a[data-glyphs]") as HTMLElement | null;
      const glyphs = a?.dataset.glyphs;
      if (!glyphs || done.has(glyphs)) return;
      done.add(glyphs);
      document.fonts?.load(FAMILY, glyphs).catch(() => {});
    };
    const opts = { capture: true, passive: true } as const;
    addEventListener("pointerover", warm, opts);
    addEventListener("pointerdown", warm, opts);
    addEventListener("focusin", warm, opts);
    return () => {
      removeEventListener("pointerover", warm, opts);
      removeEventListener("pointerdown", warm, opts);
      removeEventListener("focusin", warm, opts);
    };
  }, []);
  return null;
}
