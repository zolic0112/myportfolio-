"use client";

import { HTML_LANG, LANG_KEY, LANG_LABEL, LANGS, type Lang } from "@/lib/i18n";

// Manual language switch. The pressed state is styled from <html data-lang>
// in CSS, so this needs no React state and never mismatches on hydration.
// Switching is a crossfade of the text itself (see "lang-anim" in CSS), not
// a page-wide view transition: a document view transition halts rendering of
// the whole page while it captures, which froze the sky, the dog and the
// cage for a beat on every switch. Layout doesn't move (stacked lines keep
// their height), so only the words need to change softly.
let animTimer: ReturnType<typeof setTimeout> | undefined;
function setLang(l: Lang) {
  const root = document.documentElement;
  if (root.getAttribute("data-lang") === l) return;
  root.classList.add("lang-anim");
  clearTimeout(animTimer);
  animTimer = setTimeout(() => root.classList.remove("lang-anim"), 450);
  applyLang(l);
}

function applyLang(l: Lang) {
  document.documentElement.setAttribute("data-lang", l);
  document.documentElement.setAttribute("lang", HTML_LANG[l]);
  try {
    localStorage.setItem(LANG_KEY, l);
  } catch {}
}

export default function LangSwitch() {
  return (
    <div className="lang-switch" role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button key={l} data-set={l} onClick={() => setLang(l)} lang={HTML_LANG[l]}>
          {LANG_LABEL[l]}
        </button>
      ))}
    </div>
  );
}
