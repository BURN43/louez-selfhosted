import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

import type { OnlineStoreDevice } from "../online-store.constants";
import { previewHomeSeo } from "../util.home-seo-preview";
import type { OnlineStoreEditorStore, OnlineStoreFormValues } from "../util.online-store-form";
import type { SketchPalette } from "./sketch-palette";
import { SketchSearchResult } from "./sketch-search-result";

interface SketchSeoPageProps {
  palette: SketchPalette;
  device: OnlineStoreDevice;
  values: OnlineStoreFormValues;
  store: OnlineStoreEditorStore;
  name: string;
  /** The public host. */
  host: string;
}

/**
 * Not a storefront page but what search engines and messaging apps make of
 * it: a Google result and a share card at their real sizes, both built
 * from the same texts and images as the home page, so the favicon, the
 * title, the description and the photo are checked where they end up.
 */
export const SketchSeoPage = ({
  palette: p,
  device,
  values,
  store,
  name,
  host,
}: SketchSeoPageProps) => {
  const t = useTranslations("dashboard.onlineStore.sketch");
  const { identity, home, seo } = values;
  const phone = device === "phone";
  const { title, description } = previewHomeSeo(values, store).shown;
  const icon = identity.faviconUrl ?? identity.logoUrl;
  const image = seo.shareImageUrl ?? home.heroImages[0] ?? null;

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-2xl flex-col gap-[calc(var(--space-xxl)*5/3)]",
        phone
          ? "px-xl py-[calc(var(--space-xxl)*4/3)]"
          : "px-[calc(var(--space-xxl)*4/3)] py-[calc(var(--space-xxl)*2)]",
      )}
      data-slot="sketch-seo"
    >
      <section className="flex flex-col gap-l">
        <p className={cn("text-body-s font-medium tracking-wider uppercase", p.textSoft)}>
          {t("googleResult")}
        </p>
        <SketchSearchResult
          palette={p}
          name={name}
          host={host}
          icon={icon}
          title={title}
          description={description}
        />
      </section>

      <section className="flex flex-col gap-l">
        <p className={cn("text-body-s font-medium tracking-wider uppercase", p.textSoft)}>
          {t("shareCard")}
        </p>
        <div className={cn("overflow-hidden corner-xl edge-s", p.line, p.surface)}>
          <div className={cn("relative aspect-[1.91/1]", p.fillSoft)}>
            {image ? (
              <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className={cn("text-body-m", p.textSoft)}>{t("noShareImage")}</span>
              </div>
            )}
          </div>
          <div className={cn("flex flex-col gap-xs edge-t-s p-xl", p.line)}>
            <span className={cn("truncate text-body-s uppercase", p.textSoft)}>{host}</span>
            <span className={cn("truncate text-body-l font-heavy", p.text)}>{title}</span>
            {description ? (
              <span className={cn("line-clamp-1 text-body-m", p.textSoft)}>{description}</span>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
};
