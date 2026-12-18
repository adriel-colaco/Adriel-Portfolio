// Set once the loading screen's curtain has gone up, so it only plays on the
// first load of a visit: coming back home (client-side or via a full page load)
// skips it. The inline script in layout.tsx reads it before the first paint and
// flags <html data-site-loaded>, which hides the server-rendered screen
// (globals.css). Kept out of SiteLoader so the server layout can import it.
export const SITE_LOADED_KEY = "site-loaded";

/** Flags the loading screen as shown for this visit (client only). */
export function markSiteLoaded() {
  markSiteOpen();
  document.documentElement.dataset.siteLoaded = "";
  try {
    sessionStorage.setItem(SITE_LOADED_KEY, "1");
  } catch {
    // Storage blocked: the flag on <html> still covers client-side navigation.
  }
}

/**
 * Whether the loading screen still covers the whole page (before its exit):
 * anything under it can skip its drawing meanwhile, as nothing of it shows.
 */
export function loaderCovers() {
  return !!document.querySelector('.site-loader[data-state="loading"]');
}

/**
 * The page is open: the loading screen has started to lift (or there's none).
 * What waited for it (the images further down the page, see ParallaxImage)
 * can load now.
 */
export function markSiteOpen() {
  const html = document.documentElement;
  if ("siteOpen" in html.dataset) return;
  html.dataset.siteOpen = "";
  window.dispatchEvent(new Event("site-open"));
}

/** Calls `fn` once the page is open (markSiteOpen): straight away if it is. */
export function onSiteOpen(fn: () => void): () => void {
  const html = document.documentElement;
  const open = () =>
    "siteOpen" in html.dataset || "siteLoaded" in html.dataset || !document.querySelector(".site-loader");
  if (open()) {
    fn();
    return () => {};
  }
  const go = () => fn();
  window.addEventListener("site-open", go, { once: true });
  return () => window.removeEventListener("site-open", go);
}
