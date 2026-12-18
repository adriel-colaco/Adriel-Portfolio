"use client";

import { preload } from "react-dom";

export type LeadImage = { href: string; srcSet: string; sizes: string; media: string };

/**
 * Preloads a case's first image (CaseCanvas). A client component on purpose:
 * a server one's preload travels as a hint with the page's data, so the home
 * prefetching a case's link would fetch its image too, opened or not. Here it
 * runs only where the case is actually drawn (into the page's head when it's
 * loaded straight from its link).
 */
export default function CaseLeadPreload({ images }: { images: LeadImage[] }) {
  for (const { href, srcSet, sizes, media } of images)
    preload(href, { as: "image", imageSrcSet: srcSet, imageSizes: sizes, fetchPriority: "high", media });
  return null;
}
