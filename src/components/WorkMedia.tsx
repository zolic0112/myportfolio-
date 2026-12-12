"use client";

import Image from "next/image";
import { useState, useSyncExternalStore } from "react";
import { games } from "@/games/registry";
import { useInteractive, useJunkOn } from "@/interactive/store";
import { T, UI, type L } from "@/lib/i18n";
import { placeholderHue } from "@/lib/labels";
import dynamic from "next/dynamic";
import Gallery from "./Gallery";
import EmbedFrame from "./EmbedFrame";

// brain rot only: the fake pre-roll ad, loaded when it is first shown
const AdGate = dynamic(() => import("./AdGate"), { ssr: false });

type Embed =
  | { discriminant: "none"; value: null }
  | { discriminant: "internal"; value: string }
  | { discriminant: "iframe"; value: string };

type Props = {
  slug: string;
  title: L;
  cover: string | null;
  video: string;
  gallery: string[];
  embed: Embed;
  mobilePlayable: boolean;
};

const subscribeNoop = () => () => {};
const subscribeResize = (cb: () => void) => {
  addEventListener("resize", cb);
  return () => removeEventListener("resize", cb);
};
const windowRatio = () => `${innerWidth} / ${innerHeight}`;
const isMobile = () => matchMedia("(pointer: coarse) and (max-width: 900px)").matches;

function videoSrc(url: string) {
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
  if (yt) return { kind: "iframe" as const, src: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0` };
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return { kind: "iframe" as const, src: `https://player.vimeo.com/video/${vm[1]}?autoplay=1` };
  return { kind: "file" as const, src: url };
}

// Media first, like a video watch page / game page. Playable things show a
// cover and only load on "▶". On brain rot a fake ad plays first.
export default function WorkMedia({ slug, title, cover, video, gallery, embed, mobilePlayable }: Props) {
  const junk = useJunkOn();
  const launchGame = useInteractive((s) => s.launchGame);
  const mobile = useSyncExternalStore(subscribeNoop, isMobile, () => false);
  const [started, setStarted] = useState(false);
  const [ad, setAd] = useState(false);

  const playable = embed.discriminant !== "none" && !(mobile && !mobilePlayable);
  const blockedOnMobile = embed.discriminant !== "none" && mobile && !mobilePlayable;
  const hasPlayer = playable || Boolean(video);
  // A web piece gets a frame shaped like this browser window, so it looks
  // like a small copy of itself at full screen (see EmbedFrame).
  const webPiece = playable && embed.discriminant === "iframe";
  const winRatio = useSyncExternalStore(subscribeResize, windowRatio, () => "");

  const go = () => {
    if (embed.discriminant === "internal" && playable && games[embed.value]) launchGame(embed.value);
    else setStarted(true);
  };
  const start = () => (junk ? setAd(true) : go());

  let stage: React.ReactNode;
  if (started && playable && embed.discriminant === "iframe") {
    stage = <EmbedFrame code={embed.value} title={title.en} />;
  } else if (started && video) {
    const v = videoSrc(video);
    stage =
      v.kind === "iframe" ? (
        <iframe src={v.src} title={title.en} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen className="absolute inset-0 h-full w-full" />
      ) : (
        <video src={v.src} controls autoPlay playsInline className="absolute inset-0 h-full w-full bg-black" />
      );
  } else {
    stage = (
      <>
        {cover || gallery[0] ? (
          // The whole picture, never cropped (posters are tall, screenshots
          // wide), over a blurred wash of itself that fills the frame.
          <>
            <div className="hero-wash" aria-hidden>
              <Image src={(cover || gallery[0])!} alt="" fill className="object-cover" sizes="64px" quality={40} />
            </div>
            <Image src={(cover || gallery[0])!} alt="" fill priority className="object-contain" sizes="(min-width: 1024px) 66vw, 100vw" />
          </>
        ) : (
          <div className="ph" style={{ "--h": placeholderHue(slug) } as React.CSSProperties}>
            <span><T v={title} /></span>
          </div>
        )}
        {hasPlayer && (
          <div className="absolute inset-0 z-[2] grid place-items-center">
            <button className="skin-btn" onClick={start}>
              <T v={playable ? UI.play : UI.watch} />
            </button>
          </div>
        )}
      </>
    );
  }

  // Nothing to play: the pictures are the work. The cover and gallery become
  // one viewer in the hero frame.
  const pictures = [...new Set([cover, ...gallery].filter((x): x is string => Boolean(x)))];
  if (!hasPlayer && pictures.length) {
    return (
      <div className="skin-panel overflow-hidden">
        <div className="skin-titlebar">
          <span className="t"><T v={title} /> — <T v={UI.mediaPlayer} /></span>
          <span className="win-btn" aria-hidden>_</span>
          <span className="win-btn" aria-hidden>□</span>
          <span className="win-btn" aria-hidden>×</span>
        </div>
        <div data-vt="work-hero" style={{ viewTransitionName: "work-hero" }}>
          <Gallery images={pictures} priority />
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="skin-panel overflow-hidden">
        <div className="skin-titlebar">
          <span className="t"><T v={title} /> — <T v={UI.mediaPlayer} /></span>
          <span className="win-btn" aria-hidden>_</span>
          <span className="win-btn" aria-hidden>□</span>
          <span className="win-btn" aria-hidden>×</span>
        </div>
        <div
          className={`skin-media relative ${webPiece ? "embed-stage" : "aspect-video"}`}
          data-vt="work-hero"
          style={{ viewTransitionName: "work-hero", ...(webPiece && winRatio ? { aspectRatio: winRatio } : null) }}
        >
          {stage}
          {ad && (
            <AdGate
              onDone={() => {
                setAd(false);
                go();
              }}
            />
          )}
        </div>
      </div>
      {blockedOnMobile && (
        <p className="text-sm text-muted">
          <T v={UI.noMobile} /> {video && <T v={UI.demoVideo} />}
        </p>
      )}
      {gallery.length > 0 && <Gallery images={gallery} />}
    </div>
  );
}
