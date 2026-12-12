import type { ReactNode } from "react";
import { PageTransition } from "@/components/app/PageTransition";

/** Remounts when the page below this segment changes: plays the page transition. */
export default function Template({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
