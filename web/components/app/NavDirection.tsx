"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { navDirection } from "@/lib/client/nav-direction";

/**
 * Puts the direction of the page change that is happening on <html data-nav="forward|back|fade">
 * (lib/client/nav-direction.ts), where the page transition CSS (app/globals.css) picks it up. Mounted
 * once in the root layout. A layout effect: it runs in the same commit as the new page, inside the
 * view transition's update, before the browser builds the ::view-transition pseudo-elements that read
 * the attribute. Next writes the new URL to history in an insertion effect, so location is already the
 * new one here.
 */
export function NavDirection() {
  const pathname = usePathname();
  const prev = useRef<string | null>(null);
  useLayoutEffect(() => {
    const here = window.location.pathname + window.location.search;
    if (prev.current !== null && prev.current !== here) {
      document.documentElement.dataset.nav = navDirection(prev.current, here);
    }
    prev.current = here;
  }, [pathname]);
  return null;
}
