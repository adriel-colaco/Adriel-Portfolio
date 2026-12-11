/**
 * The home's options. The home ships the canopy: sunlight through leaves fixed
 * behind the page (CanopyLight) and film grain over it (GrainOverlay), the hero
 * scrolling away a little slower than the page. HOME_V1 — the blue and orange
 * glow at the top instead — is kept one flag away; so is the hero pinned and
 * blurring away under the cards (PinnedFade's `pinned` mode).
 */
export type HomeVariant = { glow: boolean; pinnedHero: boolean; canopy?: boolean };

export const HOME_V1: HomeVariant = { glow: true, pinnedHero: false };

/** The home: sunlight through leaves (CanopyLight) instead of the glow. */
export const HOME_CANOPY: HomeVariant = { glow: false, pinnedHero: false, canopy: true };
