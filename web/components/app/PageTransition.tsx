import { ViewTransition, type ReactNode } from "react";

/**
 * Transition types (Next's <Link transitionTypes> / router.push(href, { transitionTypes })). Optional:
 * without one, the direction comes from the route map in lib/client/nav-direction.ts (NavDirection puts
 * it on <html data-nav>), so a link nobody tagged still moves the right way. A type, when given, wins.
 * - NAV_FORWARD: deeper into a stack: the new page slides in from the right.
 * - NAV_BACK: back up the stack: the current page slides off to the right.
 * - NAV_NONE: no animation (redirects such as router.replace after a check, so they don't play a
 *   second transition right after the first).
 * Browser Back / swipe-back never animates here (React skips view transitions on popstate; Safari
 * plays its own).
 */
export const NAV_FORWARD = "nav-forward";
export const NAV_BACK = "nav-back";
export const NAV_NONE = "nav-none";
/** Old name for opening a festival from the home list: now the same push as NAV_FORWARD. */
export const NAV_OPEN = "nav-open";

/** view-transition-class of the page coming in, by transition type ("nav-in": direction from data-nav). */
const ENTER = {
  [NAV_FORWARD]: "nav-push-in",
  [NAV_OPEN]: "nav-push-in",
  [NAV_BACK]: "nav-pop-in",
  [NAV_NONE]: "none",
  default: "nav-in",
};
/** …and of the page going out. Separate classes so the CSS can stack the moving page on top. */
const EXIT = {
  [NAV_FORWARD]: "nav-push-out",
  [NAV_OPEN]: "nav-push-out",
  [NAV_BACK]: "nav-pop-out",
  [NAV_NONE]: "none",
  default: "nav-out",
};

/**
 * Page enter / exit animation, used by the template.tsx files under app/. A template remounts when
 * its route segment changes, so its <ViewTransition> enters (new page) and exits (old page) on each
 * Link / router.push / router.replace navigation; React drives the browser's View Transitions API, and
 * the CSS lives in app/globals.css ("Page transitions"). Only the outermost template that changed
 * animates, so layouts above it (the festival theme, the offline banner) stay put. default="none": no
 * animation for anything else (Suspense reveals, refreshes, same-page updates). No wrapper element, so
 * flex-1 / h-dvh / fixed / sticky layouts are unchanged.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={ENTER} exit={EXIT} default="none">
      {children}
    </ViewTransition>
  );
}
