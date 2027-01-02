"use client";

import { useEffect, useState } from "react";

/** In the page's memory only: a label is no reason to store anything on the device. */
let wasFolded = false;
/** Scroll distance after which the phone label folds away. */
const FOLD_AFTER_PX = 48;

/**
 * Phones: the launcher shows its label on the first visit, then folds into a
 * bubble as soon as the customer scrolls, and stays folded until the page is loaded again.
 */
export const useAdvisorLauncherExpanded = (withLabel: boolean): boolean => {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!withLabel || wasFolded || window.scrollY >= FOLD_AFTER_PX) return;
    setExpanded(true);

    const onScroll = () => {
      if (window.scrollY < FOLD_AFTER_PX) return;
      setExpanded(false);
      wasFolded = true;
      window.removeEventListener("scroll", onScroll);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [withLabel]);

  return expanded;
};
