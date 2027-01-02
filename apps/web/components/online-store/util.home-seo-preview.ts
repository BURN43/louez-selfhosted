import { createTranslator } from "next-intl";

import {
  type StoreSeoText,
  buildAutomaticHomeSeo,
  resolveOwnHomeSeo,
} from "@/lib/storefront/util.store-seo-text";

import type { OnlineStoreEditorStore, OnlineStoreFormValues } from "./util.online-store-form";

export interface HomeSeoPreview {
  /** What the storefront writes by itself. */
  automatic: StoreSeoText;
  /** What search engines will read once saved. */
  shown: StoreSeoText;
}

/**
 * The home page's search text from the editor values as they are typed, built
 * by the storefront's own functions. It speaks the saved storefront language:
 * a language being changed shows after the save, which brings its messages.
 */
export const previewHomeSeo = (
  { identity, contact, seo }: OnlineStoreFormValues,
  store: OnlineStoreEditorStore,
): HomeSeoPreview => {
  const { locale, messages, categoryNames } = store.homeSeo;
  const t = createTranslator({ locale, messages });
  const automatic = buildAutomaticHomeSeo({
    name: identity.name.trim() || store.name,
    tagline: identity.tagline,
    description: identity.description,
    address: contact.address,
    settings: store.settings,
    categoryNames,
    locale,
    t: (key, values) => t(key, values),
  });
  const own = resolveOwnHomeSeo({ seo });

  return {
    automatic,
    shown: {
      title: own.title || automatic.title,
      description: own.description || automatic.description,
    },
  };
};

/** "https://shop.example/" as search results print it: "shop.example". */
export const getDisplayHost = (url: string): string =>
  url.replace(/^https?:\/\//, "").replace(/\/+$/, "");
