"use client";

import { useEffect } from "react";

// Shrinks photos picked in the admin before Keystatic reads them.
//
// Keystatic commits every upload to GitHub inside one GraphQL request, and a
// request that is too big is turned away (it shows up as a CORS / "failed to
// fetch" error). The site resizes images when it serves them anyway, so the
// originals never need to be camera-sized.
//
// Keystatic's picker is a hidden <input type=file> whose `onchange` reads the
// file. A capture listener on the document sees the change first: it holds
// the event back, swaps in a smaller file, then lets a fresh change through.

const MAX_SIDE = 2400; // px, long side
const QUALITY = 0.85;
const LEAVE_UNDER = 400 * 1024; // already small and not oversized: keep as is
const SHRINKABLE = new Set(["image/jpeg", "image/png", "image/webp"]); // not GIF (animation) or SVG

const passed = new WeakSet<Event>();

async function shrink(file: File): Promise<File> {
  if (!SHRINKABLE.has(file.type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < LEAVE_UNDER) {
    bitmap.close();
    return file;
  }
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  // WebP keeps transparency and is smallest; a browser that cannot write it
  // gets JPEG for photos and PNG for anything that may be see-through.
  let blob = await canvas.convertToBlob({ type: "image/webp", quality: QUALITY });
  if (blob.type !== "image/webp") {
    blob = await canvas.convertToBlob(file.type === "image/jpeg" ? { type: "image/jpeg", quality: QUALITY } : { type: "image/png" });
  }
  if (blob.size >= file.size) return file;
  const ext = blob.type.split("/")[1].replace("jpeg", "jpg");
  const name = file.name.replace(/\.[^.]+$/, "") + "." + ext;
  console.info(`[admin] ${file.name}: ${Math.round(file.size / 1024)}KB → ${name}: ${Math.round(blob.size / 1024)}KB (${w}×${h})`);
  return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
}

export default function ImageCompressor() {
  useEffect(() => {
    const onChange = (e: Event) => {
      const input = e.target;
      if (passed.has(e) || !(input instanceof HTMLInputElement) || input.type !== "file") return;
      const files = [...(input.files ?? [])];
      if (!files.some((f) => SHRINKABLE.has(f.type))) return;
      e.stopImmediatePropagation();
      // whatever goes wrong while shrinking, the original file still goes through
      const safe = (f: File) =>
        shrink(f).catch((err) => {
          console.warn("[admin] could not shrink", f.name, err);
          return f;
        });
      void Promise.all(files.map(safe)).then((out) => {
        const dt = new DataTransfer();
        out.forEach((f) => dt.items.add(f));
        input.files = dt.files;
        const again = new Event("change", { bubbles: true });
        passed.add(again);
        input.dispatchEvent(again);
      });
    };
    document.addEventListener("change", onChange, true);
    return () => document.removeEventListener("change", onChange, true);
  }, []);
  return null;
}
