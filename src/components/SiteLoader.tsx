"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./parallaxTicker";
import { markSiteLoaded, markSiteOpen } from "./siteLoaded";
import { drawHill } from "./hill";
import { whenGpuKnown } from "./softwareGpu";

// The count is only a picture of the load: it jumps ahead in a few random
// strides (the wheels rolling straight to each new figure, not through every
// number), and reaches 100 once what the first screen needs is in — the web
// fonts and the covers right under the hero (ParallaxImage's `lead`) — or at
// MAX_MS at the latest. Short of that it holds below HOLD_AT.
const STEP_MS = [170, 250]; // between strides, ms (random within)
const STRIDE = [18, 34]; // each stride, in percent (random within)
const HOLD_AT = 88; // as far as it goes before the first screen is ready
const MIN_MS = 700; // never at 100 sooner, however fast it loads (no flash)
const MAX_MS = 3500;
const OMEGA = 9; // the hairline's spring toward the count (rad/s)
// The exit: the blue draws back up into the top's centre as the footer's hill
// (hill.ts) run backwards, its light bands trailing over the page as it goes.
const LIFT_MS = 2600;
const CONTENT_MS = 1400; // the line and the count's slide up, within it
const RISE = 0.35; // how far above the top edge the hill ends, in screen heights
// The fill's leading edge fades into the dark track (like the Linha line's
// tip): the fade's length, as a fraction of the hairline. It opens up as the
// fill leaves the start and closes as it reaches the end, so 100% is solid.
const FILL_FADE = 0.12;
const FILL = "#e0e0e0";
const LAND_MS = 300; // beat on "100%" (long enough for the wheels to settle) before the curtain goes up

// The percentage is an odometer, like React Bits' Counter: one wheel of 0–9 per
// place, each rolling forward on its own spring to its new digit.
// Leading zeros stay hidden until the count reaches their place.
const PLACES = [100, 10, 1];
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const WHEEL_K = 160; // wheel spring stiffness
const WHEEL_C = 2 * 0.85 * Math.sqrt(WHEEL_K); // damping: just under critical, a soft landing

// Each wheel's window reaches WINDOW_BLEED above and below the digit's 1em line
// and fades out across that bleed (a mask, like the Counter's top/bottom
// gradients), so a digit rolling out softens instead of being cut at the edge.
// The resting digit's ink sits well inside the solid middle, so the fade only
// ever shows in motion. Digits are spaced DIGIT_SPACING apart on the wheel so
// the neighbours stay out of the taller window at rest.
const WINDOW_BLEED = 0.25; // em
const DIGIT_SPACING = 1.5; // em
// Each window is as wide as the digit it shows (the serif's "1" is far narrower
// than its "0"), easing between widths as the wheel rolls — so "100%" sets with
// natural spacing instead of each digit centred in a fixed "0"-wide slot. A
// small side bleed keeps a wide digit from being cut while its window narrows.
const SIDE_BLEED = 0.15; // em
const WIDTH_EASE = 0.25; // per-frame easing of a window's width
const FADE = `${((WINDOW_BLEED / (1 + 2 * WINDOW_BLEED)) * 100).toFixed(1)}%`;
// The fade is the loading screen's own blue laid over the window's top and
// bottom (over a solid blue that's the same as masking the digits out, and far
// cheaper to repaint every frame than a mask), the window clipped to its box.
// The curtain's blue is only solid while counting: by the time it lifts the
// wheels are at rest, clear of the fades, and the fades are taken off.
// (Put in as the count starts, and not at all without a graphics chip, where
// they're costly to draw the first time: softwareGpu.)
const WINDOW_FADE = (to: "top" | "bottom"): React.CSSProperties => ({
  position: "absolute",
  insetInline: 0,
  [to]: 0,
  height: FADE,
  background: `linear-gradient(to ${to === "top" ? "bottom" : "top"}, var(--color-ink), transparent)`,
  pointerEvents: "none",
});

// Where digit `n` sits on a wheel at position `pos`, in em: 0 is centred in the
// window, neighbours stack above/below, wrapping 9→0.
const wheelOffset = (n: number, pos: number) => {
  const offset = (10 + n - (pos % 10)) % 10;
  return (offset > 5 ? offset - 10 : offset) * DIGIT_SPACING;
};

/**
 * Full-screen blue loading screen: a full-width hairline that fills left→right
 * and a big serif percentage bottom-right. Rendered on the server so it covers
 * the page from the first paint. While it's up (`data-state="loading"`), the
 * site's CSS entrance animations are paused (see globals.css), so they play as
 * the curtain rises rather than underneath it.
 */
export default function SiteLoader() {
  const rootRef = useRef<HTMLDivElement>(null);
  const hillRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLParagraphElement>(null);
  const [gone, setGone] = useState(false);
  const [fades, setFades] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const fill = fillRef.current;
    const pctEl = pctRef.current;
    if (!root || !fill || !pctEl) return;

    // Already shown this visit: CSS keeps it hidden, and there's nothing to run.
    if ("siteLoaded" in document.documentElement.dataset) return;

    const body = document.body;
    const prevOverflow = body.style.overflow;
    let raf = 0;
    let removeTimer = 0;

    const done = () => {
      markSiteLoaded();
      setGone(true);
    };
    const lift = () => {
      root.dataset.state = "lifting";
      markSiteOpen();
      root.querySelectorAll<HTMLElement>("[data-fade]").forEach((f) => (f.style.display = "none"));
      body.style.overflow = prevOverflow;
      const hill = hillRef.current;
      const hctx = hill?.getContext("2d");
      const content = contentRef.current;
      if (!hill || !hctx || !content) {
        removeTimer = window.setTimeout(done, 50);
        return;
      }
      // From the plain blue block (the hill at 1, drawn first so there's no
      // flash) back to nothing. As it shrinks it also rises past the top edge,
      // so it leaves through it instead of ending on a blob at the top.
      const W = root.clientWidth;
      const H = root.clientHeight;
      const frame = (p: number) => drawHill(hill, hctx, p, W, H, (1 - p) ** 2 * RISE * H);
      frame(1);
      root.style.background = "transparent";
      const t0 = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / LIFT_MS);
        // Eased in and out: it lets go gently, and settles into the top. The
        // footer's curve mirrored (the hill barely changes near full, so it's
        // hurried through there).
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        frame(Math.pow(1 - e, 1.4));
        // The line and the count slide up and off as before, as a curtain
        // would (an ease-in-out over the first CONTENT_MS).
        const c = Math.min(1, (now - t0) / CONTENT_MS);
        const ce = c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
        content.style.transform = `translateY(${(-100 * ce).toFixed(3)}%)`;
        if (t < 1) raf = requestAnimationFrame(step);
        else done();
      };
      raf = requestAnimationFrame(step);
    };

    if (prefersReducedMotion()) {
      // No count, no curtain (the screen is hidden via CSS under reduced motion).
      done();
      return;
    }

    body.style.overflow = "hidden";
    // (The wheels don't move in the count's first moments, so the fades are
    // in before they're needed even when the answer takes a few frames.)
    const forgetGpu = whenGpuKnown((soft) => !soft && setFades(true));

    // What the first screen needs: the web fonts, and the covers right under
    // the hero in the layout that's showing — or, opening on a case, its
    // first image (a failed one counts as in).
    let ready = false;
    const leads = Array.from(document.querySelectorAll<HTMLImageElement>("img[data-lead-image]")).filter(
      (img) => img.getClientRects().length > 0,
    );
    const loaded = (img: HTMLImageElement) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((done) => {
            img.addEventListener("load", () => done(), { once: true });
            img.addEventListener("error", () => done(), { once: true });
          });
    Promise.all([document.fonts?.ready ?? Promise.resolve(), ...leads.map(loaded)]).then(() => {
      ready = true;
    });
    const rand = ([lo, hi]: number[]) => lo + Math.random() * (hi - lo);

    const wheels = PLACES.map((place) => {
      const el = pctEl.querySelector<HTMLElement>(`[data-place="${place}"]`)!;
      // `to`: where it's rolling, counted forward (its digit is to % 10).
      return { place, el, digits: Array.from(el.querySelectorAll<HTMLElement>("[data-digit]")), x: 0, v: 0, to: 0, width: 0 };
    });

    // Each digit's advance width (em), measured in the real font; re-measured
    // once the web fonts are in, since the fallback's figures differ.
    const measureDigits = () => {
      const probe = document.createElement("span");
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap";
      pctEl.appendChild(probe);
      const fs = parseFloat(getComputedStyle(pctEl).fontSize);
      const widths = DIGITS.map((n) => {
        probe.textContent = String(n);
        return probe.getBoundingClientRect().width / fs;
      });
      probe.remove();
      return widths;
    };
    let digitWidths = measureDigits();
    document.fonts?.ready.then(() => {
      digitWidths = measureDigits();
    });
    // The width a wheel's window should have right now: the shown digit's, or a
    // blend of the two passing through while it rolls; nothing while hidden.
    const windowWidth = (w: (typeof wheels)[number]) => {
      if (w.place !== 1 && shown < w.place) return 0;
      const base = Math.floor(w.x);
      const d0 = ((base % 10) + 10) % 10;
      return digitWidths[d0] + (digitWidths[(d0 + 1) % 10] - digitWidths[d0]) * (w.x - base);
    };

    const start = performance.now();
    let last = start;
    let x = 0; // the hairline's position (percent), on a spring toward `shown`
    let v = 0; // its velocity
    let shown = 0; // the count
    let nextStep = start + rand(STEP_MS) * 0.6;
    let landed = false;

    // The count's next stride, each wheel rolling forward to its new digit.
    const stride = (now: number) => {
      const open = (ready && now - start >= MIN_MS) || now - start >= MAX_MS;
      const cap = open ? 100 : HOLD_AT;
      // Ready and well on: the last stride goes straight to 100.
      const next = open && shown >= 50 ? 100 : Math.min(cap, Math.round(shown + rand(STRIDE)));
      if (next <= shown) return;
      for (const w of wheels) {
        const from = Math.floor(shown / w.place) % 10;
        const to = Math.floor(next / w.place) % 10;
        w.to += (to - from + 10) % 10;
      }
      shown = next;
    };

    const render = (settle = false) => {
      // A full-width fill slid in from the left (not scaled, so its fading tip
      // keeps its length), clipped by the track.
      const p = Math.min(1, Math.max(0, x / 100));
      const fade = Math.max(0, Math.min(FILL_FADE, p, 1 - p));
      fill.style.transform = `translateX(${((p - 1) * 100).toFixed(3)}%)`;
      fill.style.backgroundImage = `linear-gradient(to right, ${FILL} ${((1 - fade) * 100).toFixed(2)}%, rgb(224 224 224 / 0) 100%)`;
      for (const w of wheels) {
        w.el.style.opacity = w.place === 1 || shown >= w.place ? "1" : "0";
        const target = windowWidth(w);
        w.width = settle ? target : w.width + (target - w.width) * WIDTH_EASE;
        w.el.style.width = `${(w.width + 2 * SIDE_BLEED).toFixed(4)}em`;
        w.digits.forEach((d, n) => {
          d.style.transform = `translateY(${wheelOffset(n, w.x).toFixed(4)}em)`;
        });
      }
    };

    const tick = (now: number) => {
      if (!landed && now >= nextStep) {
        stride(now);
        nextStep = now + rand(STEP_MS);
      }

      // Integrate in small sub-steps (stable even when frames arrive late, e.g.
      // in a background tab — it simply catches up).
      let dt = Math.min((now - last) / 1000, 1);
      last = now;
      while (dt > 0) {
        const h = Math.min(dt, 1 / 120);
        v += (OMEGA * OMEGA * (shown - x) - 2 * OMEGA * v) * h;
        x += v * h;
        for (const w of wheels) {
          w.v += (WHEEL_K * (w.to - w.x) - WHEEL_C * w.v) * h;
          w.x += w.v * h;
        }
        dt -= h;
      }

      // At 100, the bar all but full and the wheels set on "100": a beat, then up.
      if (!landed && shown === 100 && x >= 97 && wheels.every((w) => Math.abs(w.to - w.x) < 0.02)) {
        landed = true;
        x = 100;
        removeTimer = window.setTimeout(lift, LAND_MS);
      }

      // Once landed, keep rolling until every wheel has settled on its digit.
      const settled = wheels.every((w) => Math.abs(w.to - w.x) < 0.001 && Math.abs(w.v) < 0.01);
      if (landed && settled) {
        for (const w of wheels) w.x = w.to;
        render(true);
        return;
      }
      render();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      forgetGpu();
      cancelAnimationFrame(raf);
      window.clearTimeout(removeTimer);
      body.style.overflow = prevOverflow;
    };
  }, []);

  if (gone) return null;

  return (
    <div
      ref={rootRef}
      data-state="loading"
      data-cursor-dark
      aria-hidden
      // Desktop: the hairline and the count sit at the bottom, the count
      // right-aligned under the line. Mobile: the hairline is centred on the
      // screen and the (bigger) count hangs below it on the right.
      className="site-loader bg-ink"
    >
      <canvas ref={hillRef} className="absolute inset-0 h-full w-full" />
      <div
        ref={contentRef}
        className="absolute inset-0 flex flex-col justify-center landscape-tablet:justify-end landscape-tablet:gap-[max(24px,3.6vw)] landscape-tablet:pb-[max(20px,3.5vw)]"
      >
      {/* Without JS the curtain could never lift, so drop it and let the CSS
          entrances run as usual. */}
      <noscript
        dangerouslySetInnerHTML={{
          __html:
            "<style>.site-loader{display:none!important}.split-word,.rise{animation-play-state:running!important}</style>",
        }}
      />

      {/* Progress hairline: dark track, off-white fill coming in from the
          left, its tip fading into the track */}
      {/* (The track is a translucent black, so on the blue it reads as a quiet
          darker blue rather than a near-black line.) */}
      <div className="relative h-px w-full overflow-hidden" style={{ backgroundColor: "rgb(0 0 0 / 0.3)" }}>
        <div ref={fillRef} className="absolute inset-0" style={{ transform: "translateX(-100%)" }} />
      </div>

      {/* On mobile the count is taken out of the flow (so the hairline alone
          is what's centred) and hung 32px below it. */}
      <p
        ref={pctRef}
        className="absolute right-5 top-[calc(50%+32px)] font-serif text-[88px] leading-none [text-box-edge:cap_alphabetic] [text-box-trim:trim-both] landscape-tablet:static landscape-tablet:self-end landscape-tablet:pr-[max(20px,3.5vw)] landscape-tablet:text-[max(48px,6.4vw)]"
        style={{ color: "#e0e0e0" }}
      >
        {/* One clipped window per place (fading at top and bottom); the hidden "0" gives it the width
            and baseline of a digit, and the wheel's digits slide inside it.
            The window's bleed is padding cancelled by negative margin, so the
            line box — and the number's position — stay exactly as before. */}
        {PLACES.map((place) => (
          <span
            key={place}
            data-place={place}
            className="relative inline-block transition-opacity duration-(--dur-hover) ease-(--ease-fade)"
            style={{
              opacity: place === 1 ? 1 : 0,
              paddingBlock: `${WINDOW_BLEED}em`,
              marginBlock: `-${WINDOW_BLEED}em`,
              paddingInline: `${SIDE_BLEED}em`,
              marginInline: `-${SIDE_BLEED}em`,
              clipPath: "inset(0)",
            }}
          >
            <span className="invisible">0</span>
            {DIGITS.map((n) => (
              <span
                key={n}
                data-digit
                className="absolute inset-x-0 text-center"
                style={{ top: `${WINDOW_BLEED}em`, transform: `translateY(${wheelOffset(n, 0)}em)` }}
              >
                {n}
              </span>
            ))}
            {fades && <span data-fade style={WINDOW_FADE("top")} />}
            {fades && <span data-fade style={WINDOW_FADE("bottom")} />}
          </span>
        ))}
        %
      </p>
      </div>
    </div>
  );
}
