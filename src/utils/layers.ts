import { useEffect, useRef } from "react";

/**
 * Makes the phone's Back button close the top sheet instead of leaving the page.
 *
 * While any sheet is open, one extra history entry ("guard") with the same URL
 * sits on top. Back pops the guard, and the top sheet decides what to do. The
 * guard is reconciled after a tick, so replacing one sheet with another never
 * races with an asynchronous history.back().
 */
interface Layer {
  close: () => void;
}
const layers: Layer[] = [];
let ignoreNextPop = false;
let guardUrl = "";
let scheduled = false;

const onGuard = () => {
  try {
    return Boolean((window.history.state as { givvyLayer?: boolean } | null)?.givvyLayer);
  } catch {
    return false;
  }
};
function reconcile() {
  scheduled = false;
  try {
    if (layers.length && !onGuard()) {
      window.history.pushState({ ...window.history.state, givvyLayer: true }, "");
      guardUrl = window.location.href;
    } else if (!layers.length && onGuard()) {
      ignoreNextPop = true;
      window.history.back();
    }
  } catch {
    /* Embedded browsers may forbid history changes; sheets still close normally. */
  }
}
function schedule() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(reconcile, 0);
}
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    if (ignoreNextPop) {
      ignoreNextPop = false;
      // A page may sit right under a leftover guard: skip that one as well.
      schedule();
      return;
    }
    // A hash link or a typed address is a real navigation, not Back.
    if (layers.length && window.location.href === guardUrl && !onGuard())
      layers[layers.length - 1].close();
    schedule();
  });
  // A reload can leave the guard on top while no sheet is open.
  schedule();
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
      schedule();
    };
  }, [active]);
  return () => layers[layers.length - 1] === layer.current;
}
