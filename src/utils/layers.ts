import { useEffect, useRef } from "react";

/**
 * Makes the phone's Back button close the top sheet instead of leaving the page.
 *
 * Opening a sheet puts one extra history entry ("guard") with the same URL on
 * top. Back pops the guard, and the top sheet decides what to do. When a sheet
 * is closed another way, the guard stays where it is and the next Back skips it.
 * Removing it at once would need an asynchronous history.back(), which can undo
 * a navigation that starts in the same instant.
 */
interface Layer {
  close: () => void;
}
const layers: Layer[] = [];
let guardUrl = "";
let wasOnGuard = false;
let scheduled = false;

const onGuard = () => {
  try {
    return Boolean((window.history.state as { givvyLayer?: boolean } | null)?.givvyLayer);
  } catch {
    return false;
  }
};
function remember() {
  wasOnGuard = onGuard();
  if (wasOnGuard) guardUrl = window.location.href;
}
/** Runs after a tick, so replacing one sheet with another needs one guard. */
function protect() {
  scheduled = false;
  if (!layers.length) return;
  try {
    if (!onGuard()) window.history.pushState({ ...window.history.state, givvyLayer: true }, "");
    remember();
  } catch {
    /* Embedded browsers may forbid history changes; sheets still close normally. */
  }
}
function schedule() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(protect, 0);
}
if (typeof window !== "undefined") {
  remember();
  window.addEventListener("popstate", () => {
    // A hash link or a typed address is a real navigation, not Back from a guard.
    const leftGuard = wasOnGuard && !onGuard() && window.location.href === guardUrl;
    remember();
    if (layers.length) {
      if (leftGuard) layers[layers.length - 1].close();
      schedule();
    } else if (leftGuard) {
      // The sheet is long closed, so this Back was meant for the page itself.
      window.history.back();
    }
  });
}

/** Registers a sheet; returns a check for "am I the top one" (Escape, Tab). */
export function useLayer(close: () => void, active = true) {
  const layer = useRef<Layer>({ close });
  layer.current.close = close;
  useEffect(() => {
    if (!active) return;
    const own = layer.current;
    layers.push(own);
    schedule();
    return () => {
      layers.splice(layers.indexOf(own), 1);
    };
  }, [active]);
  return () => layers[layers.length - 1] === layer.current;
}
