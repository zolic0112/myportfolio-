#!/usr/bin/env python3
"""Build the site's own cut of Zev Hei TC (宙黑體, variant N).

A Chinese webfont is heavy: the full font is split into ~150 slices of
~100KB, and a page of Chinese text touches a dozen or more of them (about
1.7MB on the home page). This site only ever shows a few hundred distinct
characters, so it ships one file holding exactly those, with the axes it
does not use pinned:

  wdth 100 and IDSP 0 (fixed), wght limited to 200-600 (the weights in use)

The sliced webfont in public/fonts/zev-hei stays as the second font in the
stack: a character added later (say, through the CMS) that this cut lacks
is fetched from there automatically, slice by slice.

Run it again after adding a lot of new text:

  pip install fonttools brotli
  python3 scripts/build-site-font.py /path/to/ZevHeiTC-N-VF.otf

The source font is the variable OTF from https://github.com/chiron-fonts/zev-hei-tc
(VAR_OTF/ZevHeiTC-N-VF.otf, SIL OFL 1.1). Output:
public/fonts/zev-hei/zev-site.woff2
"""

import pathlib
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "fonts" / "zev-hei" / "zev-site.woff2"

# where the site's text lives: content, UI strings, popups, everything in src
SOURCES = [ROOT / "content", ROOT / "src"]
EXTS = {".yaml", ".yml", ".mdoc", ".md", ".json", ".ts", ".tsx", ".css"}


def site_text() -> str:
    chunks = []
    for base in SOURCES:
        for f in base.rglob("*"):
            if f.suffix in EXTS and f.is_file():
                chunks.append(f.read_text(encoding="utf-8", errors="ignore"))
    text = "".join(chunks)
    # keep the characters people read; drop emoji and control characters,
    # which the font doesn't cover anyway
    chars = set(re.sub(r"[\x00-\x1f\x7f]", "", text))
    # plus all of printable ASCII, Latin-1 and the common punctuation block,
    # so any Latin text typed later is covered without a fallback
    for lo, hi in [(0x20, 0x7E), (0xA0, 0x17F), (0x2010, 0x2044), (0x3000, 0x303F), (0xFF01, 0xFF5E)]:
        chars.update(chr(c) for c in range(lo, hi + 1))
    return "".join(sorted(chars))


def main(src: str) -> None:
    text = site_text()
    font = TTFont(src)
    font = instancer.instantiateVariableFont(font, {"wdth": 100, "IDSP": 0, "wght": (200, 600)})
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga", "calt", "ccmp", "locl", "palt", "halt"]
    opts.hinting = False
    opts.desubroutinize = True
    opts.notdef_outline = True
    opts.name_IDs = ["*"]
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    font.flavor = "woff2"
    font.save(OUT)
    cmap = font.getBestCmap()
    cjk = sum(1 for c in cmap if 0x3400 <= c <= 0x9FFF or 0x3040 <= c <= 0x30FF)
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size / 1024:.0f}KB, {len(cmap)} characters ({cjk} CJK/kana)")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
