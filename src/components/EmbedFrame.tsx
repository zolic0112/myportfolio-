"use client";

import { useEffect, useRef, useState } from "react";
import { UI } from "@/lib/i18n";
import { useT } from "@/lib/useLang";

// A playable web piece in the work page. Pieces are made for a full browser
// window, and the frame here is smaller, so text and buttons in them would
// collide. Instead the piece is laid out at this window's own size and shape
// (at most 1440px wide) and scaled down into the frame, which has the
// window's shape too: a small copy of what full screen shows, that still
// works (clicks and keys land where they should). A button opens it full
// screen at full size; where the page can't go full screen (iPhone), the
// frame fills the window.
const MAX_LAYOUT_WIDTH = 1440;

// What a piece may use. Embed codes often ask for more (allow="…"): those
// are added on top.
const BASE_ALLOW = ["fullscreen", "autoplay", "gamepad", "clipboard-write", "xr-spatial-tracking", "accelerometer", "gyroscope"];

/**
 * The CMS field takes either a plain address or a whole embed code copied
 * from a site's "share → embed" (<iframe src="…" allow="…" …>). Width,
 * height and border from the code are ignored: the frame sizes itself.
 */
export function parseEmbed(value: string) {
  const v = value.trim();
  if (!/^<iframe[\s>]/i.test(v)) return { src: v, allow: BASE_ALLOW.join("; ") };
  const attr = (name: string) => v.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((x) => x !== undefined) ?? "";
  const decode = (x: string) => x.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const extra = attr("allow")
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean);
  const allow = [...new Set([...BASE_ALLOW, ...extra.map((x) => x.split(/\s/)[0])])];
  return { src: decode(attr("src")), allow: allow.join("; ") };
}

export default function EmbedFrame({ code, title }: { code: string; title: string }) {
  const t = useT();
  const { src, allow } = parseEmbed(code);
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

  let frameStyle: React.CSSProperties = { width: "100%", height: "100%" };
  if (size && !big) {
    const w = Math.min(innerWidth, MAX_LAYOUT_WIDTH);
    const h = (w * innerHeight) / innerWidth;
    const scale = Math.min(size.w / w, size.h / h);
    // centred; leftover space (the frame is capped in height) stays black
    if (scale < 0.999)
      frameStyle = {
        width: w,
        height: h,
        transform: `translate(${(size.w - w * scale) / 2}px, ${(size.h - h * scale) / 2}px) scale(${scale})`,
        transformOrigin: "0 0",
      };
  }

  return (
    <div ref={box} className="embed-frame" data-filled={filled || undefined}>
      <iframe src={src} title={title} allow={allow} allowFullScreen style={frameStyle} />
      <button type="button" className="embed-full gallery-arrow" onClick={toggle} aria-label={t(big ? UI.exitFullscreen : UI.fullscreen)} title={t(big ? UI.exitFullscreen : UI.fullscreen)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {big ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
        </svg>
      </button>
    </div>
  );
}
