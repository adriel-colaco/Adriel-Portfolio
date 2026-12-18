"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./parallaxTicker";
import { loaderCovers } from "./siteLoaded";
import { whenLinked } from "./whenLinked";
import { onFirstInput, whenGpuKnown } from "./softwareGpu";

/**
 * The film grain of 21st.dev's "Lilac Dusk Canopy", lifted out of its shader
 * and laid over the whole page: the same per-pixel hash noise, a little
 * stronger (GRAIN), at the same resolution (at most 1.25 device pixels per CSS px),
 * re-seeded 24 times a second. The shader adds it to its colour; over the
 * page that's drawn as white where the noise is positive and black where it's
 * negative, each at the noise's own strength (premultiplied alpha). Fixed, on
 * top of everything, taking no clicks. Under reduced motion it holds still.
 */
const GRAIN = 0.07; // the original's 0.045, raised a touch: a light page shows grain less than its dusk
const FPS = 24;

const VERT = "attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}";
const FRAG = `precision highp float;
uniform float u_seed;uniform float u_grain;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  float n=h21(gl_FragCoord.xy+u_seed*101.7)+h21(gl_FragCoord.xy*1.37-u_seed*57.3)-1.0;
  float a=abs(n)*u_grain;
  gl_FragColor=vec4(vec3(n>0.0?a:0.0),a);
}`;

export default function GrainOverlay() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let soft = false;
    const start = () => {
      const gl = canvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
      });
      if (!gl) return;
      const compile = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      // The rest once the shader is built, without waiting on it (whenLinked).
      const setup = (): (() => void) | undefined => {
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const pos = gl.getAttribLocation(prog, "a_pos");
        gl.enableVertexAttribArray(pos);
        gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1f(gl.getUniformLocation(prog, "u_grain"), GRAIN);
        const uSeed = gl.getUniformLocation(prog, "u_seed");

        const resize = () => {
          const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
          const w = Math.round(window.innerWidth * dpr);
          const h = Math.round(window.innerHeight * dpr);
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
        };
        let seed = 0;
        const draw = () => {
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.uniform1f(uSeed, (seed % 97) + 0.5);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        };
        resize();
        draw();
        const onResize = () => {
          resize();
          draw();
        };
        window.addEventListener("resize", onResize);
        // Still under reduced motion, and without a graphics chip (softwareGpu).
        if (prefersReducedMotion() || soft) return () => window.removeEventListener("resize", onResize);

        let raf = 0;
        let last = 0;
        const frame = (now: number) => {
          // (Under the loading screen while it covers the page: nothing to show.)
          if (now - last >= 1000 / FPS && !loaderCovers()) {
            last = now;
            seed++;
            draw();
          }
          raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        return () => {
          cancelAnimationFrame(raf);
          window.removeEventListener("resize", onResize);
          gl.getExtension("WEBGL_lose_context")?.loseContext();
        };
      };
      return whenLinked(gl, prog, setup);
    };
    // Without a graphics chip, only once the visitor does something
    // (onFirstInput): building the shader there holds the page up.
    let stop: (() => void) | undefined;
    const forget = whenGpuKnown((s) => {
      soft = s;
      stop = s ? onFirstInput(start) : start();
    });
    return () => {
      forget();
      stop?.();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none block"
      style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", zIndex: 60 }}
    />
  );
}
