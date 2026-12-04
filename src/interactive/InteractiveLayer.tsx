"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Ambient from "./Ambient";
import { CageBack, CageFront } from "./Cage";
import GameOverlay from "./GameOverlay";
import type { Sponsor } from "./PremiumModal";
import SpaceDog from "./SpaceDog";
import { useInteractive } from "./store";

// The brain rot side's code (popups and their four-language copy, the
// premium window, confetti and effects, the hatch) is a separate download.
// Most visits stay on the cool side and never need it, so it is not part of
// the first load: it is fetched once the page is idle, which is still well
// before anyone gets the cage open, or straight away if the dog is let out.
const Popups = dynamic(() => import("./Popups"), { ssr: false });
const PremiumModal = dynamic(() => import("./PremiumModal"), { ssr: false });
const FxLayer = dynamic(() => import("./FxLayer"), { ssr: false });
const Hatch = dynamic(() => import("./Hatch"), { ssr: false });

// Mounted once in the site layout, so the dog, cage and popups persist across
// page navigations instead of remounting.
export default function InteractiveLayer({
  links,
  reels,
  memes,
  sponsor,
}: {
  links: string[];
  /** Hand-curated short video URLs for the Reels popup. */
  reels: string[];
  /** Meme images for the meme popup. */
  memes: string[];
  sponsor: Sponsor;
}) {
  const hydrate = useInteractive((s) => s.hydrate);
  useEffect(hydrate, [hydrate]);
  const phase = useInteractive((s) => s.phase);
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const go = () => setIdle(true);
    const id = "requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 2000);
    return () => ("cancelIdleCallback" in window ? cancelIdleCallback(id as number) : clearTimeout(id as ReturnType<typeof setTimeout>));
  }, []);
  const rot = idle || phase !== "caged";
  return (
    <>
      <Ambient />
      {rot && <Popups links={links} reels={reels} memes={memes} />}
      {rot && <PremiumModal sponsor={sponsor} />}
      <GameOverlay />
      <CageBack />
      <SpaceDog />
      {rot && <FxLayer />}
      <CageFront />
      {rot && <Hatch />}
    </>
  );
}
