import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createReader } from "@keystatic/core/reader";
import config from "../../keystatic.config";
import { withFallback, type L } from "./i18n";

export const reader = createReader(process.cwd(), config);

export async function getProfile() {
  const profile = await reader.singletons.profile.read();
  return {
    name: profile?.name || "你的名字",
    title: withFallback(profile?.title ?? "", pick(profile?.i18n, "title")),
    tagline: withFallback(profile?.tagline ?? "", pick(profile?.i18n, "tagline")),
    email: profile?.email ?? "",
    links: profile?.links ?? [],
    sponsor: { intl: profile?.sponsorUrl ?? null, tw: profile?.sponsorUrlTw ?? null },
  };
}

type Tr = Record<string, unknown>;
/** Pull one field out of the per-language translation objects. */
export function pick(i18n: { en: Tr; ja: Tr; es: Tr } | undefined, key: string) {
  const g = (t?: Tr) => (typeof t?.[key] === "string" ? (t[key] as string) : "");
  return { en: g(i18n?.en), ja: g(i18n?.ja), es: g(i18n?.es) };
}

// A picture's identity is its bytes, not its path: the same image uploaded
// as the cover and again into the gallery is saved as two files.
const fingerprints = new Map<string, string>();
function fingerprint(src: string) {
  let f = fingerprints.get(src);
  if (f === undefined) {
    try {
      f = crypto.createHash("sha1").update(fs.readFileSync(path.join(process.cwd(), "public", src))).digest("hex");
    } catch {
      f = src; // not a local file (or missing): fall back to the path
    }
    fingerprints.set(src, f);
  }
  return f;
}

/**
 * A work's cover and gallery as shown. The cover may be left empty in the
 * CMS: the first gallery picture is used (reorder the gallery to change it).
 * Gallery pictures identical to the cover, or to each other, appear once.
 */
export function workPictures(cover: string | null | undefined, gallery: readonly (string | null | undefined)[]) {
  const all = gallery.filter((g): g is string => Boolean(g));
  const seen = new Set<string>();
  if (cover) seen.add(fingerprint(cover));
  const unique = all.filter((g) => {
    const f = fingerprint(g);
    if (seen.has(f)) return false;
    seen.add(f);
    return true;
  });
  return { cover: cover || all[0] || null, gallery: unique };
}

export type Category = "game" | "interactive" | "video" | "graphic";

// Plain, serialisable shape shared by the home page cards, the filter grid
// (a client component) and the "other works" rail.
export type WorkCard = {
  slug: string;
  title: L;
  summary: L;
  category: Category;
  year: number | null;
  role: L;
  cover: string | null;
  tags: string[];
  featured: boolean;
  rotOnly: boolean;
  playable: boolean;
  hasVideo: boolean;
};

export async function getWorks(): Promise<WorkCard[]> {
  const works = await reader.collections.works.all();
  return works
    .sort((a, b) => (a.entry.order ?? 0) - (b.entry.order ?? 0))
    .map(({ slug, entry }) => ({
      slug,
      title: withFallback(entry.title, pick(entry.i18n, "title")),
      summary: withFallback(entry.summary, pick(entry.i18n, "summary")),
      category: entry.category,
      year: entry.year ?? null,
      role: withFallback(entry.role, pick(entry.i18n, "role")),
      cover: workPictures(entry.cover, entry.gallery).cover,
      tags: [...entry.tags],
      featured: entry.featured,
      rotOnly: entry.rotOnly,
      playable: entry.embed.discriminant !== "none",
      hasVideo: Boolean(entry.video),
    }));
}

/** Hand-curated brain rot material: shorts for the Reels popup, images for the meme popup. */
/**
 * Any GIPHY link → the GIF itself (animated WebP, smaller than .gif).
 * Accepts page links (giphy.com/gifs/some-title-ID), short links
 * (gph.is is not resolvable offline, so not supported), and media links
 * (media*.giphy.com/media/[v1.xxx/]ID/giphy.gif, i.giphy.com/ID.gif).
 */
export function giphyMedia(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)giphy\.com$/.test(u.hostname)) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  if (u.hostname === "i.giphy.com") id = parts[0]?.replace(/\.\w+$/, "");
  else if (parts[0] === "media") id = parts.slice(1).find((p) => !p.startsWith("v1."));
  else if (["gifs", "stickers", "embed"].includes(parts[0] ?? "")) id = parts[1]?.split("-").pop();
  return id && /^[A-Za-z0-9]{5,40}$/.test(id) ? `https://i.giphy.com/${id}.webp` : null;
}

export async function getJunk() {
  const r = await reader.singletons.reels.read();
  const keep = (xs?: readonly (string | null)[]) => (xs ?? []).filter((u): u is string => Boolean(u));
  const gifs = keep(r?.gifs).map(giphyMedia).filter((u): u is string => Boolean(u));
  return { reels: keep(r?.videos), memes: [...keep(r?.memes), ...gifs] };
}
