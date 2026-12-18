/**
 * Whether the browser draws without a graphics chip (a software renderer:
 * SwiftShader, llvmpipe…, or no WebGL at all) — as on PageSpeed's test
 * devices and some low-end or blocklisted ones. There a frame of the page's
 * heavy effects (the header's backdrop blur, the leaves' shader, the grain)
 * takes seconds instead of milliseconds, so they're held still or left out;
 * with a GPU nothing changes.
 *
 * Finding out means opening a WebGL context, which on those very devices
 * holds the thread up for about a second: so it's asked in a worker, off the
 * page's thread, and the answer comes a moment later (whenGpuKnown). It's
 * kept for the visit, so later pages have it straight away.
 */
const KEY = "software-gpu";
const SOFTWARE = "swiftshader|llvmpipe|softpipe|software|basic render";

let known: boolean | null = null;
let waiting: ((soft: boolean) => void)[] | null = null;

// On the page itself: only where a worker can't ask (older browsers).
function askHere(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl", { failIfMajorPerformanceCaveat: true });
    if (!gl) return true;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return new RegExp(SOFTWARE, "i").test(renderer);
  } catch {
    return true;
  }
}

// The same question in a worker: true/false, or null where it can't tell
// (no OffscreenCanvas there).
const WORKER_SRC = `let s=null;try{if(typeof OffscreenCanvas!=="undefined"){const gl=new OffscreenCanvas(1,1).getContext("webgl",{failIfMajorPerformanceCaveat:true});if(!gl)s=true;else{const i=gl.getExtension("WEBGL_debug_renderer_info");s=/${SOFTWARE}/i.test(String(gl.getParameter(i?i.UNMASKED_RENDERER_WEBGL:gl.RENDERER)))}}}catch(e){s=null}postMessage(s)`;

function settle(soft: boolean) {
  known = soft;
  try {
    sessionStorage.setItem(KEY, soft ? "1" : "0");
  } catch {
    // Storage blocked: asked again on the next page.
  }
  const fns = waiting ?? [];
  waiting = null;
  fns.forEach((fn) => fn(soft));
}

function ask() {
  try {
    const worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" })));
    const done = (soft: boolean | null) => {
      worker.terminate();
      settle(soft ?? askHere());
    };
    worker.onmessage = (e) => done(e.data);
    worker.onerror = () => done(null);
  } catch {
    settle(askHere());
  }
}

/**
 * Calls `fn` with the answer: at once if it's known, otherwise as soon as it
 * is. Returns what calls it off (for an effect's cleanup).
 */
export function whenGpuKnown(fn: (soft: boolean) => void): () => void {
  if (known === null) {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved) known = saved === "1";
    } catch {
      // Storage blocked.
    }
  }
  if (known !== null) {
    fn(known);
    return () => {};
  }
  let live = true;
  const call = (soft: boolean) => {
    if (live) fn(soft);
  };
  if (waiting) waiting.push(call);
  else {
    waiting = [call];
    ask();
  }
  return () => {
    live = false;
  };
}

/**
 * Runs `start` only once the visitor first does something (moves, touches,
 * scrolls, types): for what would hold up the page while it loads (building
 * a shader without a graphics chip takes seconds). Returns what undoes it.
 */
export function onFirstInput(start: () => (() => void) | undefined): () => void {
  const EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
  let stop: (() => void) | undefined;
  const go = () => {
    off();
    stop = start();
  };
  const off = () => EVENTS.forEach((e) => window.removeEventListener(e, go));
  EVENTS.forEach((e) => window.addEventListener(e, go, { passive: true }));
  return () => {
    off();
    stop?.();
  };
}
