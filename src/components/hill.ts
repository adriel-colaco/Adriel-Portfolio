/**
 * The blue "hill" after Annnimate's "Gradient Reveal", shared by the footer
 * (which grows it down from its top edge as the page ends) and the loading
 * screen (which shrinks it back up to the top as it leaves, the same gesture
 * in reverse).
 *
 * A stack of bands, each the same hill drawn a little shallower and narrower,
 * thick at the peak and squeezed together at the feet, from light blue at the
 * edge to the site's blue at the core, melted together by a blur that grows
 * with the hill. As it swells its shoulders flatten. At 1 the core covers the
 * whole box. It hangs from the top edge's centre (y down from the top).
 */
const BANDS = 16;
const CORE = 0.22; // the core band's depth, relative to the outer one
const NARROW = 0.45; // the core's half-width, less, relative to the outer band's
export const HILL_RES = 1 / 3; // canvas pixels per CSS pixel (it's all blurred anyway)
// The ramp, outer band to core: light blues to the site's blue.
const RAMP: [number, number, number][] = [
  [0x9d, 0xae, 0xff],
  [0x6f, 0x86, 0xff],
  [0x2a, 0x45, 0xff],
  [0x00, 0x1f, 0xff],
];
// Each band but the core is laid thin over the ones before, so the colour
// builds up toward the core and what's behind (the leaves' light and shade)
// shows through the outer ones, fading out under the blue.
const BAND_ALPHA = 0.2;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const ramp = (t: number) => {
  const x = clamp01(t) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(x));
  const f = x - i;
  return RAMP[i].map((v, n) => Math.round(v + (RAMP[i + 1][n] - v) * f));
};

/**
 * Draws the hill at progress p (0 nothing, 1 the box all blue) for a W×H box,
 * hung `rise` CSS px above the top edge (0: from the edge itself).
 */
export function drawHill(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, p: number, W: number, H: number, rise = 0) {
  const cw = Math.max(8, Math.round(W * HILL_RES));
  const ch = Math.max(8, Math.round(H * HILL_RES));
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  ctx.clearRect(0, 0, cw, ch);
  if (p <= 0) return;
  const e = p * p * (3 - 2 * p); // eased, for the shape
  // The profile (1 − |u|^q)², u the distance from the peak over the hill's
  // half-width: a bell whose feet meet the top edge, its shoulders
  // flattening (q 2 → 4) as it widens past the sides.
  const q = 2 + 2 * e;
  // The outer band's half-width: from a point at the top's centre out past
  // the sides. Each band in is narrower as well as shallower.
  const half = cw * 1.4 * Math.pow(e, 1.8);
  // Sized so that at 1 the core, at the sides, is past the bottom.
  const atSides = (1 - Math.pow(0.5 / (1.4 * (1 - NARROW)), 4)) ** 2; // the core's profile there, at 1
  // At first a round drop (never a flat sliver), then the hill's own depth
  // takes over.
  const D = Math.max(((1.1 * ch) / (CORE * atSides)) * Math.pow(p, 3.2), half * 0.9);
  const cx = cw / 2;
  // The blur just melts each band into the next: about one band's spacing.
  const spacing = (D * (1 - CORE)) / (BANDS - 1);
  const blur = 2.5 + spacing * 1.1;
  ctx.save();
  ctx.translate(0, -rise * HILL_RES);
  ctx.filter = `blur(${blur.toFixed(1)}px)`;
  // Past the canvas on every side, so the blur doesn't fade its edges.
  const pad = blur * 3;
  const step = Math.max(2, Math.round(cw / 120));
  for (let k = 0; k < BANDS; k++) {
    const t = k / (BANDS - 1); // 0 the outer band, 1 the core
    const depth = D * (1 - (1 - CORE) * t);
    const h = half * (1 - NARROW * t);
    const c = ramp(t);
    ctx.fillStyle = `rgb(${c[0]} ${c[1]} ${c[2]} / ${k === BANDS - 1 ? 1 : BAND_ALPHA})`;
    // Its outline, then back along its mirror above the top edge (as far as
    // the blur reaches), so the blur doesn't fade it at the top.
    const xs: number[] = [];
    const gs: number[] = [];
    for (let x = -pad; x <= cw + pad + step; x += step) {
      const u = Math.min(1, Math.abs(x - cx) / h);
      xs.push(x);
      gs.push((1 - Math.pow(u, q)) ** 2);
    }
    ctx.beginPath();
    xs.forEach((x, n) => ctx.lineTo(x, depth * gs[n]));
    for (let n = xs.length - 1; n >= 0; n--) ctx.lineTo(xs[n], -pad * gs[n]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Masks `el` (its pieces) by the hill drawn on `canvas`: they show only where
 * the hill is behind them, its colour boosted (laid three times over itself)
 * so they're whole well before the core.
 */
export function maskByHill(el: HTMLElement, canvas: HTMLCanvasElement, scratch: HTMLCanvasElement, alpha = 1) {
  const sctx = scratch.getContext("2d");
  if (!sctx) return;
  if (scratch.width !== canvas.width || scratch.height !== canvas.height) {
    scratch.width = canvas.width;
    scratch.height = canvas.height;
  }
  sctx.clearRect(0, 0, scratch.width, scratch.height);
  sctx.globalAlpha = Math.min(1, alpha);
  for (let n = 0; n < 3; n++) sctx.drawImage(canvas, 0, 0);
  const url = `url(${scratch.toDataURL()})`;
  el.style.maskImage = url;
  el.style.webkitMaskImage = url;
  el.style.maskSize = "100% 100%";
  el.style.webkitMaskSize = "100% 100%";
}
