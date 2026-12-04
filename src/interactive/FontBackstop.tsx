"use client";

import { useEffect } from "react";

// The full sliced Zev Hei webfont, as a backstop behind the site's own cut
// (zev-site.woff2, which holds every character the site used when it was
// built). Its CSS is ~220KB of unicode-range rules, so it is attached only
// once the page is idle instead of blocking the first paint; after that, a
// character the cut lacks (new text from the CMS) pulls in just its slice.
export default function FontBackstop() {
  useEffect(() => {
    const add = () => {
      if (document.querySelector("link[data-zev-backstop]")) return;
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = "/fonts/zev-hei/css/zevheitc_n.css";
      l.dataset.zevBackstop = "";
      document.head.appendChild(l);
    };
    const id = "requestIdleCallback" in window ? requestIdleCallback(add, { timeout: 4000 }) : setTimeout(add, 2500);
    return () => ("cancelIdleCallback" in window ? cancelIdleCallback(id as number) : clearTimeout(id as ReturnType<typeof setTimeout>));
  }, []);
  return null;
}
