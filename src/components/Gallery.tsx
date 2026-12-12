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
  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, step]);
  // a horizontal swipe on the picture steps through
  const swipe = useRef<number | null>(null);
  if (!mounted) return null;
  return (
    <ModalDialog label={t(UI.image)} state={state} onClose={() => setOpen(() => null)} className="vt-backdrop grid place-items-center bg-black/85 p-4">
      <div
        data-state={state}
        className="vt-sheet relative h-[85vh] w-full max-w-5xl"
        onClick={() => setOpen(() => null)}
        onPointerDown={(e) => (swipe.current = e.clientX)}
        onPointerUp={(e) => {
          const dx = swipe.current === null ? 0 : e.clientX - swipe.current;
          swipe.current = null;
          if (Math.abs(dx) > 50) {
            e.stopPropagation();
            step(dx < 0 ? 1 : -1);
          }
        }}
      >
        <Image key={shownIdx} src={images[shownIdx]} alt={`${t(UI.image)} ${shownIdx + 1}`} fill className="vt-step object-contain" sizes="100vw" />
      </div>
      {n > 1 && (
        <>
          <button type="button" className="gallery-arrow lightbox-prev" onClick={() => step(-1)} aria-label={t(UI.prevImage)}>‹</button>
          <button type="button" className="gallery-arrow lightbox-next" onClick={() => step(1)} aria-label={t(UI.nextImage)}>›</button>
          <span className="lightbox-count num" aria-hidden>{shownIdx + 1} / {n}</span>
        </>
      )}
      <button type="button" className="gallery-arrow lightbox-close" onClick={() => setOpen(() => null)} aria-label={t(UI.close)}>×</button>
    </ModalDialog>
  );
}
