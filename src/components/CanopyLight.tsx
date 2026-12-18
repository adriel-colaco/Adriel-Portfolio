"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./parallaxTicker";
import { loaderCovers } from "./siteLoaded";
import { whenLinked } from "./whenLinked";
import { onFirstInput, whenGpuKnown } from "./softwareGpu";

/**
 * Sunlight falling through leaves onto a wall (komorebi), fixed behind the
 * whole home as it scrolls — a WebGL take on 21st.dev's "Lilac Dusk Canopy"
 * (MIT), recoloured to the site: the wall is the canvas grey, the light a warm
 * off-white. Two layers of soft leaf shadows sway in a gusting breeze; the
 * pointer stirs the leaves near it and nudges the patch of sun.
 *
 * Cost: everything in it is soft, so it's drawn at a fraction of the screen's
 * resolution (RES) and scaled up — the shader is the page's one heavy effect,
 * and its cost goes with the pixel count. The footer is see-through, so it
 * keeps going there too. Under reduced motion it's a single still frame.
 *
 * The page's grid lines and hairlines belong on the wall, under the light: it
 * takes them over (hides them where they are, inside the page's layers) and
 * lays copies just above itself, behind the page, multiplied over it — so the
 * leaves' shadows fall across them. Those are plain elements in page
 * coordinates: crisp, and scrolled by the browser itself.
 */

const RES = 0.5; // canvas pixels per CSS pixel
// A line's colour multiplied over the wall: --line over --canvas.
const LINE_TINT = "rgb(243 243 250)";

// The look. Colours are the wall in shade (top, bottom), the light bounced
// off it, the sun patch and its hot core.
const LOOK = {
  wallTop: "#b3b5bd",
  wallBottom: "#c8c9cf",
  bounce: "#ebe8e4",
  light: "#f8f5f0",
  hot: "#ffffff",
  sunX: 0.62, // the sun patch's centre, 0–1 across and up the box
  sunY: 0.62,
  sunWidth: 1.3,
  sunHeight: 0.85,
  sunAngle: 0.35,
  leafAngle: 0.95,
  leafSize: 0.7,
  density: 0.6,
  blur: 0.8, // leaf-edge softness, 0–1
  shadow: 1, // how dark the leaves' shadow is, 0–1
  sway: 0.8,
  flutter: 0.9,
  gustiness: 0.5,
  grain: 0, // its grain is laid over the whole page instead (GrainOverlay)
  flicker: 0.3,
  follow: 0.02, // how far the sun patch leans toward the pointer
  push: 0.15, // how hard a pointer flick pushes the leaves
};

const VERT = "attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}";

const FRAG = `precision highp float;
uniform vec2 u_res;uniform float u_time;uniform float u_seed;uniform vec2 u_wind;uniform float u_gust;
uniform vec3 u_pointer;uniform vec2 u_sun;uniform vec3 u_sunShape;uniform float u_leafAngle;
uniform float u_leafSize;uniform float u_density;uniform float u_blur;uniform float u_shadow;
uniform float u_sway;uniform float u_flutter;uniform float u_grain;uniform float u_gain;

uniform vec3 u_wallTop;uniform vec3 u_wallBottom;uniform vec3 u_bounce;uniform vec3 u_light;uniform vec3 u_hot;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x),f.y);}
float canopy(vec2 q,float t,float blur,float seed,float flut,float tilt){
  vec2 cell=vec2(1.2,0.42);vec2 g=q/cell;vec2 id=floor(g);vec2 f=fract(g);float clear=1.0;
  for(int j=-2;j<=2;j++){for(int i=-1;i<=1;i++){
    vec2 o=vec2(float(i),float(j));vec2 cid=id+o;
    vec2 r=h22(cid+seed*17.0);float r2=h21(cid+seed*31.0+7.1);
    float clump=vnoise(cid*vec2(0.42,0.6)+seed*5.0+t*0.015);
    float keep=smoothstep(0.0,0.25,clump+u_density-0.75+r2*0.3);
    if(keep<0.002)continue;
    float ph=r2*6.2831;float sp=2.1+r.x*2.9;
    float flick=sin(t*sp+ph)+0.5*sin(t*(sp*2.3+1.1)+ph*2.0);
    vec2 c=o+0.5+(r-0.5)*0.55;vec2 d=(f-c)*cell;
    d+=vec2(sin(t*1.3+ph),cos(t*1.7+ph*1.3))*0.04*flut;
    d=rot(tilt+(r.y-0.5)*0.7+clamp(flick*flut*0.1,-0.3,0.3))*d;
    float len=0.3+0.3*r.x;
    float wid=(0.15+0.11*r.y)*(1.0-min(flut,1.6)*0.22*(0.5+0.5*flick));
    d.y*=1.0+0.5*smoothstep(-len,len,d.x);
    float k=length(d/vec2(len,wid));
    float a=1.0-smoothstep(1.0-blur,1.0+blur*0.35,k);
    clear*=1.0-a*keep;
  }}
  return clear;}
void main(){
  vec2 uv=gl_FragCoord.xy/u_res;
  float m=max(min(u_res.x,u_res.y),max(u_res.x,u_res.y)*0.62);
  vec2 p=(gl_FragCoord.xy-0.5*u_res)/m;float t=u_time;
  vec2 s=rot(-u_sunShape.z)*(p-u_sun);float e=length(s/u_sunShape.xy);
  float sun=1.0-smoothstep(0.2,1.05,e);sun=sun*sun*(3.0-2.0*sun);float core=exp(-e*e*4.0);
  vec2 dp=p-u_pointer.xy;float near=u_pointer.z*exp(-dot(dp,dp)/0.05);
  float flut=u_flutter*(0.25+0.75*u_gust)+near*1.4;
  vec2 w=p+u_wind;
  w+=vec2(sin(t*0.43+p.y*1.7)+0.5*sin(t*0.97+p.x*2.3),cos(t*0.37+p.x*1.3)+0.5*cos(t*0.81+p.y*2.9))*0.045*u_sway*(0.5+u_gust);
  w+=dp*near*0.22;
  vec2 q=rot(-u_leafAngle)*w/max(u_leafSize,0.02);
  float b=clamp(u_blur,0.0,1.0);
  float far=canopy(q*0.62+vec2(3.7,1.9)-u_wind*0.6,t*0.7,0.55+b*0.45,1.0,flut*0.6,-0.22);
  float nr=canopy(q+u_wind*0.8,t,0.2+b*0.6,2.0,flut,0.18);
  float through=mix(1.0,far*nr,u_shadow);float lit=sun*through*u_gain;
  float diag=clamp(uv.x*0.65+(1.0-uv.y)*0.45,0.0,1.0);
  vec3 col=mix(u_wallTop,u_wallBottom,smoothstep(0.0,1.0,diag));
  col=mix(col,u_bounce,sun*0.55);col=mix(col,u_light,clamp(lit,0.0,1.0));
  col+=(u_hot-u_light)*lit*core*0.45;
  float n=h21(gl_FragCoord.xy+u_seed*101.7)+h21(gl_FragCoord.xy*1.37-u_seed*57.3)-1.0;
  col+=n*u_grain;
  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
}`;

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const;
};
const noise1 = (x: number, seed: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const h = (v: number) => {
    const s = Math.sin(v * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
};
// How gusty the breeze is at time t (0.25 calm … 1 a gust).
const gustAt = (t: number, gustiness: number) => {
  const g = Math.min(Math.max(gustiness, 0), 1);
  const v = noise1(t * 0.13, 1.7) * 0.7 + noise1(t * 0.41, 5.3) * 0.3;
  const k = Math.min(Math.max((v - (0.62 - g * 0.32)) / 0.32, 0), 1);
  return 0.25 + 0.75 * k * k * (3 - 2 * k);
};
// A damped spring toward `to`, sub-stepped for stability.
const spring = (x: number, v: number, to: number, dt: number, k: number, damp: number): [number, number] => {
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = Math.min(dt, 0.25) / n;
  for (let i = 0; i < n; i++) {
    v += ((to - x) * k - v * damp) * h;
    x += v * h;
  }
  return [x, v];
};
const approach = (x: number, to: number, dt: number, rate: number) => to + (x - to) * Math.exp(-rate * dt);
// 0–1 box coordinates → the shader's wall space.
const toWall = (x: number, y: number, w: number, h: number) => {
  const m = Math.max(Math.min(w, h), Math.max(w, h) * 0.62, 1);
  return [((x - 0.5) * w) / m, ((y - 0.5) * h) / m] as const;
};

// What draws the shader: here on the page, or (see workerRenderer) in a
// worker. Uniforms by name (1–3 floats), then a frame at a canvas size.
type Renderer = {
  u: (name: string, ...v: number[]) => void;
  draw: (w: number, h: number) => void;
  dispose: () => void;
};

function mainRenderer(gl: WebGLRenderingContext, prog: WebGLProgram, canvas: HTMLCanvasElement): Renderer {
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  const locs = new Map<string, WebGLUniformLocation | null>();
  const loc = (n: string) => {
    if (!locs.has(n)) locs.set(n, gl.getUniformLocation(prog, n));
    return locs.get(n)!;
  };
  return {
    u: (n, ...v) => {
      if (v.length === 1) gl.uniform1f(loc(n), v[0]);
      else if (v.length === 2) gl.uniform2f(loc(n), v[0], v[1]);
      else gl.uniform3f(loc(n), v[0], v[1], v[2]);
    },
    draw: (w, h) => {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

// The same drawing in a worker, on the canvas handed over to it: without a
// graphics chip (softwareGpu) building the shader and drawing a frame keep the
// thread busy for seconds, and there it's a worker's, not the page's.
const WORKER_SRC = `let gl,prog,canvas;const locs={};
onmessage=(e)=>{const d=e.data;
  if(d.canvas){canvas=d.canvas;gl=canvas.getContext("webgl",{antialias:false,alpha:false,depth:false,stencil:false});if(!gl)return;
    const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);return x};
    prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,d.vert));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,d.frag));gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){gl=null;return}
    gl.useProgram(prog);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const p=gl.getAttribLocation(prog,"a_pos");gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);return}
  if(!gl)return;
  for(const [n,v] of d.ops){if(!(n in locs))locs[n]=gl.getUniformLocation(prog,n);gl["uniform"+v.length+"f"](locs[n],...v)}
  if(canvas.width!==d.w||canvas.height!==d.h){canvas.width=d.w;canvas.height=d.h}
  gl.viewport(0,0,d.w,d.h);gl.drawArrays(gl.TRIANGLES,0,3)};`;
// A canvas can be handed over only once: its worker is kept with it.
const workers = new WeakMap<HTMLCanvasElement, Worker>();

function workerRenderer(canvas: HTMLCanvasElement): Renderer | null {
  let worker = workers.get(canvas);
  if (!worker) {
    if (!("transferControlToOffscreen" in canvas) || typeof Worker === "undefined") return null;
    const off = canvas.transferControlToOffscreen();
    worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" })));
    worker.postMessage({ canvas: off, vert: VERT, frag: FRAG }, [off]);
    workers.set(canvas, worker);
  }
  const w = worker;
  let ops: [string, number[]][] = [];
  return {
    u: (n, ...v) => {
      ops.push([n, v]);
    },
    draw: (cw, ch) => {
      w.postMessage({ ops, w: cw, h: ch });
      ops = [];
    },
    dispose: () => {},
  };
}

export default function CanopyLight({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // The rest once there's something to draw with (see the end).
    const start = (r: Renderer): (() => void) => {
      // Static uniforms, once.
      for (const k of ["wallTop", "wallBottom", "bounce", "light", "hot"] as const) r.u("u_" + k, ...rgb(LOOK[k]));
      for (const k of ["leafAngle", "leafSize", "density", "blur", "shadow", "sway", "flutter", "grain"] as const)
        r.u("u_" + k, LOOK[k]);
      r.u("u_sunShape", LOOK.sunWidth, LOOK.sunHeight, LOOK.sunAngle);
  
      let W = 1;
      let H = 1;
      let cw = 1; // the canvas's own pixels
      let ch = 1;
      const resize = () => {
        W = Math.max(canvas.clientWidth, 1);
        H = Math.max(canvas.clientHeight, 1);
        cw = Math.max(1, Math.round(W * RES));
        ch = Math.max(1, Math.round(H * RES));
      };
      resize();
  
      let time = 7.3;
      let windX = 0;
      let windY = 0;
      let windVX = 0;
      let windVY = 0;
      let burst = 0;
      let near = 0;
      let px = 0.5;
      let py = 0.5;
      let inside = false;
      let sunX = LOOK.sunX;
      let sunY = LOOK.sunY;
      let seed = 0;
      let grainClock = 0;
  
      // The lines it takes over from the page — the grid and the hairlines —
      // re-measured when the layout changes or an entrance finishes.
      const layer = linesRef.current;
      let taken: HTMLElement[] = [];
      const measure = () => {
        if (!layer) return;
        taken.forEach((el) => (el.style.visibility = ""));
        taken = Array.from(document.querySelectorAll<HTMLElement>(".bg-line")).filter((el) => {
          // Not the header's (the menu panel's hairline, hidden until it opens)
          // nor a case open over the page's. The footer's are on the wall too
          // (it's see-through), under its blue.
          if (el.closest("header, .case-modal") || !el.getClientRects().length) return false;
          const r = el.getBoundingClientRect();
          return Math.min(r.width, r.height) <= 3; // a line, not a filled box
        });
        const copies = taken.map((el) => {
          const r = el.getBoundingClientRect();
          const copy = document.createElement("div");
          copy.style.cssText = `position:absolute;left:${r.left + window.scrollX}px;top:${r.top + window.scrollY}px;width:${r.width}px;height:${r.height}px;background:${LINE_TINT}`;
          return copy;
        });
        layer.replaceChildren(...copies);
        taken.forEach((el) => (el.style.visibility = "hidden"));
      };
      measure();
      // A hairline drawing itself in (an entrance) is measured once it's done.
      const onEntrance = () => measure();
      document.addEventListener("animationend", onEntrance);
      const draw = () => {
        r.u("u_res", cw, ch);
        r.u("u_time", time);
        r.u("u_seed", (seed % 97) + 0.5);
        r.u("u_wind", windX, windY);
        const gust = Math.min(1, gustAt(time, LOOK.gustiness) + burst * 0.8);
        r.u("u_gust", gust);
        r.u("u_pointer", ...toWall(px, py, W, H), near);
        r.u("u_sun", ...toWall(sunX, sunY, W, H));
        const flick = noise1(time * 1.9, 9.1) * 0.6 + noise1(time * 5.3, 3.3) * 0.4;
        r.u("u_gain", 1 - LOOK.flicker * 0.28 * flick * (0.5 + gust * 0.5));
        r.draw(cw, ch);
      };
  
      // A still frame under reduced motion, and without a graphics chip (where
      // each frame of the shader takes seconds: softwareGpu).
      const reduce = prefersReducedMotion() || soft;
      let raf = 0;
      let last = 0;
      let visible = true;
      const frame = (now: number) => {
        raf = 0;
        const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
        last = now;
        time += dt;
        [windX, windVX] = spring(windX, windVX, 0, dt, 7, 2.6);
        [windY, windVY] = spring(windY, windVY, 0, dt, 7, 2.6);
        windX = Math.min(Math.max(windX, -0.6), 0.6);
        windY = Math.min(Math.max(windY, -0.6), 0.6);
        burst = approach(burst, 0, dt, 0.9);
        near = approach(near, 0, dt, 0.6);
        const lean = inside ? LOOK.follow : 0;
        sunX = approach(sunX, LOOK.sunX + (px - 0.5) * lean, dt, 2.2);
        sunY = approach(sunY, LOOK.sunY + (py - 0.5) * lean, dt, 2.2);
        grainClock += dt;
        if (grainClock >= 1 / 24) {
          grainClock %= 1 / 24;
          seed++;
        }
        // Nothing to draw while a case is open over the page (CaseModal): it's
        // dimmed and blurred behind it, and a still frame does. Nor while the
        // loading screen covers it all (the first frame is already there).
        if (!("caseModal" in document.documentElement.dataset) && !loaderCovers()) draw();
        if (visible) raf = requestAnimationFrame(frame);
      };
      const wake = () => {
        if (reduce || raf || !visible) return;
        last = 0;
        raf = requestAnimationFrame(frame);
      };
  
      // The pointer, over the box (the hero's content sits on top of the
      // canvas, so it's tracked on the window).
      const toUv = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect();
        return [(e.clientX - r.left) / Math.max(r.width, 1), 1 - (e.clientY - r.top) / Math.max(r.height, 1)] as const;
      };
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const [x, y] = toUv(e);
        const over = x >= 0 && x <= 1 && y >= 0 && y <= 1;
        if (over && inside) {
          const [dx, dy] = toWall(x - px + 0.5, y - py + 0.5, W, H);
          windVX += dx * 2.4 * LOOK.push;
          windVY += dy * 2.4 * LOOK.push;
          near = Math.min(0.35, near + Math.hypot(dx, dy) * 1.6);
        }
        px = x;
        py = y;
        inside = over;
      };
      window.addEventListener("pointermove", onMove, { passive: true });
  
      const pageRo = new ResizeObserver(measure);
      pageRo.observe(document.body);
      const ro = new ResizeObserver(() => {
        resize();
        if (reduce || !raf) draw();
      });
      ro.observe(canvas);
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        wake();
      });
      io.observe(canvas);
      draw();
      wake();
  
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("pointermove", onMove);
        ro.disconnect();
        pageRo.disconnect();
        document.removeEventListener("animationend", onEntrance);
        taken.forEach((el) => (el.style.visibility = ""));
        layer?.replaceChildren();
        io.disconnect();
        r.dispose();
      };
    };

    // Without a graphics chip, a still frame drawn in a worker, once the
    // visitor does something (onFirstInput); otherwise
    // here, once the shader is built — off the main thread where the browser
    // can (whenLinked): asking straight away for the result would block the
    // page until it's done.
    let soft = false;
    const withGpu = () => {
      const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power" });
      if (!gl) return undefined;
      const compile = (type: number, src: string) => {
        const sh = gl.createShader(type)!;
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      return whenLinked(gl, prog, () => {
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          console.error(gl.getProgramInfoLog(prog));
          return;
        }
        return start(mainRenderer(gl, prog, canvas));
      });
    };
    let stop: (() => void) | undefined;
    const forget = whenGpuKnown((s) => {
      soft = s;
      stop = s
        ? onFirstInput(() => {
            const r = workerRenderer(canvas);
            return r ? start(r) : undefined;
          })
        : withGpu();
    });
    return () => {
      forget();
      stop?.();
    };
  }, []);

  return (
    <>
      <canvas ref={ref} aria-hidden className={`pointer-events-none block ${className ?? ""}`} style={style} />
      {/* The page's lines, copied here (see above): behind the page, over the canvas. */}
      <div
        ref={linesRef}
        aria-hidden
        className="pointer-events-none"
        style={{ position: "absolute", top: 0, left: 0, width: 0, height: 0, zIndex: -1, mixBlendMode: "multiply" }}
      />
    </>
  );
}
