/**
 * The portfolio's projects, as shown on their cards: name, cover image and
 * tags. The case pages' "More works" pull their cards from here by name.
 */
import type { CSSProperties } from "react";
import type { Seal } from "./Seals";

export type Project = {
  name: string;
  image: string;
  tags: string[];
  objectPosition?: string;
  /** Its case page, when it has one. */
  href?: string;
  /** Ribbons hung from the card's top-right corner. */
  seals?: Seal[];
};

// The OnProfit card's seals ("Gr" and "Ai"): the Behance galleries that
// featured it, as Behance names them in English (shown on hover; add `date` to show when).
export const ONPROFIT_SEALS: Seal[] = [
  { label: "Gr", bg: "#a89160", fg: "#ffffff", feature: "Branding" },
  { label: "Ai", bg: "#2e0502", fg: "#f19f39", feature: "Illustrator" },
];

export const PROJECTS: Project[] = [
  {
    name: "OnProfit",
    image: "/projects/onprofit.webp",
    tags: ["UX/UI", "3D", "Art Direction"],
    href: "/cases/onprofit",
    seals: ONPROFIT_SEALS,
  },
  { name: "FTD Educação", image: "/projects/ftd.jpg", tags: ["UX/UI"], objectPosition: "center top" },
  { name: "Heineken", image: "/projects/heineken.jpg", tags: ["UX/UI"] },
  { name: "TCL SEMP", image: "/projects/tcl-semp-cover-v4.webp", tags: ["UX/UI"], href: "/cases/tcl-semp" },
  { name: "Farol Santander", image: "/projects/farol.jpg", tags: ["UX/UI"], objectPosition: "center bottom" },
  { name: "Hungara Lanches", image: "/projects/hungara.jpg", tags: ["UX/UI", "Illustration"] },
  { name: "Holly Bakehouse", image: "/projects/holly-bakehouse-cover-v2.webp", tags: ["Illustration", "Logo Design"], href: "/cases/holly-bakehouse" },
  { name: "Trivium", image: "/projects/trivium.jpg", tags: ["UX/UI", "Illustration"], objectPosition: "center top" },
  { name: "Remapp", image: "/projects/remapp-cover-v4.webp", tags: ["3D", "Illustration"], href: "/cases/remapp" },
];

// A card's tags: small mono labels on the page's own off-white — kept quiet so
// they read as labels, not buttons. One set per canvas (design px on the 1440 desktop frame
// and the 360 mobile one): label size, pill padding [inline, block], the gap
// between pills, the box's inset from the image's corner, and the width they
// wrap within (inset included), as Figma's "Tags container" does — short pairs
// share a row, but a third tag like OnProfit's "Art Direction" drops to its own.
// The tags sit as far from the image's edges as from each other (`inset` =
// `gap`). `maxWidth` is the box's, inset included: it sets where they wrap.
export const TAGS = {
  desktop: { size: 13, pad: [12, 7], gap: 5, inset: 5, maxWidth: 210 },
  mobile: { size: 11, pad: [9, 6], gap: 4, inset: 4, maxWidth: 173 },
} as const;
export type TagsVariant = keyof typeof TAGS;

type Unit = (px: number) => string;

/**
 * A tag's style (pair it with the tag classes). Its shape follows its place in
 * the row, in turn: the 1st square, the 2nd fully round, the 3rd with pointed
 * ends (an arrow-like label), then again. The pointed one gets a little more
 * room at the sides so its label stays clear of the points.
 */
export function tagStyle(unit: Unit, variant: TagsVariant, index = 0): CSSProperties {
  const { size, pad } = TAGS[variant];
  const base: CSSProperties = { paddingBlock: unit(pad[1]), fontSize: unit(size), letterSpacing: "-0.03em" };
  const shape = index % 3;
  if (shape === 1) return { ...base, paddingInline: unit(pad[0]), borderRadius: "9999px" };
  if (shape === 2) {
    const point = (size + 2 * pad[1]) / 2; // as deep as half the tag's height: a right-angled tip
    const p = unit(point);
    return {
      ...base,
      paddingInline: unit(pad[0] + point * 0.6),
      clipPath: `polygon(${p} 0, calc(100% - ${p}) 0, 100% 50%, calc(100% - ${p}) 100%, ${p} 100%, 0 50%)`,
    };
  }
  return { ...base, paddingInline: unit(pad[0]) };
}

/** The tags box's style: pinned to the image's bottom-left, wrapping in rows. */
export function tagsBoxStyle(unit: Unit, variant: TagsVariant): CSSProperties {
  const { gap, inset, maxWidth } = TAGS[variant];
  return { maxWidth: unit(maxWidth), padding: unit(inset), gap: unit(gap) };
}

// Cover images' aspect ratios (width / height), so their cards can ask for a
// big enough file (see ParallaxImage). Most covers are 1920×1726 exports; list
// any that differ here.
const COVER_ASPECT = 1920 / 1726;
const COVER_ASPECTS: Record<string, number> = {
  "/projects/onprofit.webp": 1948 / 2000,
  "/projects/tcl-semp-cover-v4.webp": 1920 / 1502,
  "/projects/holly-bakehouse-cover-v2.webp": 1333 / 2000,
  "/projects/remapp-cover-v4.webp": 1920 / 1502,
};
export const coverAspect = (src: string) => COVER_ASPECTS[src] ?? COVER_ASPECT;

// "See all projects" under the home's cards: hidden for now (there's no
// projects page yet). The layouts keep its spot; flip this to bring it back.
export const SHOW_SEE_ALL = false;

// Projects left off the home's cards for now (their cases aren't ready). The
// canvases close the gap: whatever follows the cards moves up to the last row
// still shown. Empty it to show them again.
export const HIDDEN_PROJECTS: string[] = ["Trivium", "FTD Educação"];
export const isShown = (card: { name: string }) => !HIDDEN_PROJECTS.includes(card.name);

// Projects shown on the home as work in progress: the cover blurred, a single
// blue "Work in Progress" tag in place of their own, and no link or hover (nor
// the project cursor's badge) until their cases are in.
export const WIP_PROJECTS: string[] = ["Farol Santander", "Hungara Lanches"];
export const isWip = (card: { name: string }) => WIP_PROJECTS.includes(card.name);
export const WIP_LABEL = "Work in Progress";
// The "Work in Progress" pill, a size up from the cards' tags (label and padding).
export const WIP_TAG_SCALE = 1.25;

export const projectByName = (name: string) => PROJECTS.find((p) => p.name === name);
