"use client";

import dynamic from "next/dynamic";

/** The map and its library, loaded once a visitor asks for them. */
export const StoreMapLazy = dynamic(
  () => import("@/components/storefront/store-map").then((module) => module.StoreMap),
  { ssr: false },
);
