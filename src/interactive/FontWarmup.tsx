"use client";

import { useEffect } from "react";
import { UI, type Lang } from "@/lib/i18n";
import { CATEGORY_LABEL } from "@/lib/labels";

// Before a work page opens, fetch the font slices its text needs: the work
// cards carry their page's characters (data-glyphs), and the first hint of
// intent (pointer over it, a finger down on it, keyboard focus) asks the
// browser to load Zev Hei for exactly those. By the time the page arrives the
// slices are usually in, so its text shows in the right font at once instead
// of swapping from the fallback.
const FAMILY = '400 16px "ZevHeiTC-N Web"';

// The site's own labels in one language (work page: category, year, role,
// "other works", play...). Not part of any one work, so the cards don't
// carry them; they are fetched once the page is idle, and again after a
// language change.
function uiGlyphs(lang: Lang) {
  const all = [...Object.values(UI), ...Object.values(CATEGORY_LABEL)].map((v) => v[lang]).join("");
  return [...new Set(all.replace(/[\x00-\x7f]/g, ""))].join("");
}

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
    // site labels for the current language, when the page has a moment
    const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1500));
    const warmUi = () => {
      const lang = (document.documentElement.dataset.lang as Lang) || "zh";
      const glyphs = uiGlyphs(lang);
      if (glyphs && !done.has(glyphs)) {
        done.add(glyphs);
        idle(() => document.fonts?.load(FAMILY, glyphs).catch(() => {}));
      }
    };
    warmUi();
    const mo = new MutationObserver(warmUi);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-lang"] });
    const opts = { capture: true, passive: true } as const;
    addEventListener("pointerover", warm, opts);
    addEventListener("pointerdown", warm, opts);
    addEventListener("focusin", warm, opts);
    return () => {
      mo.disconnect();
      removeEventListener("pointerover", warm, opts);
      removeEventListener("pointerdown", warm, opts);
      removeEventListener("focusin", warm, opts);
    };
  }, []);
  return null;
}
