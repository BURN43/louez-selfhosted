"use client";

import { type RefObject, useEffect, useState } from "react";

/**
 * The sticky header covers 60px of the top. Everything below the screen counts
 * as in view: a jump straight past the element then still reports it.
 */
const OBSERVED_AREA = "-60px 0px 1000000px 0px";

/** True once the element has left the screen upwards, never while it is still to come. */
export const useScrolledPast = (ref: RefObject<HTMLElement | null>): boolean => {
  const [isPast, setIsPast] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setIsPast(!entry.isIntersecting && entry.boundingClientRect.top < 60);
      },
      { rootMargin: OBSERVED_AREA },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return isPast;
};
