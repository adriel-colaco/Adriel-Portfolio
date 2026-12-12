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
 * A case opened from inside the site: intercepted and shown over the page it
 * was opened from (CaseModal), instead of replacing it. Its URL is the case's
 * own, so a refresh or a shared link opens the full page (app/cases/[slug]).
 */
export default async function CaseModalPage(props: PageProps<"/cases/[slug]">) {
  const { slug } = await props.params;
  const data = getCase(slug);
  if (!data) notFound();
  return (
    <CaseModal
      after={
        <EntranceScope profile="blur">
          <CaseMoreWorks data={data} />
        </EntranceScope>
      }
    >
      <EntranceScope profile="blur">
        <CaseCanvas data={data} more={false} imageFirst />
      </EntranceScope>
    </CaseModal>
  );
}
