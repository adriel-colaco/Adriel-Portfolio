import { Suspense } from "react";
import { notFound } from "next/navigation";
import CaseCanvas, { CaseMoreWorks } from "@/components/CaseCanvas";
import CaseModal from "@/components/CaseModal";
import { CASES, getCase } from "@/components/cases";
import { EntranceScope } from "@/components/Entrance";

export function generateStaticParams() {
  return CASES.map((c) => ({ slug: c.slug }));
}

export const dynamicParams = false;

/**
 * A case, shown over the home (CaseModal) instead of replacing it: opened
 * from a card or straight from its URL (the home is the layout under it,
 * app/(home)).
 */
export default async function CaseModalPage(props: PageProps<"/cases/[slug]">) {
  const { slug } = await props.params;
  const data = getCase(slug);
  if (!data) notFound();
  return (
    <CaseModal
      after={
        <Suspense>
          <EntranceScope profile="blur">
            <CaseMoreWorks data={data} />
          </EntranceScope>
        </Suspense>
      }
    >
      {/* (Suspense: hydrated as tasks of their own, see HomePage.) */}
      <Suspense>
        <EntranceScope profile="blur">
          <CaseCanvas data={data} more={false} imageFirst />
        </EntranceScope>
      </Suspense>
    </CaseModal>
  );
}
