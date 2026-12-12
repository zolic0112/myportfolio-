"use client";

import { useEffect } from "react";

// iOS Safari ignores user-scalable=no in the viewport tag, so a two-finger
// pinch would still zoom the whole page and fight the site's own gestures
// (dragging the dog, the picture viewer). Cancelling Safari's gesture events
// and multi-touch moves stops the page zoom; pointer events still arrive, so
// the picture viewer's own pinch keeps working.
export default function NoPageZoom() {
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const pinch = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const opts = { passive: false } as const;
    document.addEventListener("gesturestart", stop, opts);
    document.addEventListener("gesturechange", stop, opts);
    document.addEventListener("touchmove", pinch, opts);
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
      document.removeEventListener("touchmove", pinch);
    };
  }, []);
  return null;
}
