"use client";

import { useEffect, useState } from "react";
import { whenGpuKnown } from "./softwareGpu";

/**
 * After React Bits' Gradual Blur: a band along the top of the screen, under
 * the header, where the page blurs progressively — clear at its bottom edge,
 * strongest at the screen's top — so content scrolls out of view softly
 * behind the header instead of being cut by the screen's edge.
 *
 * A stack of backdrop-blur layers. Each one fades in over its own stretch of
 * the band (eased, overlapping the next) and then stays on all the way to the
 * top; since each blurs what the ones before it already blurred, the blur
 * builds up continuously toward the top, with no seam where one layer hands
 * over to the next (slices that fade out again left visible steps).
 *
 * Always on, over the whole page, footer included — but put in only once the
 * page runs, and never without a graphics chip (softwareGpu), where these
 * stacked backdrop blurs cost seconds a frame. Before that the band is
 * empty, which only shows if the page has already scrolled under it.
 */
const LAYERS = 8;
const BASE_BLUR = 0.3; // px, the first layer's blur
const MAX_BLUR = 0.3 * 1.45 ** 7; // the last's (~4.1px); each step up by the same ratio

const layer = (i: number, layers: number, spot?: string) => {
  // Layer i fades in across [start, start + span] of the band's height,
  // measured up from its bottom edge, on eased stops.
  const span = 100 / (layers - 1);
  const start = (i - 1) * span * 0.85;
  const p = (n: number) => `${Math.max(0, Math.min(100, n)).toFixed(2)}%`;
  const band = `linear-gradient(to top, transparent ${p(start)}, rgb(0 0 0 / 0.25) ${p(start + span * 0.3)}, rgb(0 0 0 / 0.75) ${p(start + span * 0.7)}, #000 ${p(start + span)})`;
  const blur = `blur(${(BASE_BLUR * (MAX_BLUR / BASE_BLUR) ** (i / (layers - 1))).toFixed(2)}px)`;
  // A spot: the band only where it overlaps the spot's own shape (each
  // layer's mask, not the box's: a mask on the box would leave its layers
  // nothing behind them to blur).
  const mask = spot ? `${band}, ${spot}` : band;
  const composite = spot ? { maskComposite: "intersect", WebkitMaskComposite: "source-in" } : {};
  return { maskImage: mask, WebkitMaskImage: mask, ...composite, backdropFilter: blur, WebkitBackdropFilter: blur };
};

/**
 * The band across the top of the screen by default; `className` places and
 * sizes it otherwise, and `spot` (a CSS mask image, e.g. a radial gradient)
 * narrows it to a patch — as under the case modal's ✕ on phones.
 */
export default function GradualBlur({
  className = "fixed inset-x-0 top-0 z-40 h-[128px] landscape-tablet:h-[176px]",
  spot,
  layers = LAYERS,
}: {
  className?: string;
  spot?: string;
  layers?: number;
}) {
  const [on, setOn] = useState(false);
  useEffect(() => whenGpuKnown((soft) => !soft && setOn(true)), []);
  return (
    <div aria-hidden className={`gradual-blur pointer-events-none ${className}`}>
      {on && Array.from({ length: layers }, (_, i) => <div key={i} className="absolute inset-0" style={layer(i, layers, spot)} />)}
    </div>
  );
}
