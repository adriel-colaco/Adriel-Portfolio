"use client";

import { useCallback, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { prefersReducedMotion } from "./parallaxTicker";

// The panel is a sheet: one opaque surface that slides up from the bottom of
// the screen and goes back down the same way, while the page behind dims. The
// curve is a critically damped spring's (no overshoot: nothing was thrown),
// mirrored for the way out; leaving is quicker, as it answers a click.
const OPEN_MS = 560;
const CLOSE_MS = 380;
const EASE_IN = "cubic-bezier(0.32, 0.72, 0, 1)";
const EASE_OUT = "cubic-bezier(1, 0, 0.68, 0.28)";
const BELOW = "translateY(100vh)"; // just under the screen's bottom edge
const DIM = "rgb(0 0 0 / 0.7)";
const CLEAR = "rgb(0 0 0 / 0)";
const BLUR = "blur(16px)"; // the page behind, out of focus

// Whether the case open now was the page the visit landed on (its link
// followed from outside): then there's no step back to the home in the
// history, and closing goes to it instead. Held while one case replaces
// another inside the modal; cleared once it closes.
let landedOnCase: boolean | null = null;
const leave = (router: ReturnType<typeof useRouter>) => {
  if (landedOnCase) {
    landedOnCase = false;
    router.push("/", { scroll: false });
  } else router.back();
};

/**
 * A case opened from the home, after Behance's project view: a panel over the
 * page, which stays where it was behind a dark backdrop. The overlay scrolls
 * on its own (the page under it doesn't move); the panel closes with its ✕, a
 * click on the backdrop, Esc or the browser's back button. The URL is the
 * case's: a refresh or a shared link opens it the same way, over the home.
 */
export default function CaseModal({
  children,
  after,
}: {
  children: ReactNode;
  /** Under the sheet, on the backdrop (the case's "More works"). */
  after?: ReactNode;
}) {
  const router = useRouter();
  const overlayRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const afterRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const panel = panelRef.current;
    const backdrop = veilRef.current;
    const button = buttonRef.current;
    if (!panel || !backdrop || !button) return leave(router);
    // From wherever it is now — closing mid-opening turns the panel around
    // without a jump.
    const sheets = [panel, afterRef.current].filter((el): el is HTMLDivElement => !!el);
    const from = {
      sheet: getComputedStyle(panel).transform,
      dim: getComputedStyle(backdrop).backgroundColor,
      blur: getComputedStyle(backdrop).backdropFilter,
    };
    [...sheets, backdrop, button].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    const reduce = prefersReducedMotion();
    const opts = { duration: reduce ? 200 : CLOSE_MS, easing: reduce ? "ease" : EASE_OUT, fill: "forwards" as const };
    backdrop.animate(
      [
        { backgroundColor: from.dim, backdropFilter: from.blur === "none" ? "blur(0px)" : from.blur },
        { backgroundColor: CLEAR, backdropFilter: "blur(0px)" },
      ],
      opts,
    );
    button.animate([{ opacity: getComputedStyle(button).opacity }, { opacity: 0 }], opts);
    const moves = sheets.map((el) =>
      reduce
        ? el.animate([{ opacity: 1 }, { opacity: 0 }], opts)
        : el.animate([{ transform: from.sheet === "none" ? "none" : from.sheet }, { transform: BELOW }], opts),
    );
    const out = moves[0];
    out.finished.then(() => leave(router));
  }, [router]);

  useEffect(() => {
    if (landedOnCase === null) {
      // The first case of the visit: did the visit start on it?
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      landedOnCase = !!nav && new URL(nav.name).pathname.startsWith("/cases/");
    }
    const html = document.documentElement;
    html.dataset.caseModal = "";
    panelRef.current?.focus({ preventScroll: true });
    {
      const reduce = prefersReducedMotion();
      const opts = { duration: reduce ? 200 : OPEN_MS, easing: reduce ? "ease" : EASE_IN };
      veilRef.current?.animate(
        [
          { backgroundColor: CLEAR, backdropFilter: "blur(0px)" },
          { backgroundColor: DIM, backdropFilter: BLUR },
        ],
        opts,
      );
      buttonRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], opts);
      // Transform only while it moves, nothing left afterwards: a transform
      // would make the panel the containing block of the case's fixed cursor.
      // The sheet and "More works" under it travel as one.
      [panelRef.current, afterRef.current].forEach((el) =>
        el?.animate(reduce ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: BELOW }, { transform: "none" }], opts),
      );
    }
    // Another case opened from inside (More works) takes this one's place in
    // the history, so closing always returns to the page underneath.
    const overlay = overlayRef.current;
    const onLink = (e: MouseEvent) => {
      const link = (e.target as Element).closest("a");
      if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith("/cases/")) return;
      e.preventDefault();
      e.stopPropagation(); // instead of the link's own (push) navigation
      if (url.pathname !== window.location.pathname) router.replace(url.pathname, { scroll: false });
    };
    overlay?.addEventListener("click", onLink);
    // The page underneath never scrolls while it's open: a wheel or a swipe
    // that would land on it (anything outside the panel's own scroller, or
    // past the panel's ends) goes nowhere.
    const lockedScroll = window.scrollY;
    const hold = (e: Event) => {
      if (!overlay?.contains(e.target as Node)) e.preventDefault();
    };
    const keep = () => {
      if (window.scrollY !== lockedScroll) window.scrollTo(0, lockedScroll);
    };
    window.addEventListener("wheel", hold, { passive: false });
    window.addEventListener("touchmove", hold, { passive: false });
    window.addEventListener("scroll", keep);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete html.dataset.caseModal;
      window.removeEventListener("keydown", onKey);
      overlay?.removeEventListener("click", onLink);
      window.removeEventListener("wheel", hold);
      window.removeEventListener("touchmove", hold);
      window.removeEventListener("scroll", keep);
    };
  }, [close, router]);

  return (
    <>
      {/* The page behind, dimmed and out of focus. Its own layer under the
          scroller: a backdrop filter on the scroller itself would make it the
          containing block of the fixed ✕ (and the case's cursor). The scroller
          covers it whole, so a wheel or swipe anywhere scrolls the case. */}
      <div
        ref={veilRef}
        aria-hidden
        className="fixed inset-0 z-[57]"
        style={{ backgroundColor: DIM, backdropFilter: BLUR, WebkitBackdropFilter: BLUR }}
      />
      <div
        ref={overlayRef}
        role="dialog"
        aria-modal="true"
        className="case-modal fixed inset-0 z-[58] overflow-y-auto overscroll-contain"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <button
          ref={buttonRef}
          type="button"
          aria-label="Close"
          onClick={close}
          data-cursor-magnet
          // Lined up with the sheet: level with its top edge and centred in the
          // margin beside it (on mobile, where the sheet is full width, centred
          // in the strip above it, on the grid's 10px inset).
          className="case-modal-close fixed right-[10px] top-[12px] z-[2] flex h-[40px] w-[40px] items-center justify-center rounded-full bg-white text-ink shadow-(--soft-shadow) transition-[scale] duration-(--dur-ui) ease-(--ease-ui) hover:scale-105 active:scale-95 landscape-tablet:top-[40px] landscape-tablet:h-[48px] landscape-tablet:w-[48px]"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden className="h-[18px] w-[18px]">
            <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
        <div
          ref={panelRef}
          tabIndex={-1}
          className="relative mx-auto mt-[64px] w-full overflow-hidden bg-canvas outline-none landscape-tablet:mt-[40px] landscape-tablet:w-[min(1400px,calc(100%-160px))]"
        >
          {children}
        </div>
        {after && (
          <div ref={afterRef} className="mx-auto w-full landscape-tablet:w-[min(1400px,calc(100%-160px))]">
            {after}
          </div>
        )}
      </div>
    </>
  );
}
