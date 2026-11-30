import fs from "node:fs";
import path from "node:path";

// Which slices of the self-hosted Zev Hei webfont a piece of text needs. The
// font's CSS splits it into ~150 unicode-range slices; the browser only finds
// out which ones a page needs after the CSS is parsed and the text laid out.
// Preloading the slices for the first screen's text lets them start
// downloading with the page itself, so the fallback font barely shows.

const CSS_DIR = "/fonts/zev-hei/css/";
const CSS_FILE = path.join(process.cwd(), "public", CSS_DIR, "zevheitc_n.css");

type Slice = { url: string; ranges: [number, number][] };
let slices: Slice[] | null = null;

function load(): Slice[] {
  if (slices) return slices;
  const css = fs.readFileSync(CSS_FILE, "utf8");
  slices = [];
  for (const face of css.split("@font-face").slice(1)) {
    const src = face.match(/url\('([^']+)'\)/)?.[1];
    const range = face.match(/unicode-range:([^;]+);/)?.[1];
    if (!src || !range) continue;
    const ranges = range.split(",").map((r) => {
      const [a, b] = r.trim().slice(2).split("-");
      return [parseInt(a, 16), parseInt(b ?? a, 16)] as [number, number];
    });
    slices.push({ url: new URL(src, `http://x${CSS_DIR}`).pathname, ranges });
  }
  return slices;
}

/** URLs of the slices that cover `text`, at most `max`, most-used first. */
export function fontSlicesFor(text: string, max = 10): string[] {
  const count = new Map<string, number>();
  for (const ch of new Set(text)) {
    const cp = ch.codePointAt(0)!;
    const s = load().find((x) => x.ranges.some(([a, b]) => cp >= a && cp <= b));
    if (s) count.set(s.url, (count.get(s.url) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([u]) => u);
}
