"use client";

import { useEffect } from "react";

/** What gets the press state (globals.css, [data-pressed]) and the tap haptic. */
const PRESSABLE = 'button, a[href], [role="button"], summary, input[type="button"], input[type="submit"]';
/** The innermost interactive thing under the finger decides; if it is one of OPT_OUT, nothing presses
 *  (a slider or trim handle inside a pressable card doesn't press the card). */
const INTERACTIVE = `${PRESSABLE}, input, select, textarea, [role="slider"], .no-callout, .trim-handle, [data-no-press]`;
const OPT_OUT =
  ':disabled, [aria-disabled="true"], [role="slider"], .no-callout, .trim-handle, [data-no-press], select, textarea, input:not([type="button"], [type="submit"])';

/** Round icon buttons (GLASS in components/festival/RoundButton.tsx) press on touch down. */
const ROUND = "press-round";
/** Everything else waits this long on touch (a scroll starting on a card doesn't flash it). */
const TOUCH_DELAY_MS = 50;
/** A pressed state stays at least this long, so a quick tap (and the page snapshot taken right
 *  after a link tap, which fades out with the page) still shows it. */
const MIN_PRESS_MS = 110;
/** Finger travel that cancels a not-yet-shown press (it is a scroll or a drag). */
const CANCEL_PX = 10;
/** A shown press lets go when the finger leaves the element by more than this; comes back on return. */
const SLOP_PX = 24;

type Press = {
  el: Element;
  x: number;
  y: number;
  shownAt: number; // 0 until shown
  showTimer: number;
  inside: boolean;
};

function pressTarget(target: EventTarget | null): Element | null {
  const el = target instanceof Element ? target.closest(INTERACTIVE) : null;
  if (!el || el.matches(OPT_OUT) || !el.matches(PRESSABLE)) return null;
  return el;
}

function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

const stop = (e: Event) => e.stopPropagation();

/**
 * iOS 18+ haptic tick, best effort: Safari has no navigator.vibrate, but toggling a native switch
 * (<input type="checkbox" switch>) through its <label> inside a user gesture plays the system haptic.
 * The label lives in <head> for one synchronous call: never rendered (display none), hidden from
 * assistive tech, not focusable; its click events are stopped so no document listener (click-outside
 * handlers) sees them. Older iOS: a no-op.
 */
function iosTick() {
  const label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  label.append(input);
  label.addEventListener("click", stop);
  document.head.append(label);
  try {
    label.click();
  } finally {
    label.remove();
  }
}

/**
 * Press feedback for every button / link, mounted once in the root layout.
 *
 * Visual: sets data-pressed on the pressed element (globals.css styles it). Driven by pointer events
 * rather than :active because iOS applies :active late (or not at all inside the React tree without a
 * touchstart listener) and drops it the instant the finger lifts, which a link tap then hides behind
 * the page transition. Round icon buttons press on touch down; other elements after TOUCH_DELAY_MS;
 * every press is held at least MIN_PRESS_MS.
 *
 * Haptic, on click (after the finger lifts, so starting a scroll on a button never buzzes): Android
 * navigator.vibrate(8); iOS the switch trick above. Touch taps only; never throws.
 */
export function PressHaptics() {
  useEffect(() => {
    const presses = new Map<number, Press>();
    const hideTimers = new Map<Element, number>();
    let lastTouchDown = -Infinity;

    const show = (el: Element) => {
      const t = hideTimers.get(el);
      if (t !== undefined) {
        clearTimeout(t);
        hideTimers.delete(el);
      }
      el.setAttribute("data-pressed", "");
    };
    const hide = (el: Element) => el.removeAttribute("data-pressed");

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") lastTouchDown = performance.now();
      else if (e.button !== 0) return;
      const el = pressTarget(e.target);
      if (!el) return;
      const p: Press = { el, x: e.clientX, y: e.clientY, shownAt: 0, showTimer: 0, inside: true };
      if (e.pointerType === "mouse" || el.classList.contains(ROUND)) {
        show(el);
        p.shownAt = performance.now();
      } else {
        p.showTimer = window.setTimeout(() => {
          p.showTimer = 0;
          show(el);
          p.shownAt = performance.now();
        }, TOUCH_DELAY_MS);
      }
      const old = presses.get(e.pointerId);
      if (old) clearTimeout(old.showTimer);
      presses.set(e.pointerId, p);
    };

    const onMove = (e: PointerEvent) => {
      const p = presses.get(e.pointerId);
      if (!p) return;
      if (!p.shownAt) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > CANCEL_PX) {
          clearTimeout(p.showTimer);
          presses.delete(e.pointerId);
        }
        return;
      }
      const r = p.el.getBoundingClientRect();
      const inside =
        e.clientX >= r.left - SLOP_PX &&
        e.clientX <= r.right + SLOP_PX &&
        e.clientY >= r.top - SLOP_PX &&
        e.clientY <= r.bottom + SLOP_PX;
      if (inside === p.inside) return;
      p.inside = inside;
      if (inside) show(p.el);
      else hide(p.el);
    };

    const onUp = (e: PointerEvent) => {
      const p = presses.get(e.pointerId);
      if (!p) return;
      presses.delete(e.pointerId);
      clearTimeout(p.showTimer);
      if (!p.inside) return;
      const now = performance.now();
      if (!p.shownAt) {
        show(p.el);
        p.shownAt = now;
      }
      const el = p.el;
      const wait = p.shownAt + MIN_PRESS_MS - now;
      if (wait <= 0) hide(el);
      else hideTimers.set(el, window.setTimeout(() => {
        hideTimers.delete(el);
        hide(el);
      }, wait));
    };

    const onCancel = (e: PointerEvent) => {
      const p = presses.get(e.pointerId);
      if (!p) return;
      presses.delete(e.pointerId);
      clearTimeout(p.showTimer);
      hide(p.el);
    };

    const clearAll = () => {
      for (const p of presses.values()) {
        clearTimeout(p.showTimer);
        hide(p.el);
      }
      presses.clear();
      for (const [el, t] of hideTimers) {
        clearTimeout(t);
        hide(el);
      }
      hideTimers.clear();
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") clearAll();
    };

    const canVibrate = typeof navigator.vibrate === "function";
    const ios = !canVibrate && isIOS();
    const onClick = (e: MouseEvent) => {
      if (performance.now() - lastTouchDown > 1000) return; // mouse / keyboard clicks: no haptic
      if (!pressTarget(e.target)) return;
      try {
        if (canVibrate) navigator.vibrate(8);
        else if (ios) iosTick();
      } catch {
        // blocked (no user activation, a permissions policy) or unsupported: ignore
      }
    };

    // iOS Safari only applies :active (keyboard / any `active:` utility) with a touchstart listener.
    const noop = () => {};
    const opts = { capture: true, passive: true } as const;
    document.addEventListener("touchstart", noop, { passive: true });
    document.addEventListener("pointerdown", onDown, opts);
    document.addEventListener("pointermove", onMove, opts);
    document.addEventListener("pointerup", onUp, opts);
    document.addEventListener("pointercancel", onCancel, opts);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", clearAll);
    if (canVibrate || ios) document.addEventListener("click", onClick, opts);

    return () => {
      document.removeEventListener("touchstart", noop);
      document.removeEventListener("pointerdown", onDown, opts);
      document.removeEventListener("pointermove", onMove, opts);
      document.removeEventListener("pointerup", onUp, opts);
      document.removeEventListener("pointercancel", onCancel, opts);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", clearAll);
      if (canVibrate || ios) document.removeEventListener("click", onClick, opts);
      clearAll();
    };
  }, []);
  return null;
}
