"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { subscribe, prefersReducedMotion, LERP } from "./parallaxTicker";
import { coverAspect } from "./projects";
import { onSiteOpen } from "./siteLoaded";

// Zoom that creates the drift head-room (9% each side). It spends the cover's
// resolution, which `coverSizes` makes up for by asking for a bigger file.
const SCALE = 1.18;
const HEADROOM = (SCALE - 1) / 2;
// The covers' optimised quality (allowed in next.config.ts): Next's default 75
// left them visibly soft.
const COVER_QUALITY = 90;

/** The frame the image fills, in design px on a canvas `canvas` px wide. */
export type ImageFrame = { width: number; height: number; canvas: number };

/**
 * The image's `sizes`: how wide it's actually drawn, not just its frame. It
 * covers the frame (so a cover wider than the frame's shape overflows its
 * sides) and is zoomed by SCALE for the drift, so a portrait card showing a
 * landscape cover needs a file well over the card's width to stay sharp.
 */
function coverSizes(src: string, { width, height, canvas }: ImageFrame) {
  const drawn = Math.max(width, height * coverAspect(src)) * SCALE;
  return `${Math.ceil((drawn / canvas) * 100)}vw`;
}

type ParallaxImageProps = {
  src: string;
  alt: string;
  frame: ImageFrame;
  objectPosition?: string;
  /** How much of the zoom's head-room the drift uses, 0–1 (1 = edge to edge). */
  travel?: number;
  /** Zooms in on hover; off for a work-in-progress card, which links nowhere. */
  zoom?: boolean;
  /**
   * In the first screen (the cards right under the hero): fetched first, and
   * the loading screen waits for it (SiteLoader).
   */
  lead?: boolean;
  /**
   * Further down the page: not fetched until the page has opened (the loading
   * screen lifting), so it doesn't compete with the first screen's.
   */
  later?: boolean;
};

/**
 * Image that gently drifts inside its (overflow-hidden) frame as the page
 * scrolls, easing toward its target so it keeps moving briefly after the scroll
 * stops — the Studio X feel. Disabled when the user prefers reduced motion.
 *
 * The parallax translate + head-room scale live on the wrapper (driven by JS),
 * while the hover zoom is a CSS transition on the inner image — two separate
 * transforms so the hover eases smoothly without the JS clobbering it.
 */
export default function ParallaxImage({
  src,
  alt,
  frame,
  objectPosition = "center",
  travel = 0.9,
  zoom = true,
  lead = false,
  later = false,
}: ParallaxImageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(!later);
  useEffect(() => (later ? onSiteOpen(() => setOpen(true)) : undefined), [later]);

  useEffect(() => {
    const wrap = ref.current;
    const frame = wrap?.parentElement;
    if (!wrap || !frame) return;
    if (prefersReducedMotion()) return;

    let current = 0;
    const step = () => {
      if (!frame.getClientRects().length) return; // in the hidden layout
      const rect = frame.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      if (rect.bottom < -vh || rect.top > vh * 2) return;
      const center = rect.top + rect.height / 2;
      const target = Math.max(
        -1,
        Math.min(1, (center - vh / 2) / (vh / 2 + rect.height / 2)),
      );
      current += (target - current) * LERP;
      const shift = current * rect.height * HEADROOM * travel;
      wrap.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0) scale(${SCALE})`;
    };

    return subscribe(step);
  }, [travel]);

  return (
    <div
      ref={ref}
      className="absolute inset-0 will-change-transform"
      style={{ transform: `scale(${SCALE})` }}
    >
      {open && (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={coverSizes(src, frame)}
        quality={COVER_QUALITY}
        // (Still lazy: all three layouts are in the page and two are hidden,
        // and an eager image would download in those too. In view, a lazy one
        // loads straight away anyway.)
        fetchPriority={lead ? "high" : undefined}
        data-lead-image={lead ? "" : undefined}
        className={zoom ? "object-cover transition-transform duration-(--dur-ui) ease-(--ease-ui) group-hover:scale-[1.06]" : "object-cover"}
        style={{ objectPosition }}
      />
      )}
    </div>
  );
}
