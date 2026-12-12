import { ViewTransition, type ReactNode } from "react";

/**
 * Transition types (Next's <Link transitionTypes> / router.push(href, { transitionTypes })) that pick
 * the page animation. Untyped navigations get a short neutral cross-fade, so a link nobody tagged can
 * never slide the wrong way.
 * - NAV_FORWARD: deeper into a flow (review → artist): the new page comes in from the right.
 * - NAV_BACK: the Back buttons (RoundButton links): the previous page comes in from the left.
 * - NAV_NONE: no animation (use it for redirects such as router.replace after a check, so they don't
 *   play a second transition right after the first).
 * Browser Back / swipe-back never animates here (React skips view transitions on popstate; Safari
 * plays its own).
 */
export const NAV_FORWARD = "nav-forward";
export const NAV_BACK = "nav-back";
export const NAV_NONE = "nav-none";
/** Opening a festival from the landing list: a slower, softer cross-fade with a gentle settle. */
export const NAV_OPEN = "nav-open";

const BY_TYPE = {
  [NAV_FORWARD]: "page-forward",
  [NAV_BACK]: "page-back",
  [NAV_OPEN]: "page-open",
  [NAV_NONE]: "none",
  default: "page-fade",
};

/**
 * Page enter / exit animation, used by the template.tsx files under app/. A template remounts when
 * its route segment changes, so its <ViewTransition> enters (new page) and exits (old page) on each
 * Link / router.push navigation; React drives the browser's View Transitions API, and the CSS lives
 * in app/globals.css (.page-fade / .page-forward / .page-back). Only the outermost template that
 * changed animates. default="none": no animation for anything else (Suspense reveals, refreshes,
 * same-page updates). No wrapper element, so flex-1 / h-dvh / fixed / sticky layouts are unchanged.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={BY_TYPE} exit={BY_TYPE} default="none">
      {children}
    </ViewTransition>
  );
}
