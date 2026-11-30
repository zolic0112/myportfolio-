"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Category, WorkCard as Work } from "@/lib/content";
import { T, UI } from "@/lib/i18n";
import { CATEGORY_LABEL } from "@/lib/labels";
import PixelGif from "./PixelGif";
import WorkCard from "./WorkCard";

const FILTERS: (Category | "all")[] = ["all", "game", "interactive", "video", "graphic"];
const EASE = "cubic-bezier(.22,1,.36,1)";

// Filtering animates with FLIP (first, last, invert, play) instead of a view
// transition: a document view transition halts rendering of the whole page
// while it captures, so the sky, the dog and the cage froze for a beat on
// every click. Here only the cards (and the sections below, which shift when
// the list changes height) move, on the compositor, with the Web Animations
// API: cards that stay glide from where they were, new ones rise in.
function useFlip() {
  const scope = useRef<HTMLElement>(null);
  const run = (update: () => void) => {
    const root = scope.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!root || reduce) return update();
    const followers = [document.getElementById("contact"), document.querySelector(".skin-footer")].filter(
      (e): e is HTMLElement => Boolean(e),
    );
    const before = new Map<string, DOMRect>();
    root.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => before.set(el.dataset.flip!, el.getBoundingClientRect()));
    const followBefore = followers.map((el) => el.getBoundingClientRect().top);

    flushSync(update);

    root.querySelectorAll<HTMLElement>("[data-flip]").forEach((el, i) => {
      const was = before.get(el.dataset.flip!);
      const now = el.getBoundingClientRect();
      if (was) {
        const dx = was.left - now.left;
        const dy = was.top - now.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 520, easing: EASE });
      } else {
        el.animate(
          [{ opacity: 0, translate: "0 18px" }, { opacity: 1, translate: "0 0" }],
          { duration: 420, delay: 60 + i * 30, easing: EASE, fill: "backwards" },
        );
      }
    });
    followers.forEach((el, i) => {
      const dy = followBefore[i] - el.getBoundingClientRect().top;
      if (Math.abs(dy) >= 1) el.animate([{ translate: `0 ${dy}px` }, { translate: "0 0" }], { duration: 520, easing: EASE });
    });
  };
  return { scope, run };
}

// Under the bento: platform-style shelves, or a grid once a category is picked.
export default function WorksBrowser({ works }: { works: Work[] }) {
  const [filter, setFilter] = useState<Category | "all">("all");
  const shown = works.filter((w) => filter === "all" || w.category === filter);
  const { scope, run } = useFlip();
  const pick = (f: Category | "all") => f !== filter && run(() => setFilter(f));
  return (
    <section ref={scope} id="works" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="skin-h2 text-3xl sm:text-4xl">
          <T v={UI.allWorks} /> <PixelGif glyph="👇" motion="bounce" size={32} />
        </h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f} className="skin-chip" aria-pressed={filter === f} onClick={() => pick(f)}>
              <T v={f === "all" ? UI.all : CATEGORY_LABEL[f]} />
            </button>
          ))}
        </div>
      </div>
      {works.length === 0 ? (
        <p className="mt-8 text-sm text-muted"><T v={UI.empty} /></p>
      ) : filter === "all" ? (
        // Platform-style shelves: one horizontally scrolling row per category.
        FILTERS.filter((f): f is Category => f !== "all").map((cat) => {
          const row = works.filter((w) => w.category === cat);
          if (!row.length) return null;
          // A shelf holding only hidden pieces disappears with them on the cool side.
          const hiddenOnly = row.every((w) => w.rotOnly);
          return (
            <div key={cat} className={`mt-10 ${hiddenOnly ? "rot-only" : ""}`}>
              <h3 className="skin-eyebrow"><T v={CATEGORY_LABEL[cat]} /></h3>
              <div className="shelf mt-3">
                {row.map((w) => (
                  <WorkCard key={w.slug} work={w} className="shelf-item" flip />
                ))}
              </div>
            </div>
          );
        })
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((w) => (
            <WorkCard key={w.slug} work={w} flip />
          ))}
        </div>
      )}
    </section>
  );
}
