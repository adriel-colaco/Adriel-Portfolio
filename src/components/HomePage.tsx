import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import GradualBlur from "@/components/GradualBlur";
import DesktopCanvas from "@/components/DesktopCanvas";
import MobileCanvas from "@/components/MobileCanvas";
import TabletCanvas from "@/components/TabletCanvas";
import FooterReveal from "@/components/FooterReveal";
import SiteLoader from "@/components/SiteLoader";
import CanopyLight from "@/components/CanopyLight";
import GrainOverlay from "@/components/GrainOverlay";
import { EntranceScope } from "@/components/Entrance";
import type { HomeVariant } from "@/components/homeVariants";

/**
 * The home. Every entrance plays React Bits' Blur Text instead of the mask
 * rise, and the hero's changing word swaps letter by letter in the same move
 * instead of typing (the "blur" entrance profile: globals.css + Entrance.tsx).
 * `variant` picks v1 or v2 (homeVariants.ts).
 *
 * Each layout and the footer sit in their own Suspense boundary: nothing in
 * them ever suspends, but React then brings each to life (hydrates it) as a
 * task of its own instead of the whole page in one long one that holds up
 * the browser. The markup and what shows are the same.
 */
export default function HomePage({ variant }: { variant: HomeVariant }) {
  return (
    <EntranceScope profile="blur">
      {/* Quick loading screen; lifts like a curtain, then the entrances play */}
      <SiteLoader />
      {/* Sunlight through leaves, fixed behind the whole page */}
      {variant.canopy && (
        <CanopyLight
          className="canopy-light-fixed"
          style={{ position: "fixed", inset: 0, width: "100%", height: "100lvh", zIndex: -1 }}
        />
      )}
      {/* …and its film grain over the whole page, content included */}
      {variant.canopy && <GrainOverlay />}
      <Navbar />
      {/* The page blurs out softly under the header */}
      <GradualBlur />

      {/* Landscape tablets + desktop: pixel-exact 1440px Figma canvas, scaled proportionally */}
      <Suspense>
        <DesktopCanvas variant={variant} />
      </Suspense>

      {/* Portrait tablets: the desktop canvas on 2 columns (820px frame) */}
      <Suspense>
        <TabletCanvas variant={variant} />
      </Suspense>

      {/* Phones: pixel-exact 360px Figma mobile canvas, scaled proportionally */}
      <main className="landscape-tablet:hidden">
        <Suspense>
          <MobileCanvas variant={variant} />
        </Suspense>
      </main>

      {/* Fullscreen footer — floods in as a blue circle swelling out of the
          point where the hand-drawn line ends, once the line finishes drawing. */}
      <Suspense>
        <FooterReveal />
      </Suspense>
    </EntranceScope>
  );
}
