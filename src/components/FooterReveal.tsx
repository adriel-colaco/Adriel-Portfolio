"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";
import { subscribe, prefersReducedMotion } from "./parallaxTicker";
import { QUOTE_START, QUOTE_SPAN } from "./ScrollQuote";
import { LINE_SPAN_FACTOR } from "./ScrollLine";
import SplitText from "./SplitText";
import ItalicI from "./ItalicI";
import { INTRO_DURATION, INTRO_EASE } from "./intro";
import { useEntrance } from "./Entrance";
import SocialIcons from "./SocialIcons";
import { drawHill, maskByHill } from "./hill";
import { EMAIL_URL, WHATSAPP_URL, externalProps } from "./contact";

// A short hold (in viewport heights) after the line's draw target completes,
// before the circle starts, so the line's own eased draw visibly settles at its
// end first — the fill then clearly follows it rather than overlapping.
const START_DELAY = 0.12;
// The hill (the blur profile) starts right as the line's done — never before:
// the line arrives at the footer's top, and the blue grows out of its tip. It
// still ends where it always did (the page's end), so it has the footer's whole
// way up from there.
// The fill must finish before the page can't scroll any further. The footer is
// the last, full-height block, so at the very bottom its top sits at y=0; we
// complete the animation while its top is still this fraction of a viewport
// above that, leaving room for the eased tail to settle before the scroll
// bottoms out — so the fill is complete by the time the page ends.
const END_MARGIN = 0.28;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

// The desktop mascot, a touch larger than its Figma frame (166×192) so it
// holds its own against the big "Let's talk?". (The mobile one follows its
// Figma frame, which already sizes it up — trimmed ~12% below Figma's 149px,
// as are "Let's talk?" (95→84) and the pills (105→92), to calm the footer.)
const MASCOT_SCALE = 1.2;

// On the "blur" entrance profile (the home, the case pages) the fill isn't a
// circle but the blue hill (hill.ts) hanging from the point the line ends (the
// top's centre). Only the background: the footer's pieces show only where it
// has come in behind them.
const HOLD = 0.84; // how far the hill gets at the end of the scroll (1: the plain blue block)

const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// The site's background grid (same strokes as DesktopCanvas, the middle one
// picking up again here after stopping at the Linha's portrait), capped by a
// stroke across the footer's top (Figma): so the footer continues that grid
// behind it, and the blue circle floods in over the grid instead of over blank
// canvas.
const FRAME = 1440;
const u = (px: number) => `${((px * 100) / FRAME).toFixed(4)}cqw`;
// The desktop mascot's size by the screen's height instead: what it would be
// on a 16:9 screen of that height. It caps the mascot on ultra-wides (where the
// width outgrows the height) and sizes it on landscape tablets, whose squarer
// screens leave the width-based size looking small (.footer-mascot,
// globals.css).
const byHeight = (px: number) => `${((px * 100 * 16) / (FRAME * 9)).toFixed(4)}vh`;
const GRID_LINES = [20, 365, 720, 1075, 1420];
const GRID_STROKE = 1.5;

// Mobile scale (360px design frame) + its grid strokes, mirroring MobileCanvas,
// so the footer continues the same grid on phones.
const FRAME_M = 360;
const um = (px: number) => `${((px * 100) / FRAME_M).toFixed(4)}cqw`;
const GRID_LINES_M = [10, 92.5, 180, 267.5, 350];

// Portrait-tablet scale (820px frame) + its grid strokes, mirroring TabletCanvas.
const FRAME_T = 820;
const ut = (px: number) => `${((px * 100) / FRAME_T).toFixed(4)}cqw`;
const GRID_LINES_T = [20, 410, 800];
// The tablet's mascot and "Let's talk?" a size up from the desktop's, to hold
// the tall screen: the title then spans most of the width.
const MASCOT_SCALE_T = 1.45;

/**
 * The full-bleed blue footer, revealed as a circle that swells out of the point
 * where the hand-drawn line ends (its top-centre) and floods the whole space.
 * It starts only once the line has finished drawing and finishes before the page
 * bottoms out — both anchored to the live quote/line/footer geometry, so it
 * holds at any viewport size. On pages without the line (the case pages) the
 * circle is driven by the footer itself instead: it starts as the footer's top
 * enters the screen. Same on the desktop and mobile canvases, each chaining to
 * its own Linha line. Falls back to a plain blue block under reduced motion.
 *
 * Behind the blue lives the site's 4-column grid on canvas, so before the circle
 * appears the footer reads as a continuation of the grid, and the circle grows
 * over it.
 */
export default function FooterReveal() {
  const ref = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLCanvasElement>(null);
  const soft = useEntrance() === "blur";

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const bell = bellRef.current;
    const ctx = bell?.getContext("2d");
    const maskCanvas = soft ? document.createElement("canvas") : null;

    // The hill at progress raw (0–1), only so far: at the end it still fades
    // out along the base. The hill's own shape is slow to show at first, so
    // the progress is pushed ahead early (exponent under 1) to have it
    // swelling all through the footer's way up, still growing at the end.
    const drawBell = (raw: number, W: number, H: number) => {
      if (!bell || !ctx) return;
      drawHill(bell, ctx, Math.pow(raw * HOLD, 0.8), W, H);
      if (!maskCanvas) return;
      // No hill yet: the pieces are simply hidden, without reading the
      // (empty) canvas back into an image, which is slow on some devices.
      if (raw <= 0) {
        el.style.maskImage = el.style.webkitMaskImage = "linear-gradient(transparent, transparent)";
        return;
      }
      maskByHill(el, bell, maskCanvas, parseFloat(bell.style.opacity || "1"));
    };

    // Hard-edged circle by default; the bell on the blur profile.
    const reveal = (p: number, W: number, H: number) => {
      if (!soft) {
        const r = Math.hypot(W / 2, H) * 1.05 * p;
        el.style.clipPath = p >= 0.999 ? "none" : `circle(${r.toFixed(1)}px at 50% 0%)`;
        return;
      }
      // Only the background comes in as the hill; the footer's pieces, in the
      // page's off-white, are there all along and show as it passes behind.
      // It never turns into a plain blue block: it stops short, its light
      // bands left along the footer's base and lower corners.
      el.style.background = "transparent";
      if (bell) {
        bell.style.visibility = "";
        // The whole drawing comes in from nothing over the first moments.
        bell.style.opacity = String(smooth(0, 0.12, p));
      }
      drawBell(p, W, H);
    };

    // On both canvases (each Linha section has its own quote and line; only
    // the one on screen counts). Under reduced motion the footer just shows.
    if (prefersReducedMotion()) {
      const r = el.getBoundingClientRect();
      reveal(1, r.width, r.height);
      if (!soft) return;
      // Its final shape, redrawn when the footer changes size.
      const ro = new ResizeObserver(() => {
        const b = el.getBoundingClientRect();
        reveal(1, b.width, b.height);
      });
      ro.observe(el);
      return () => ro.disconnect();
    }

    // Start hidden; the first tick sets the real size.
    {
      const r = el.getBoundingClientRect();
      reveal(0, r.width, r.height);
    }

    let cur = 0;
    let drawn = -1;
    let drawnW = 0;
    let drawnH = 0;
    const unsubscribe = subscribe(() => {
      // The visible canvas's quote and line (the other canvas's are display:none).
      const visible = (sel: string) =>
        Array.from(document.querySelectorAll<HTMLElement>(sel)).find((n) => n.getClientRects().length > 0);
      const quote = visible("[data-scroll-quote]");
      const line = visible("[data-scroll-line]");

      const rect = el.getBoundingClientRect();
      const W = rect.width;
      const H = rect.height;
      const vh = window.innerHeight || document.documentElement.clientHeight;

      // With the line: anchor the start to the exact moment it finishes,
      // converting that moment into the footer-top position it corresponds to
      // via the fixed layout gap between the quote and the footer
      // (scroll-independent). Without it: start as the footer's top edge comes
      // up over the bottom of the screen.
      let startTop = vh;
      if (quote && line) {
        const quoteTop = quote.getBoundingClientRect().top;
        const gap = rect.top - quoteTop; // footer-top minus quote-top: constant
        const span = line.getBoundingClientRect().height * LINE_SPAN_FACTOR;
        const footerTopAtLineDone =
          QUOTE_START * vh - QUOTE_SPAN * vh - span + gap;
        // The hill starts as the line's tip arrives (it grows out of it); the
        // circle waits a little longer, for the line to settle.
        startTop = footerTopAtLineDone - (soft ? 0 : START_DELAY) * vh;
      }

      // Progress runs from the start to a little before the bottom, both
      // expressed as footer-top positions, so it always completes in time.
      // The gradient takes its time: it only fills once the footer is all on screen.
      const endTop = (soft ? 0 : END_MARGIN) * vh;
      const denom = startTop - endTop;
      let target =
        denom > 0 ? clamp01((startTop - rect.top) / denom) : rect.top <= endTop ? 1 : 0;
      // The line eases after the scroll, so on a quick scroll it can still be
      // drawing when the scroll reaches its "done" point: hold the circle
      // until the line has really finished, then let it ease up to the scroll.
      const lineDrawn = line ? parseFloat(line.dataset.drawn ?? "1") : 1;
      // Eased off over the line's last stretch rather than cut to nothing
      // (a cut made the reveal blink out and pop back as the line wavered).
      // The hill holds until the tip has all but arrived: nothing of it may
      // show while the line is still on its way. Not once the line's end (the
      // footer's top) is well up the screen, though (for the hill: off it):
      // scrolled there quickly, the line may never finish.
      const lineBottom = line ? line.getBoundingClientRect().bottom : -Infinity;
      const lineGone = lineBottom < (soft ? 0 : vh * 0.5);
      if (!lineGone) target *= smooth(soft ? 0.985 : 0.85, 1, lineDrawn);

      latest = { target, W, H };
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(step);
      }
    });

    // The progress trails the scroll on its own clock (not the shared ticker,
    // which sleeps soon after the scroll stops): on the blur profile by over half a
    // second, so the hill is still swelling, slowly settling, after the
    // scroll has come to rest at the bottom of the page.
    const TAU = soft ? 0.6 : 0.2; // seconds to cover ~63% of the way to the scroll
    let latest = { target: 0, W: 0, H: 0 };
    let raf = 0;
    let last = 0;
    const step = (now: number) => {
      raf = 0;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
      last = now;
      const { target, W, H } = latest;
      cur += (target - cur) * (1 - Math.exp(-dt / TAU));
      if (Math.abs(target - cur) < 0.001) cur = target;

      // Only when it moved or the footer changed size.
      if (Math.abs(cur - drawn) >= 0.0005 || W !== drawnW || H !== drawnH) {
        drawn = cur;
        drawnW = W;
        drawnH = H;
        reveal(cur, W, H);
      }
      if (cur !== target) raf = requestAnimationFrame(step);
    };
    return () => {
      unsubscribe();
      cancelAnimationFrame(raf);
    };
  }, [soft]);

  return (
    <footer
      data-cursor-dark
      className={`relative w-full overflow-hidden ${soft ? "" : "bg-canvas"}`}
      style={{ height: "100dvh", containerType: "inline-size" }}
    >
      {/* Background grid: the site's 4 columns, continued behind the footer so
          the blue circle floods in over the grid rather than blank canvas.
          Desktop columns on wide screens, the mobile grid on phones. */}
      {GRID_LINES.map((x) => (
        <span
          key={x}
          aria-hidden
          className="absolute top-0 bottom-0 hidden bg-line landscape-tablet:block portrait-tablet:hidden"
          style={{ left: `calc(${u(x)} - ${GRID_STROKE / 2}px)`, width: `${GRID_STROKE}px` }}
        />
      ))}
      {GRID_LINES_T.map((x) => (
        <span
          key={`t-${x}`}
          aria-hidden
          className="absolute top-0 bottom-0 hidden bg-line portrait-tablet:block"
          style={{ left: `calc(${ut(x)} - ${GRID_STROKE / 2}px)`, width: `${GRID_STROKE}px` }}
        />
      ))}
      {GRID_LINES_M.map((x) => (
        <span
          key={`m-${x}`}
          aria-hidden
          className="absolute top-0 bottom-0 bg-line landscape-tablet:hidden"
          style={{ left: `calc(${um(x)} - ${GRID_STROKE / 2}px)`, width: `${GRID_STROKE}px` }}
        />
      ))}
      <span aria-hidden className="absolute inset-x-0 top-0 bg-line" style={{ height: `${GRID_STROKE}px` }} />

      {/* The bell's colour (blur profile), stretched from its small canvas. */}
      {soft && <canvas ref={bellRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />}

      {/* Blue fill, clipped to the growing circle — or, on the blur profile,
          transparent over the bell's canvas (its pieces fading in) until the
          bell is done. The footer content lives inside it. */}
      <div ref={ref} className="absolute inset-0 bg-ink">
        {/* Desktop layout */}
        <div className="hidden h-full landscape-tablet:block portrait-tablet:hidden">
          {/* Mascot pinned to the top of the section (as in Figma), its eyes
              tracking the cursor. */}
          <MascotFace
            className="footer-mascot absolute"
            style={
              {
                left: u(41),
                top: u(40),
                "--mascot-w": u(166.323 * MASCOT_SCALE),
                "--mascot-h": u(191.633 * MASCOT_SCALE),
                "--mascot-w-vh": byHeight(166.323 * MASCOT_SCALE),
                "--mascot-h-vh": byHeight(191.633 * MASCOT_SCALE),
              } as CSSProperties
            }
          />
          <FooterContent />
        </div>
        {/* Portrait-tablet layout */}
        <div className="hidden h-full portrait-tablet:block">
          <TabletFooterContent />
        </div>
        {/* Mobile layout */}
        <div className="h-full landscape-tablet:hidden">
          <MobileFooterContent />
        </div>
      </div>
    </footer>
  );
}

// Text/icon colour from the Figma footer (node 75:2) — a lighter off-white than
// the page canvas, so it reads cleanly on the blue.
// The page's off-white: before the blue comes in behind them the footer's
// pieces can't be told from the background, and the blue reveals them.
const FG = "#eaeaea";

// The credit after ©2026 on the footer's bottom row.
const CREDIT = "Designed in Figma | Vibe coded with Claude";

/**
 * The footer contents, reproducing the Figma frame (node 75:2, 1440×768):
 * "Let's talk?" and the two contact pills, then the ©2026
 * line and social row. Laid out as that 768-tall frame, pinned to the bottom of
 * the full-height blue so the bottom row always sits at the page's end, and
 * scaled in `cqw` like the rest of the canvas. (The mascot is anchored to the
 * top of the section separately.)
 */
// Entrance timings (seconds), staggered so the footer "builds" as it's
// revealed: heading first, then the pills, and finally the bottom
// row, all on the site's entrance rhythm (the --dur-enter / --ease-enter
// tokens). Each piece stays hidden until the footer is in view, then plays its
// move as a keyframe animation — `.fade-up` (a short rise with a fade) or
// `.draw` for the divider — rather than a transition, so an entrance profile
// (the home's) can swap the move in CSS like everywhere else.
type Entrance = { className: string; style: CSSProperties };

function entrance(inView: boolean, reduced: boolean) {
  return (delay: number, move: "fade-up" | "draw" = "fade-up"): Entrance => {
    if (reduced) return { className: "", style: {} };
    if (!inView) return { className: "opacity-0", style: {} };
    return {
      className: move,
      style: { animationDelay: `${delay}s`, animationDuration: INTRO_DURATION, animationTimingFunction: INTRO_EASE },
    };
  };
}

function FooterContent() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(false);

  // Play the entrance once the footer is comfortably on screen (it's revealed by
  // the circle as you scroll to it). Under reduced motion, show it straight away
  // with no animation.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      // Defer to the next frame so it isn't a synchronous setState in the effect
      // body; shows the footer with no animation.
      const id = requestAnimationFrame(() => {
        setReduced(true);
        setInView(true);
      });
      return () => cancelAnimationFrame(id);
    }
    const footer = el.closest("footer") ?? el;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.5 },
    );
    io.observe(footer);
    return () => io.disconnect();
  }, []);

  // The non-text pieces' entrances (none under reduced motion).
  const enter = entrance(inView, reduced);
  const socials = enter(0.7);

  return (
    <div ref={rootRef} className="absolute inset-x-0 bottom-0" style={{ height: u(768) }}>
      {/* "Let's talk?" + contact pills — one row, vertically centred so the
          title and the pills line up. The title uses `text-box-trim` so its box
          hugs the cap height (no half-leading space above/below the glyphs),
          matching Figma's "Vertical trim" option. */}
      <div
        className="absolute flex items-center justify-between"
        style={{ left: u(40), right: u(40), top: u(506), height: u(145) }}
      >
        <p
          className="whitespace-nowrap font-serif [text-box-edge:cap_alphabetic] [text-box-trim:trim-both]"
          style={{ fontSize: u(190), lineHeight: 1, color: FG }}
        >
          {/* Word-by-word rise, like the hero H1. Mounted on reveal so it plays
              when the footer scrolls in. */}
          {inView && (
            <SplitText text="Let's talk?" stagger={0.09} startDelay={0.05} />
          )}
        </p>

        <div
          className="flex items-center"
          style={{ width: u(670), height: u(145), gap: u(20) }}
        >
          <ContactPill href={EMAIL_URL} label="E-mail" enter={enter(0.32)}>
            <EmailIcon style={{ width: u(38.005), height: u(38.005) }} />
          </ContactPill>
          <ContactPill href={WHATSAPP_URL} label="WhatsApp" enter={enter(0.42)}>
            <WhatsAppIcon style={{ width: u(33.933), height: u(33.933) }} />
          </ContactPill>
        </div>
      </div>

      {/* ©2026 | credit */}
      <p
        className="absolute font-mono whitespace-nowrap"
        style={{ left: u(40), top: u(707), fontSize: u(14), lineHeight: 1.4, color: FG }}
      >
        {inView && <SplitText text={`©2026 | ${CREDIT}`} stagger={0.03} startDelay={0.7} />}
      </p>

      {/* Social row (Frame 427319153) */}
      <div className={`absolute ${socials.className}`} style={{ right: u(40), top: u(708), ...socials.style }}>
        <FooterSocials scale={iconScale(FRAME, 20)} />
      </div>
    </div>
  );
}

/**
 * Mobile footer: the same pieces stacked for a phone (360px frame). The mascot
 * sits at the top, and "Let's talk?", the two full-width pills and
 * the ©2026 / social row are grouped at the bottom. Same entrance choreography
 * as the desktop version.
 */
function MobileFooterContent() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      const id = requestAnimationFrame(() => {
        setReduced(true);
        setInView(true);
      });
      return () => cancelAnimationFrame(id);
    }
    const footer = el.closest("footer") ?? el;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.35 },
    );
    io.observe(footer);
    return () => io.disconnect();
  }, []);

  const enter = entrance(inView, reduced);
  const pills = enter(0.28);
  const bottomRow = enter(0.6);

  return (
    <div
      ref={rootRef}
      className="flex h-full flex-col justify-between"
      style={{ paddingInline: um(20), paddingTop: um(30), paddingBottom: um(26) }}
    >
      {/* Mascot at the top */}
      <MascotFace
        className="relative shrink-0"
        style={{ width: um(131), height: um(150.93) }}
      />

      {/* Bottom stack (Figma 1:169): "Let's talk?" with the pills 16px under
          it, then the ©2026 row (no divider) 22px below */}
      <div className="flex flex-col" style={{ gap: um(22) }}>
        <div className="flex flex-col" style={{ gap: um(16) }}>
          <h2 className="whitespace-nowrap font-serif" style={{ fontSize: um(84), lineHeight: 1, color: FG }}>
            {inView && (
              <SplitText text="Let's talk?" stagger={0.09} startDelay={0.05} />
            )}
          </h2>

          <div className={`flex flex-col ${pills.className}`} style={{ gap: um(12), ...pills.style }}>
            <MobilePill href={WHATSAPP_URL} label="WhatsApp">
              <WhatsAppIcon style={{ width: um(21.4), height: um(21.4) }} />
            </MobilePill>
            <MobilePill href={EMAIL_URL} label="E-mail">
              <EmailIcon style={{ width: um(24), height: um(24) }} />
            </MobilePill>
          </div>
        </div>

        <div className="flex flex-col" style={{ gap: um(16) }}>
          <div className="flex items-center justify-between">
            <p
              className={`font-mono whitespace-nowrap ${bottomRow.className}`}
              style={{ fontSize: um(13), lineHeight: 1.4, color: FG, ...bottomRow.style }}
            >
              ©2026
            </p>
            <div className={bottomRow.className} style={bottomRow.style}>
              <FooterSocials scale={iconScale(FRAME_M, 15.2)} />
            </div>
          </div>
          {/* No room beside the icons on a phone, so the credit runs under the row. */}
          <p
            className={`font-mono whitespace-nowrap ${bottomRow.className}`}
            style={{ marginTop: um(-6), fontSize: um(12), lineHeight: 1.4, color: FG, ...bottomRow.style }}
          >
            {CREDIT}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Portrait-tablet footer (820px frame): the desktop's pieces, stacked as on
 * phones — the mascot at the top; "Let's talk?", the two pills side by side
 * under it, and the ©2026 / social row at the bottom. Same
 * entrance choreography as the desktop version.
 */
function TabletFooterContent() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      const id = requestAnimationFrame(() => {
        setReduced(true);
        setInView(true);
      });
      return () => cancelAnimationFrame(id);
    }
    const footer = el.closest("footer") ?? el;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.5 },
    );
    io.observe(footer);
    return () => io.disconnect();
  }, []);

  const enter = entrance(inView, reduced);
  const bottomRow = enter(0.7);

  return (
    <div
      ref={rootRef}
      className="flex h-full flex-col justify-between"
      style={{ paddingInline: ut(40), paddingTop: ut(40), paddingBottom: ut(34) }}
    >
      <MascotFace
        className="relative shrink-0"
        style={{ width: ut(166.323 * MASCOT_SCALE_T), height: ut(191.633 * MASCOT_SCALE_T) }}
      />

      <div className="flex flex-col" style={{ gap: ut(40) }}>
        <div className="flex flex-col" style={{ gap: ut(40) }}>
          <h2
            className="whitespace-nowrap font-serif [text-box-edge:cap_alphabetic] [text-box-trim:trim-both]"
            style={{ fontSize: ut(200), lineHeight: 1, color: FG }}
          >
            {inView && <SplitText text="Let's talk?" stagger={0.09} startDelay={0.05} />}
          </h2>
          <div className="flex" style={{ height: ut(156), gap: ut(20) }}>
            <TabletPill href={EMAIL_URL} label="E-mail" enter={enter(0.32)}>
              <EmailIcon style={{ width: ut(40.8), height: ut(40.8) }} />
            </TabletPill>
            <TabletPill href={WHATSAPP_URL} label="WhatsApp" enter={enter(0.42)}>
              <WhatsAppIcon style={{ width: ut(36.4), height: ut(36.4) }} />
            </TabletPill>
          </div>
        </div>

        <div className="flex flex-col" style={{ gap: ut(30) }}>
          <div className="flex items-center justify-between">
            <p className="font-mono whitespace-nowrap" style={{ fontSize: ut(14), lineHeight: 1.4, color: FG }}>
              {inView && <SplitText text={`©2026 | ${CREDIT}`} stagger={0.03} startDelay={0.7} />}
            </p>
            <div className={bottomRow.className} style={bottomRow.style}>
              <FooterSocials scale={iconScale(FRAME_T, 20)} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The desktop's contact pill (ContactPill) on the tablet frame. */
function TabletPill({
  href,
  label,
  children,
  enter,
}: {
  href: string;
  label: string;
  children: ReactNode;
  enter: Entrance;
}) {

  return (
    <a
      href={href}
      {...externalProps(href)}
      data-cursor-magnet
      className={`footer-pill flex h-full flex-1 items-center justify-center rounded-full border font-serif will-change-transform ${enter.className}`}
      style={enter.style}
    >
      <PillSwap label={label} fontSize={ut(45)} gap={ut(20)}>
        {children}
      </PillSwap>
    </a>
  );
}

/** The icons' scale for a row `height` design px tall on a `frame`-px canvas,
 *  as a plain number (tan(atan2(a, b)) is a / b), so they grow with the footer
 *  like its other `cqw` sizes. */
const iconScale = (frame: number, height: number) => `calc(tan(atan2(100cqw, ${frame}px)) * ${height / 20})`;

/** The footer's social links: the menu's icons, off-white on the blue. */
function FooterSocials({ scale }: { scale: string }) {
  return (
    <SocialIcons
      style={{ "--icon-scale": scale } as CSSProperties}
      linkClassName="text-[#eaeaea] hover:text-white"
    />
  );
}

/**
 * A footer pill's insides, with the hero CTA's hover (globals.css): the
 * off-white label and icon, the off-white glow that rises over the pill, and a
 * blue copy of the label and icon that swaps in on top of it.
 */
function PillSwap({
  label,
  fontSize,
  gap,
  padLeft,
  children,
}: {
  label: string;
  fontSize: string;
  gap: string;
  /** The pill's own left padding, repeated on the overlay so the copies line up. */
  padLeft?: string;
  children: ReactNode;
}) {
  const content = (className: string) => (
    <span className={`${className} flex items-center`} style={{ gap }}>
      <span className="whitespace-nowrap" style={{ fontSize, lineHeight: 1 }}>
        <ItalicI>{label}</ItalicI>
      </span>
      {children}
    </span>
  );
  return (
    <>
      {content("hero-cta-dark")}
      <span aria-hidden className="hero-cta-glow" />
      <span aria-hidden className="hero-cta-light justify-center" style={{ paddingLeft: padLeft }}>
        {content("hero-cta-white")}
      </span>
    </>
  );
}

function MobilePill({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      {...externalProps(href)}
      className="footer-pill flex items-center justify-center rounded-full border font-serif"
      style={{ height: um(92) }}
    >
      <PillSwap label={label} fontSize={um(32)} gap={um(12)}>
        {children}
      </PillSwap>
    </a>
  );
}

function ContactPill({
  href,
  label,
  children,
  enter,
}: {
  href: string;
  label: string;
  children: ReactNode;
  enter: Entrance;
}) {
  // The hover (and the cursor magnet's hold) is the hero CTA's glow and label
  // swap, in the footer's colours (PillSwap, `.footer-pill`). `data-cursor-
  // magnet` makes the trailing dot magnet into it, like the menu button.
  return (
    <a
      href={href}
      {...externalProps(href)}
      data-cursor-magnet
      // The whole pill (border + icon + label) enters on reveal.
      className={`footer-pill flex h-full flex-1 items-center justify-center rounded-full border font-serif will-change-transform ${enter.className}`}
      style={{ paddingLeft: u(10), paddingBlock: u(36), ...enter.style }}
    >
      <PillSwap label={label} fontSize={u(42)} gap={u(20)} padLeft={u(10)}>
        {children}
      </PillSwap>
    </a>
  );
}

// Icons inlined (not <img>) so they inherit the pill's colour via currentColor
// and flip to blue on hover. Boxes keep the exact Figma dimensions.
function EmailIcon({ style }: { style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 38.0049 38.0049"
      fill="none"
      aria-hidden
      className="block shrink-0"
      style={style}
    >
      <path
        d="M34.8387 11.0845L20.6011 20.1534C20.118 20.434 19.5692 20.5818 19.0105 20.5818C18.4517 20.5818 17.9029 20.434 17.4198 20.1534L3.16797 11.0845"
        stroke="currentColor"
        strokeWidth="2.91667"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M31.6716 6.33398H6.33504C4.58592 6.33398 3.16797 7.75193 3.16797 9.50106V28.5035C3.16797 30.2526 4.58592 31.6706 6.33504 31.6706H31.6716C33.4208 31.6706 34.8387 30.2526 34.8387 28.5035V9.50106C34.8387 7.75193 33.4208 6.33398 31.6716 6.33398Z"
        stroke="currentColor"
        strokeWidth="2.91667"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WhatsAppIcon({ style }: { style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 33.9329 33.9329"
      fill="none"
      aria-hidden
      className="block shrink-0"
      style={style}
    >
      <path
        d="M28.8506 4.93088C25.6769 1.74967 21.4505 0 16.9589 0C7.68793 0 0.143912 7.54402 0.143912 16.815C0.143912 19.7765 0.916492 22.6699 2.38591 25.2225L0 33.9329L8.91497 31.5925C11.369 32.9331 14.1337 33.6375 16.9513 33.6375H16.9589C26.2223 33.6375 33.9329 26.0935 33.9329 16.8226C33.9329 12.331 32.0242 8.11209 28.8506 4.93088ZM16.9589 30.8047C14.4442 30.8047 11.9826 30.1306 9.83903 28.8581L9.33155 28.5552L4.04468 29.9413L5.45351 24.7832L5.12024 24.253C3.71899 22.0261 2.98428 19.4584 2.98428 16.815C2.98428 9.1119 9.25581 2.84037 16.9665 2.84037C20.7006 2.84037 24.2075 4.29464 26.8434 6.93807C29.4792 9.58151 31.1001 13.0884 31.0926 16.8226C31.0926 24.5332 24.662 30.8047 16.9589 30.8047ZM24.6241 20.337C24.2075 20.125 22.1397 19.11 21.7534 18.9737C21.3671 18.8297 21.0869 18.7616 20.8066 19.1857C20.5264 19.6099 19.7235 20.5491 19.4736 20.8369C19.2312 21.1172 18.9812 21.1551 18.5646 20.943C16.0954 19.7084 14.4745 18.7389 12.846 15.9439C12.4143 15.2016 13.2778 15.2547 14.0806 13.6489C14.217 13.3687 14.1488 13.1263 14.0428 12.9142C13.9367 12.7021 13.096 10.6343 12.7476 9.79359C12.4067 8.97556 12.0583 9.08918 11.8008 9.07403C11.5584 9.05888 11.2782 9.05888 10.9979 9.05888C10.7177 9.05888 10.2632 9.16492 9.87691 9.58151C9.49062 10.0057 8.40749 11.0206 8.40749 13.0884C8.40749 15.1562 9.91478 17.1558 10.1193 17.4361C10.3314 17.7163 13.0808 21.9579 17.2997 23.7833C19.9659 24.9346 21.0111 25.0331 22.3442 24.8362C23.1547 24.715 24.8286 23.8212 25.177 22.8366C25.5254 21.8519 25.5254 21.0111 25.4194 20.8369C25.3209 20.6476 25.0407 20.5415 24.6241 20.337Z"
        fill="currentColor"
      />
    </svg>
  );
}

// Eye geometry in the SVG's own viewBox units (0..166.323 × 0..191.633). Each
// pupil (a blue disc, r≈7) tracks the cursor across its own eye-white. The values
// were measured from the artwork by scanning where the whole pupil still sits on
// the white: `cx/cy` is the white's centre, `rx/ry` the ellipse the pupil CENTRE
// may roam (white radius minus pupil radius), and `rest` the Figma resting spot
// it returns to with no pointer. Per-eye (not a shared vector) so each uses its
// full range — which is why the vertical travel can be generous — while both
// still point at the same cursor, so they never look cross-eyed.
const VIEWBOX_W = 166.323;
const EYES = [
  { rest: [50, 76], cx: 39.5, cy: 71.3, rx: 10.5, ry: 13.3 }, // left eye
  { rest: [98, 89], cx: 90.3, cy: 84.3, rx: 14.3, ry: 14.3 }, // right eye
] as const;
// Cursor distance (viewBox units) at which a pupil reaches its eye-white edge.
// Small, because the cursor is almost always well outside the little mascot, so
// the pupils ride near the edge toward it — the full range the references show.
const GAZE_REACH = 78;

/**
 * The mascot with pupils that follow the cursor. The face is the pupil-less SVG;
 * two blue pupils are overlaid in a matching viewBox and nudged toward the
 * pointer, clamped so they stay within the eye whites. Both pupils shift by the
 * same vector (the eyes converge on one point), and everything eases via the
 * shared ticker. Under reduced motion the pupils stay at their designed rest
 * position, so the face reads exactly like the Figma frame.
 */
// Scroll-driven gaze (phones): how far away the virtual point the eyes look at
// is placed, in px — far enough that the pupils ride their eye-white edges.
const GAZE_FAR = 2000;

// A pointer that hovers (a mouse or a trackpad — an iPad's included): then the
// eyes follow it. Without one (touch only) there's nothing to follow, so they
// follow the scroll instead. By capability, not by layout, so a tablet with a
// trackpad gets the cursor whichever layout it shows.
const HOVER_POINTER = "(hover: hover) and (pointer: fine)";

/** Whether there's a hovering pointer, kept live (a trackpad can come and go). */
function useHoverPointer() {
  const [has, setHas] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia(HOVER_POINTER);
    const sync = () => setHas(mq.matches);
    const id = requestAnimationFrame(sync);
    mq.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(id);
      mq.removeEventListener("change", sync);
    };
  }, []);
  return has;
}

function MascotFace({ className, style }: { className?: string; style?: CSSProperties }) {
  // No hovering pointer: the eyes follow the scroll — looking up as the footer
  // comes in, turning round to look down at the contact pills by the end.
  const followScroll = !useHoverPointer();
  const rootRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<SVGCircleElement>(null);
  const rightRef = useRef<SVGCircleElement>(null);
  const maskId = `mascot-eyes-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    const root = rootRef.current;
    const pupilEls = [leftRef.current, rightRef.current];
    if (!root || !pupilEls[0] || !pupilEls[1] || prefersReducedMotion()) return;

    let mouseX = 0;
    let mouseY = 0;
    let tracking = false;
    // Current eased translate per pupil.
    const cur = EYES.map(() => ({ x: 0, y: 0 }));

    const onMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      tracking = true;
    };
    const onLeave = () => {
      tracking = false; // ease back to rest when the pointer leaves the page
    };
    // Touch: the eyes look toward the last place the person tapped and hold there
    // (no reset on touchend), since there's no hovering pointer on a phone.
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0] ?? e.changedTouches[0];
      if (!t) return;
      mouseX = t.clientX;
      mouseY = t.clientY;
      tracking = true;
    };
    if (!followScroll) {
      window.addEventListener("mousemove", onMove, { passive: true });
      document.addEventListener("mouseleave", onLeave);
      window.addEventListener("touchstart", onTouch, { passive: true });
      window.addEventListener("touchmove", onTouch, { passive: true });
    }

    // Scroll gaze: the footer's progress onto the screen (0 as its top enters
    // at the bottom, 1 once it fills the screen at the end of the page) turns
    // the look from straight up round to the first contact pill.
    const aimByScroll = (rect: DOMRect) => {
      const footer = root.closest("footer");
      if (!footer) return;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const p = clamp01(1 - footer.getBoundingClientRect().top / vh);
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const pill = Array.from(footer.querySelectorAll<HTMLElement>(".footer-pill")).find(
        (el) => el.getClientRects().length > 0,
      );
      const pr = pill?.getBoundingClientRect();
      const down = pr ? Math.atan2(pr.top + pr.height / 2 - cy, pr.left + pr.width / 2 - cx) : Math.PI / 2;
      const angle = -Math.PI / 2 + (down + Math.PI / 2) * p;
      mouseX = cx + Math.cos(angle) * GAZE_FAR;
      mouseY = cy + Math.sin(angle) * GAZE_FAR;
      tracking = true;
    };

    const unsubscribe = subscribe(() => {
      const rect = root.getBoundingClientRect();
      if (followScroll) aimByScroll(rect);
      const scale = rect.width > 0 ? rect.width / VIEWBOX_W : 0;
      const cvx = scale ? (mouseX - rect.left) / scale : 0;
      const cvy = scale ? (mouseY - rect.top) / scale : 0;

      EYES.forEach((eye, i) => {
        let targetX = 0;
        let targetY = 0;

        if (tracking && scale) {
          // Direction from the eye-white centre to the cursor.
          let ox = cvx - eye.cx;
          let oy = cvy - eye.cy;
          const dist = Math.hypot(ox, oy);
          if (dist > 0.001) {
            ox /= dist;
            oy /= dist;
            // Ellipse radius along this direction, times how far the cursor is
            // (saturating), gives the pupil-centre offset inside the white.
            const edge = 1 / Math.hypot(ox / eye.rx, oy / eye.ry);
            const reach = Math.min(1, dist / GAZE_REACH) * edge;
            // Translate is measured from the pupil's resting position.
            targetX = eye.cx + ox * reach - eye.rest[0];
            targetY = eye.cy + oy * reach - eye.rest[1];
          }
        }

        const c = cur[i];
        c.x += (targetX - c.x) * 0.12;
        c.y += (targetY - c.y) * 0.12;
        if (Math.abs(targetX - c.x) < 0.01 && Math.abs(targetY - c.y) < 0.01) {
          c.x = targetX;
          c.y = targetY;
        }
        pupilEls[i]?.setAttribute(
          "transform",
          `translate(${c.x.toFixed(2)} ${c.y.toFixed(2)})`,
        );
      });
    });

    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      unsubscribe();
    };
  }, [followScroll]);

  return (
    <div ref={rootRef} className={className} style={style}>
      {/* The face with its pupils cut out of it (holes, not blue dots), so they
          are whatever is behind — the blue, or the bell's lighter edge while
          the footer fades in. */}
      <svg
        className="absolute inset-0 block h-full w-full"
        viewBox="0 0 166.323 191.633"
        preserveAspectRatio="none"
        fill="none"
        role="img"
        aria-label="Adriel Colaço"
      >
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="166.323" height="191.633">
            <rect width="166.323" height="191.633" fill="white" />
            <circle ref={leftRef} cx="50" cy="76" r="7" fill="black" />
            <circle ref={rightRef} cx="98" cy="89" r="7" fill="black" />
          </mask>
        </defs>
        {/* Brightened from the drawing's #e0e0e0 to exactly the page's
            off-white (#eaeaea), so before the blue comes in behind it the face
            can't be told from the background. */}
        <image
          style={{ filter: "brightness(1.0446)" }}
          href="/figma/footer-mascot-blank.svg" width="166.323" height="191.633" preserveAspectRatio="none" mask={`url(#${maskId})`} />
      </svg>
    </div>
  );
}
