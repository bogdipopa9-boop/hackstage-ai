import type { ReactNode } from "react";
import { FlowPrefetch } from "@/components/app/FlowPrefetch";
import { PageTransition } from "@/components/app/PageTransition";

/** Remounts when the page below this segment changes: plays the page transition. */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <>
      <FlowPrefetch />
      <PageTransition>{children}</PageTransition>
    </>
  );
}
