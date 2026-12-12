"use client";

import { useEffect } from "react";
import { useInteractive } from "./store";

// Cool side only. Nothing on the page moves with the pointer: headings, text,
// cards and their cover art all stay put; only the sky has parallax
// (Starfield / CSS), because only the sky is background. (The covers used to
// slide a few pixels behind their frames, which read as part of the sky.)
// What this does: tell each card where the pointer is (--mx / --my, in the
// card's own pixels) so its rim highlight can follow it like light on a glass
// edge. Off for touch, reduced motion and the rot persona.

const REACH = 280; // px: the rim light's radius

export default function Parallax() {
  useEffect(() => {
    if (matchMedia("(pointer: coarse)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // live collection: follows client-side navigation without re-querying
    const cards = document.getElementsByClassName("skin-card");
    let rects: DOMRect[] | null = null;
    const lit = new Set<HTMLElement>();
    const invalidate = () => {
      rects = null;
    };
    const unlight = (el: HTMLElement) => {
      lit.delete(el);
      el.style.removeProperty("--mx");
      el.style.removeProperty("--my");
    };
    const onMove = (e: PointerEvent) => {
      if (useInteractive.getState().persona !== "cool") return;
      // Only cards within reach of the light get repainted (every repaint
      // re-blurs the glass behind them), and their boxes are measured once
      // per scroll or resize instead of on every pointer move.
      if (!rects || rects.length !== cards.length) {
        rects = [];
        for (let i = 0; i < cards.length; i++) rects.push((cards[i] as HTMLElement).getBoundingClientRect());
      }
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i] as HTMLElement;
        const r = rects[i];
        const near = e.clientX > r.left - REACH && e.clientX < r.right + REACH && e.clientY > r.top - REACH && e.clientY < r.bottom + REACH;
        if (near) {
          lit.add(el);
          el.style.setProperty("--mx", `${(e.clientX - r.left).toFixed(0)}px`);
          el.style.setProperty("--my", `${(e.clientY - r.top).toFixed(0)}px`);
        } else if (lit.has(el)) unlight(el);
      }
    };
    const off = useInteractive.subscribe((s) => {
      if (s.persona !== "cool") [...lit].forEach(unlight);
    });
    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("scroll", invalidate, { passive: true });
    addEventListener("resize", invalidate);
    return () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("scroll", invalidate);
      removeEventListener("resize", invalidate);
      off();
      [...lit].forEach(unlight);
    };
  }, []);
  return null;
}
