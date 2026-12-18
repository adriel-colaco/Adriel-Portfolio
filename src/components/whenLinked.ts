/**
 * Runs `setup` once a WebGL program has finished linking, without ever
 * waiting on it: where the browser builds shaders off the main thread
 * (KHR_parallel_shader_compile) it checks back each frame instead of asking
 * for the result straight away, which would block the page until the build is
 * done — seconds on a software GPU. Returns the effect's cleanup: setup's own
 * once it has run, or else dropping the wait and the context.
 */
export function whenLinked(
  gl: WebGLRenderingContext,
  prog: WebGLProgram,
  setup: () => (() => void) | undefined,
): () => void {
  const ext = gl.getExtension("KHR_parallel_shader_compile");
  let raf = 0;
  let cleanup: (() => void) | undefined;
  const go = () => {
    raf = 0;
    if (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) {
      raf = requestAnimationFrame(go);
      return;
    }
    cleanup = setup();
  };
  go();
  return () => {
    cancelAnimationFrame(raf);
    if (cleanup) cleanup();
    else gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
