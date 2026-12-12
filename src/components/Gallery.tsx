"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import ModalDialog from "@/interactive/ModalDialog";
import { usePresence } from "@/interactive/presence";
import { UI } from "@/lib/i18n";
import { useT } from "@/lib/useLang";

// A work's pictures as one viewer: a natively scrolling, snapping track (swipe,
// trackpad, arrow keys all work), previous/next buttons over it, a counter,
// and a strip of thumbnails that picks the picture in place. Each picture is
// shown whole over a blurred wash of itself. Clicking it opens it full screen,
// where previous/next work too.

const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;

export default function Gallery({ images, priority = false }: { images: string[]; priority?: boolean }) {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const pending = useRef<number | null>(null);
  const n = images.length;

  // The slide nearest the track's centre (slides are full width, no gap).
  const nearest = () => {
    const el = track.current;
    return el ? Math.min(n - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))) : 0;
  };

  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el) return;
      const to = (i + n) % n; // previous on the first wraps to the last, and back
      pending.current = to;
      setCurrent(to);
      el.scrollTo({ left: to * el.clientWidth, behavior: smooth() });
    },
    [n],
  );

  // rapid clicks build on the picture already being scrolled to
  const step = (d: number) => go((pending.current ?? nearest()) + d);

  // live marker while scrolling; status and pending target once it settles
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    let settleTimer: ReturnType<typeof setTimeout>;
    let settled = 0;
    const settle = () => {
      const i = nearest();
      // a settle short of the requested picture belongs to an earlier scroll
      if (pending.current !== null && i !== pending.current) return;
      pending.current = null;
      setCurrent(i);
      if (i !== settled) {
        settled = i;
        setStatus(`${i + 1} / ${n}`);
      }
    };
    const onScroll = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          // while a button's scroll is under way the marker already shows its target
          if (pending.current === null) setCurrent(nearest());
        });
      if (!("onscrollend" in window)) {
        clearTimeout(settleTimer);
        settleTimer = setTimeout(settle, 120);
      }
    };
    // the reader taking over (swipe, wheel, keys) drops any button's target
    const takeOver = () => {
      pending.current = null;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scrollend", settle);
    for (const ev of ["pointerdown", "wheel", "keydown", "touchstart"]) el.addEventListener(ev, takeOver, { passive: true });
    return () => {
      for (const ev of ["pointerdown", "wheel", "keydown", "touchstart"]) el.removeEventListener(ev, takeOver);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("scrollend", settle);
      cancelAnimationFrame(raf);
      clearTimeout(settleTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  // keep the chosen thumbnail in view, scrolling only the strip
  useEffect(() => {
    const s = strip.current;
    const thumb = s?.children[current] as HTMLElement | undefined;
    if (!s || !thumb) return;
    const left = thumb.offsetLeft - (s.clientWidth - thumb.offsetWidth) / 2;
    s.scrollTo({ left, behavior: smooth() });
  }, [current]);

  // a resize keeps the same picture in place
  const currentRef = useRef(0);
  useEffect(() => {
    currentRef.current = current;
  }, [current]);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      el.scrollTo({ left: currentRef.current * width });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!n) return null;
  const many = n > 1;

  return (
    <section className="gallery" aria-roledescription="carousel" aria-label={t(UI.gallery)}>
      <div className="gallery-stage">
        {many && (
          <div className="gallery-controls">
            <button type="button" className="gallery-arrow" onClick={() => step(-1)} aria-label={t(UI.prevImage)}>‹</button>
            <button type="button" className="gallery-arrow" onClick={() => step(1)} aria-label={t(UI.nextImage)}>›</button>
          </div>
        )}
        <div ref={track} className="gallery-track" tabIndex={0} role="group" aria-label={t(UI.gallery)}>
          {images.map((src, i) => (
            <div key={src} className="gallery-slide" role="group" aria-roledescription="slide" aria-label={`${i + 1} / ${n}`}>
              <div className="hero-wash" aria-hidden>
                <Image src={src} alt="" fill className="object-cover" sizes="64px" quality={40} />
              </div>
              <button type="button" className="gallery-zoom" onClick={() => setOpen(i)} aria-label={`${t(UI.enlarge)} ${i + 1} / ${n}`}>
                <Image
                  src={src}
                  alt={`${t(UI.image)} ${i + 1}`}
                  fill
                  priority={priority && i === 0}
                  loading={i < 2 ? "eager" : "lazy"}
                  className="object-contain"
                  sizes="(min-width: 1024px) 66vw, 100vw"
                />
              </button>
            </div>
          ))}
        </div>
        {many && <span className="gallery-count num" aria-hidden>{current + 1} / {n}</span>}
        <p className="sr-only" role="status" aria-live="polite">{status}</p>
      </div>
      {many && (
        <nav ref={strip} className="gallery-strip" aria-label={t(UI.chooseImage)}>
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              className="gallery-thumb skin-media"
              aria-current={i === current ? "true" : undefined}
              aria-label={`${t(UI.image)} ${i + 1}`}
              onClick={() => go(i)}
            >
              <Image src={src} alt="" fill className="object-contain" sizes="96px" />
            </button>
          ))}
        </nav>
      )}
      <Lightbox images={images} open={open} setOpen={setOpen} />
    </section>
  );
}

function Lightbox({ images, open, setOpen }: { images: string[]; open: number | null; setOpen: (f: (i: number | null) => number | null) => void }) {
  const t = useT();
  const [shownIdx, setShownIdx] = useState(0);
  if (open !== null && open !== shownIdx) setShownIdx(open);
  const { mounted, state } = usePresence(open !== null, 220);
  const n = images.length;
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n, setOpen]);
  const close = useCallback(() => setOpen(() => null), [setOpen]);
  if (!mounted) return null;
  return (
    <ModalDialog label={t(UI.image)} state={state} onClose={close} className="vt-backdrop bg-black/85">
      <ZoomStage
        key={shownIdx}
        state={state}
        src={images[shownIdx]}
        alt={`${t(UI.image)} ${shownIdx + 1}`}
        onStep={n > 1 ? step : undefined}
        onClose={close}
      />
      {n > 1 && (
        <>
          <button type="button" className="gallery-arrow lightbox-prev" onClick={() => step(-1)} aria-label={t(UI.prevImage)}>‹</button>
          <button type="button" className="gallery-arrow lightbox-next" onClick={() => step(1)} aria-label={t(UI.nextImage)}>›</button>
          <span className="lightbox-count num" aria-hidden>{shownIdx + 1} / {n}</span>
        </>
      )}
      <button type="button" className="gallery-arrow lightbox-close" onClick={close} aria-label={t(UI.close)}>×</button>
    </ModalDialog>
  );
}

// One picture in the full-screen view, zoomable on every device: mouse wheel
// or trackpad pinch zooms toward the pointer, two fingers pinch on touch
// screens, a double click or double tap toggles a close-up there, and the
// +/− buttons and keys + − 0 do the same. Zoomed in, dragging (or the arrow
// keys) moves the picture, and it can't be pushed off the screen. At normal
// size a sideways swipe or the arrow keys change picture, and a tap beside
// the picture closes the view. Done with transforms on one layer, so the
// browser's own page zoom never kicks in (touch-action: none).
const MAX_ZOOM = 5;
type Gesture =
  | { mode: "swipe" | "pan"; sx: number; sy: number; x0: number; y0: number; moved: boolean }
  | { mode: "pinch"; d0: number; s0: number; mx: number; my: number; x0: number; y0: number; moved: boolean };

function ZoomStage({ src, alt, state, onStep, onClose }: { src: string; alt: string; state: string; onStep?: (d: number) => void; onClose: () => void }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const pic = useRef<HTMLDivElement>(null);
  const view = useRef({ s: 1, x: 0, y: 0 });
  const natural = useRef<{ w: number; h: number } | null>(null);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef<Gesture | null>(null);
  const lastTap = useRef({ t: 0, x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);

  // the picture's size at 1× (object-contain inside its area) and where that
  // area's centre sits in the screen
  const measure = useCallback(() => {
    const b = box.current!, p = pic.current!;
    const aw = p.offsetWidth, ah = p.offsetHeight;
    const nat = natural.current;
    const r = nat ? Math.min(aw / nat.w, ah / nat.h) : 1;
    const rect = b.getBoundingClientRect();
    return {
      w: nat ? nat.w * r : aw,
      h: nat ? nat.h * r : ah,
      bw: b.clientWidth,
      bh: b.clientHeight,
      // centre of the picture area, from the box's centre and from the screen
      ox: p.offsetLeft + aw / 2 - b.clientWidth / 2,
      oy: p.offsetTop + ah / 2 - b.clientHeight / 2,
      cx: rect.left + p.offsetLeft + aw / 2,
      cy: rect.top + p.offsetTop + ah / 2,
    };
  }, []);

  const apply = useCallback(
    (s: number, x: number, y: number, animate = false) => {
      if (!box.current || !pic.current) return; // closing
      const m = measure();
      s = Math.min(MAX_ZOOM, Math.max(1, s));
      // bigger than the screen: its edges may not come inside the screen;
      // smaller: it stays centred in its area
      const lim = (size: number, screen: number, off: number, v: number) => {
        const slack = (size * s - screen) / 2;
        return slack > 0 ? Math.min(slack - off, Math.max(-slack - off, v)) : 0;
      };
      x = lim(m.w, m.bw, m.ox, x);
      y = lim(m.h, m.bh, m.oy, y);
      view.current = { s, x, y };
      const el = pic.current!;
      el.style.transition = animate && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "transform .25s ease" : "none";
      el.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
      setScale(s);
    },
    [measure],
  );

  // zoom to `s`, keeping the screen point (px, py) over the same spot
  const zoomAt = useCallback(
    (s: number, px: number, py: number, animate = false) => {
      if (!box.current || !pic.current) return;
      const m = measure();
      const { s: s0, x, y } = view.current;
      const ns = Math.min(MAX_ZOOM, Math.max(1, s));
      const k = ns / s0;
      const rx = px - m.cx, ry = py - m.cy;
      apply(ns, rx - (rx - x) * k, ry - (ry - y) * k, animate);
    },
    [apply, measure],
  );
  const zoomBy = useCallback(
    (f: number) => {
      if (!box.current || !pic.current) return;
      const m = measure();
      zoomAt(view.current.s * f, m.cx, m.cy, true);
    },
    [measure, zoomAt],
  );
  const reset = useCallback(() => apply(1, 0, 0, true), [apply]);

  // wheel and trackpad pinch (which arrives as a wheel event with ctrlKey)
  useEffect(() => {
    const b = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const { s, x, y } = view.current;
      // a sideways trackpad scroll moves a zoomed picture
      if (!e.ctrlKey && s > 1 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return apply(s, x - e.deltaX * unit, y);
      zoomAt(s * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.002)), e.clientX, e.clientY);
    };
    b.addEventListener("wheel", onWheel, { passive: false });
    return () => b.removeEventListener("wheel", onWheel);
  }, [apply, zoomAt]);

  // keys: arrows change picture (or move it when zoomed), + − 0 zoom
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const { s, x, y } = view.current;
      const arrow = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (arrow && s > 1) {
        e.preventDefault();
        apply(s, x + arrow[0] * 80, y + arrow[1] * 80, true);
      } else if (e.key === "ArrowRight") onStep?.(1);
      else if (e.key === "ArrowLeft") onStep?.(-1);
      else if (e.key === "+" || e.key === "=") zoomBy(1.5);
      else if (e.key === "-" || e.key === "_") zoomBy(1 / 1.5);
      else if (e.key === "0") reset();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [apply, onStep, reset, zoomBy]);

  // keep it in bounds when the window changes size
  useEffect(() => {
    const ro = new ResizeObserver(() => apply(view.current.s, view.current.x, view.current.y));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [apply]);

  const startPinch = () => {
    const [a, b] = [...pts.current.values()];
    const { s, x, y } = view.current;
    g.current = { mode: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: s, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, x0: x, y0: y, moved: true };
  };
  const startOne = (p: { x: number; y: number }, moved = false) => {
    const { s, x, y } = view.current;
    g.current = { mode: s > 1 ? "pan" : "swipe", sx: p.x, sy: p.y, x0: x, y0: y, moved };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 1) startOne({ x: e.clientX, y: e.clientY });
    else if (pts.current.size === 2) startPinch();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gs = g.current;
    if (!gs) return;
    if (gs.mode === "pinch") {
      const [a, b] = [...pts.current.values()];
      if (!b || !box.current || !pic.current) return;
      const m = measure();
      const ns = Math.min(MAX_ZOOM, Math.max(1, (gs.s0 * Math.hypot(a.x - b.x, a.y - b.y)) / gs.d0));
      const k = ns / gs.s0;
      const rx = gs.mx - m.cx, ry = gs.my - m.cy;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      apply(ns, rx - (rx - gs.x0) * k + (mx - gs.mx), ry - (ry - gs.y0) * k + (my - gs.my));
      return;
    }
    const dx = e.clientX - gs.sx, dy = e.clientY - gs.sy;
    if (!gs.moved && Math.hypot(dx, dy) > 6) gs.moved = true;
    if (gs.mode === "pan" && gs.moved) {
      setDragging(true);
      apply(view.current.s, gs.x0 + dx, gs.y0 + dy);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.delete(e.pointerId);
    const gs = g.current;
    if (!gs) return;
    // lifting one finger of a pinch carries on as a drag with the other
    if (pts.current.size === 1) return startOne([...pts.current.values()][0], true);
    if (pts.current.size > 1) return startPinch();
    g.current = null;
    setDragging(false);
    if (e.type === "pointercancel") return;
    if (gs.mode === "pinch") {
      if (view.current.s < 1.05) reset();
      return;
    }
    const dx = e.clientX - gs.sx, dy = e.clientY - gs.sy;
    if (gs.mode === "swipe" && gs.moved) {
      if (onStep && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) onStep(dx < 0 ? 1 : -1);
      return;
    }
    if (gs.moved) return;
    // a tap: twice in a row toggles a close-up at that spot
    const now = performance.now();
    const lt = lastTap.current;
    if (now - lt.t < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
      lastTap.current.t = 0;
      if (view.current.s > 1) reset();
      else zoomAt(2.5, e.clientX, e.clientY, true);
      return;
    }
    lastTap.current = { t: now, x: e.clientX, y: e.clientY };
    // once, beside the picture at normal size: close
    if (view.current.s === 1 && box.current && pic.current) {
      const m = measure();
      if (Math.abs(e.clientX - m.cx) > m.w / 2 || Math.abs(e.clientY - m.cy) > m.h / 2) onClose();
    }
  };

  const zoomed = scale > 1;
  return (
    <>
      <div
        ref={box}
        data-state={state}
        data-zoomed={zoomed || undefined}
        data-dragging={dragging || undefined}
        className="vt-sheet lightbox-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div ref={pic} className="lightbox-pic">
          <Image
            src={src}
            alt={alt}
            fill
            draggable={false}
            className="vt-step object-contain"
            sizes="200vw"
            onLoad={(e) => {
              natural.current = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
            }}
          />
        </div>
      </div>
      <div className="lightbox-zoom" role="group" aria-label={t(UI.zoomReset)}>
        <button type="button" className="gallery-arrow" onClick={() => zoomBy(1 / 1.5)} disabled={!zoomed} aria-label={t(UI.zoomOut)}>−</button>
        <button type="button" className="lightbox-zoom-level num" onClick={reset} disabled={!zoomed} aria-label={t(UI.zoomReset)}>
          {Math.round(scale * 100)}%
        </button>
        <button type="button" className="gallery-arrow" onClick={() => zoomBy(1.5)} disabled={scale >= MAX_ZOOM} aria-label={t(UI.zoomIn)}>+</button>
      </div>
      {!zoomed && (
        <p className="lightbox-hint" aria-hidden>
          <span className="hint-mouse">{t(UI.zoomHintMouse)}</span>
          <span className="hint-touch">{t(UI.zoomHintTouch)}</span>
        </p>
      )}
    </>
  );
}
