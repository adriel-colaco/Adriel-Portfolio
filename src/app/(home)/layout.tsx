import HomePage from "@/components/HomePage";
import { HOME_CANOPY } from "@/components/homeVariants";

/**
 * The home, as a layout: it stays mounted while a case opens over it and
 * closes again (app/@modal), whether the case was opened from a card or by its
 * own link. Sunlight through leaves behind the page, film grain over it.
 */
export default function HomeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <HomePage variant={HOME_CANOPY} />
      {children}
    </>
  );
}
