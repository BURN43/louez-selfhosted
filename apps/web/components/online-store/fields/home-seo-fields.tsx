"use client";

import { useStore } from "@tanstack/react-form";
import { useTranslations } from "next-intl";

import { withForm } from "@/hooks/form/form";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import {
  SEARCH_DESCRIPTION_LENGTH,
  SEARCH_TITLE_LENGTH,
} from "@/lib/storefront/util.store-seo-text";

import { SKETCH_PALETTE } from "../sketch/sketch-palette";
import { SketchSearchResult } from "../sketch/sketch-search-result";
import { getDisplayHost, previewHomeSeo } from "../util.home-seo-preview";
import {
  type OnlineStoreEditorStore,
  onlineStoreFormOptions,
  onlineStoreSectionProps,
} from "../util.online-store-form";

/**
 * The home page's search title and description. Left empty, each shows the
 * automatic text as its placeholder. The result they make follows underneath
 * on a phone, where the editor's preview is behind a button.
 */
export const HomeSeoFields = withForm({
  ...onlineStoreFormOptions,
  props: onlineStoreSectionProps<{ store: OnlineStoreEditorStore }>(),
  render: ({ form, store }) => {
    const t = useTranslations("dashboard.onlineStore.seo.homeResult");
    const values = useStore(form.store, (state) => state.values);
    const { getAbsoluteUrl } = useStorefrontUrl(store.slug);
    const { automatic, shown } = previewHomeSeo(values, store);
    const hint = (value: string, visible: number) =>
      value.trim() ? t("count", { count: value.trim().length, visible }) : t("automatic");

    return (
      <>
        <form.AppField name="seo.homeTitle">
          {(field) => (
            <field.Input
              label={t("titleLabel")}
              placeholder={automatic.title}
              description={hint(field.state.value, SEARCH_TITLE_LENGTH)}
              autoComplete="off"
            />
          )}
        </form.AppField>

        <form.AppField name="seo.homeDescription">
          {(field) => (
            <field.Textarea
              label={t("descriptionLabel")}
              placeholder={automatic.description}
              description={hint(field.state.value, SEARCH_DESCRIPTION_LENGTH)}
              rows={4}
            />
          )}
        </form.AppField>

        <div aria-hidden className="lg:hidden">
          <SketchSearchResult
            palette={SKETCH_PALETTE.light}
            name={values.identity.name.trim() || store.name}
            host={getDisplayHost(getAbsoluteUrl())}
            icon={values.identity.faviconUrl ?? values.identity.logoUrl}
            title={shown.title}
            description={shown.description}
          />
        </div>
      </>
    );
  },
});
