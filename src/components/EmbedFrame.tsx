"use client";

import { useEffect, useRef, useState } from "react";
import { UI } from "@/lib/i18n";
import { useT } from "@/lib/useLang";

// A playable web piece in the work page. Pieces are made for a full browser
// window, and the 16:9 frame here is much smaller, so text and buttons in
// them collide. On computers and tablets the piece is laid out at a laptop
// size (1280px wide, the frame's shape) and scaled down to fit, like a
// screenshot that still works: clicks and keys land where they should. On
// phones (frame under 640px) it gets its real size, since pieces usually have
// a phone layout of their own. A button opens it full screen at full size;
// where the page can't go full screen (iPhone), the frame fills the window.
const DESIGN_WIDTH = 1280;
const NATIVE_BELOW = 640;

export default function EmbedFrame({ src, title }: { src: string; title: string }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [full, setFull] = useState(false); // real full screen
  const [filled, setFilled] = useState(false); // window-filling fallback

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    const onFs = () => setFull(document.fullscreenElement === el);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      ro.disconnect();
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, []);

  // Esc leaves the window-filling fallback; the page behind doesn't scroll
  useEffect(() => {
    if (!filled) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFilled(false);
    addEventListener("keydown", onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prev;
    };
  }, [filled]);

  const big = full || filled;
  const toggle = () => {
    if (full) return void document.exitFullscreen();
    if (filled) return setFilled(false);
    const el = box.current!;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => setFilled(true));
    else setFilled(true);
  };

  const scale = size && !big && size.w >= NATIVE_BELOW ? size.w / DESIGN_WIDTH : 1;
  const frameStyle: React.CSSProperties =
    scale < 1 && size
      ? { width: DESIGN_WIDTH, height: size.h / scale, transform: `scale(${scale})`, transformOrigin: "0 0" }
      : { width: "100%", height: "100%" };

  return (
    <div ref={box} className="embed-frame" data-filled={filled || undefined}>
      <iframe src={src} title={title} allow="fullscreen; autoplay; gamepad" allowFullScreen style={frameStyle} />
      <button type="button" className="embed-full gallery-arrow" onClick={toggle} aria-label={t(big ? UI.exitFullscreen : UI.fullscreen)} title={t(big ? UI.exitFullscreen : UI.fullscreen)}>
        {big ? "✕" : "⛶"}
      </button>
    </div>
  );
}
