"use client";

import { useEffect, useRef } from "react";

/** Wider than this an overlay is a side panel or a dialog, not a screen of its own. */
const PHONE_QUERY = "(max-width: 1023px)";
/** Long enough for a navigation that follows the closing to take the entry over. */
const CLEANUP_DELAY_MS = 300;
const ENTRY_KEY = "__storefrontOverlay";

/** Closers of the open overlays, the topmost last. */
const closers: Array<() => void> = [];
let cleanup: ReturnType<typeof setTimeout> | undefined;
/** The next `popstate` is the hook's own step back: nobody else hears of it. */
let isOwnStep = false;

const isOverlayEntry = () =>
  Boolean((window.history.state as Record<string, unknown> | null)?.[ENTRY_KEY]);

/**
 * The router never sees these steps: an overlay's entry has the address of the
 * page under it, so there is nothing for it to load.
 */
const handlePopState = (event: PopStateEvent) => {
  if (isOwnStep) {
    isOwnStep = false;
    event.stopImmediatePropagation();
    return;
  }
  const close = closers.pop();
  if (!close) return;
  event.stopImmediatePropagation();
  close();
};

/**
 * On phones, the back button (or the back swipe) closes an open menu, sheet or
 * cart instead of leaving the page. The overlay adds one history entry and
 * takes it back when it closes another way.
 */
export const useCloseOnBack = (isOpen: boolean, close: () => void) => {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!isOpen || !window.matchMedia(PHONE_QUERY).matches) return;

    const closer = () => closeRef.current();
    let isLeaving = false;
    // A link inside the overlay navigates away: its page follows this entry.
    const handleClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("a[href]")) isLeaving = true;
    };

    clearTimeout(cleanup);
    if (closers.length === 0) window.addEventListener("popstate", handlePopState, true);
    // The entry of an overlay that has just closed serves the next one.
    if (closers.length > 0 || !isOverlayEntry()) {
      window.history.pushState({ ...window.history.state, [ENTRY_KEY]: true }, "");
    }
    closers.push(closer);
    document.addEventListener("click", handleClick, true);

    return () => {
      document.removeEventListener("click", handleClick, true);
      const index = closers.indexOf(closer);
      const closedByBack = index === -1;
      if (!closedByBack) closers.splice(index, 1);

      cleanup = setTimeout(() => {
        if (!closedByBack && !isLeaving && isOverlayEntry()) {
          isOwnStep = true;
          window.history.back();
          // `popstate` follows within the same task queue; then the listener can go.
          setTimeout(() => {
            isOwnStep = false;
            if (closers.length === 0) window.removeEventListener("popstate", handlePopState, true);
          }, CLEANUP_DELAY_MS);
        } else if (closers.length === 0) {
          window.removeEventListener("popstate", handlePopState, true);
        }
      }, CLEANUP_DELAY_MS);
    };
  }, [isOpen]);
};
