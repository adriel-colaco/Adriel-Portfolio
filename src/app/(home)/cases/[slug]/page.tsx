import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CASES, getCase } from "@/components/cases";

export function generateStaticParams() {
  return CASES.map((c) => ({ slug: c.slug }));
}

// Only the cases listed in cases.ts exist.
export const dynamicParams = false;

export async function generateMetadata(props: PageProps<"/cases/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const data = getCase(slug);
  if (!data) return {};
  return { title: `${data.title} — Adriel Colaço`, description: data.summary.split("\n\n")[0] };
}

/**
 * A case's own URL: the home stays underneath (its layout) and the case opens
 * over it as the modal (app/@modal/cases/[slug]), even from a shared link.
 */
export default async function CasePage(props: PageProps<"/cases/[slug]">) {
  const { slug } = await props.params;
  if (!getCase(slug)) notFound();
  return null;
}
