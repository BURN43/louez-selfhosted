import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircle2Icon,
  LayersIcon,
  MailIcon,
  MapPinIcon,
  PackageIcon,
  PhoneIcon,
  ShieldCheckIcon,
  StarIcon,
  TruckIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { cn, stripHtml } from "@louez/utils";

import { resolveStoreHeroHeading } from "@/lib/utils/util.store-hero";

import type { OnlineStoreDevice } from "../online-store.constants";
import {
  type OnlineStoreEditorStore,
  type OnlineStoreFormValues,
  getContrastColor,
} from "../util.online-store-form";
import { SketchBar } from "./sketch-bar";
import { SketchContactRow } from "./sketch-contact-row";
import { SKETCH_TRANSITION, type SketchPalette } from "./sketch-palette";

interface SketchHomePageProps {
  palette: SketchPalette;
  device: OnlineStoreDevice;
  values: OnlineStoreFormValues;
  name: string;
  categories: OnlineStoreEditorStore["categories"];
  reduceMotion: boolean;
}

const PRODUCTS = [0, 1, 2, 3] as const;
const REVIEW_CARDS = [0, 1, 2] as const;
const STARS = [0, 1, 2, 3, 4] as const;
const REASSURANCE_ICONS = [CheckCircle2Icon, ShieldCheckIcon, TruckIcon] as const;

/**
 * The home page drawn at the storefront's own sizes: title, photo and
 * period button, the category tiles, products, the reviews, the location
 * block. Real photos and words where they carry meaning, bars the size of
 * the text everywhere else.
 */
export const SketchHomePage = ({
  palette: p,
  device,
  values,
  name,
  categories,
  reduceMotion,
}: SketchHomePageProps) => {
  const t = useTranslations("storefront");
  const { identity, home, contact } = values;
  const phone = device === "phone";
  const photo = home.heroImages[0];
  const primary = identity.primaryColor;
  const onPrimary = getContrastColor(primary) === "white" ? "#ffffff" : "#111111";
  const tagline = stripHtml(identity.tagline).trim();
  const transition = reduceMotion ? { duration: 0 } : SKETCH_TRANSITION;
  const gutter = phone ? "px-xl" : "px-12";
  const heading = resolveStoreHeroHeading({
    heroHeading: home.heroHeading,
    storeName: name,
    categoryNames: categories.map((category) => category.name),
  });

  const practicalInfo = (
    <div className="flex flex-wrap items-center gap-x-xxl gap-y-l">
      <span className="flex items-center gap-m">
        <span className="size-2 corner-full bg-emerald-500" />
        <SketchBar className={cn("h-2.5 w-20", p.ink)} />
      </span>
      {home.showReviews ? (
        <span className="flex items-center gap-s">
          <StarIcon className="size-4 fill-amber-400 text-amber-400" />
          <SketchBar className={cn("h-2.5 w-8", p.ink)} />
        </span>
      ) : null}
      {home.showReassurance
        ? REASSURANCE_ICONS.map((Icon, index) => (
            <span key={index} className="inline-flex items-center gap-s">
              <Icon className="size-4 shrink-0" />
              <SketchBar className={cn("h-2.5", index === 1 ? "w-24" : "w-28", p.ink)} />
            </span>
          ))
        : null}
    </div>
  );

  const hero = (
    <div
      className={cn(
        "mx-auto flex w-full max-w-360",
        gutter,
        phone ? "flex-col" : cn("gap-x-6", photo ? "h-145 items-center" : "py-16"),
      )}
    >
      <div className={cn("flex min-w-0 flex-col", phone ? "contents" : "flex-[5] gap-7")}>
        <div className={cn("flex flex-col gap-6", phone && "pt-m")}>
          <span
            className={cn(
              "storefront-sketch-heading [overflow-wrap:anywhere]",
              phone ? "text-[2.125rem] leading-none" : "text-[3.75rem] leading-none",
            )}
          >
            {heading.kind === "custom" ? heading.text : t(`hero.${heading.kind}`, heading.values)}
          </span>
          {phone ? null : tagline ? (
            <span className={cn("text-body-l", p.textSoft)}>{tagline}</span>
          ) : (
            <SketchBar className={cn("h-3.5 w-72", p.inkSoft)} />
          )}
        </div>
        <div
          className={cn(
            "flex items-center justify-center gap-l corner-s font-heavy transition-colors duration-300",
            phone ? "order-last mt-s h-14 text-body-l" : "h-16 text-body-l",
          )}
          style={{ backgroundColor: primary, color: onPrimary }}
        >
          <CalendarIcon className="size-5.5" />
          {t("dateSelection.choosePeriod")}
        </div>
      </div>
      {photo ? (
        <div
          className={cn(
            "relative overflow-hidden",
            phone ? "-mx-xl mt-m h-52" : "-me-12 h-full min-w-0 flex-[8]",
          )}
        >
          <img
            src={photo}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-[50%_58%]"
          />
        </div>
      ) : null}
    </div>
  );

  return (
    <div data-slot="sketch-home">
      {hero}

      {categories.length > 0 ? (
        <div
          className={cn(
            "mx-auto grid w-full max-w-360",
            gutter,
            phone ? "gap-2.5 pt-5" : "gap-4 pt-4",
            categories.length === 1
              ? "grid-cols-1"
              : phone || categories.length === 2
                ? "grid-cols-2"
                : [3, 5, 6].includes(categories.length)
                  ? "grid-cols-3"
                  : "grid-cols-4",
          )}
        >
          {categories.map((category) => (
            <div key={category.name} className="flex flex-col border border-current">
              <div
                className={cn(
                  "relative flex items-center justify-center",
                  phone ? "h-34" : categories.length > 2 ? "h-64" : "h-100",
                  p.fillSoft,
                )}
              >
                {category.imageUrl ? (
                  <img
                    src={category.imageUrl}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <LayersIcon className={cn("size-8", p.icon)} />
                )}
              </div>
              <div
                className={cn(
                  "flex flex-1 items-center justify-between gap-m bg-zinc-950 text-white",
                  phone ? "min-h-12 px-l text-body-m" : "min-h-18 px-xxl text-body-xl",
                )}
              >
                <span className="min-w-0 font-heavy [overflow-wrap:anywhere]">{category.name}</span>
                <ArrowRightIcon className="size-5 shrink-0" />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className={cn("mx-auto w-full max-w-360", gutter, phone ? "py-9" : "py-16")}>
        <SketchBar className={cn("mb-xl h-7", phone ? "w-44" : "w-64", p.ink)} />
        <div className={cn("grid", phone ? "grid-cols-2 gap-2.5" : "grid-cols-4 gap-4")}>
          {PRODUCTS.map((index) => (
            <div key={index} className="flex flex-col gap-m">
              <div
                className={cn("flex aspect-4/3 items-center justify-center", p.fillSoft, p.icon)}
              >
                <PackageIcon className="size-8 opacity-60" />
              </div>
              <SketchBar className={cn("h-3.5", index % 3 === 0 ? "w-2/3" : "w-3/4", p.ink)} />
              <SketchBar className={cn("h-3 w-20", p.ink)} />
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {home.showReviews ? (
          <motion.div
            key="reviews"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={transition}
            className="overflow-hidden"
          >
            <div className={cn("transition-colors duration-300", p.band)}>
              <div
                className={cn(
                  "mx-auto w-full max-w-360",
                  gutter,
                  phone ? "py-[calc(var(--space-xxl)*4/3)]" : "py-[calc(var(--space-xxl)*2)]",
                )}
              >
                <div className="mb-xxl flex flex-wrap items-center gap-xl">
                  <span className={cn("flex h-11 items-center gap-m")}>
                    <StarIcon className="size-5 fill-amber-400 text-amber-400" />
                    <SketchBar className={cn("h-3 w-8", p.ink)} />
                    <SketchBar className={cn("h-2.5 w-10", p.inkSoft)} />
                  </span>
                  <SketchBar className={cn("h-7 w-48", p.ink)} />
                </div>
                <div className={cn("grid gap-xl", phone ? "grid-cols-1" : "grid-cols-3")}>
                  {REVIEW_CARDS.slice(0, phone ? 1 : 3).map((index) => (
                    <div
                      key={index}
                      className={cn("flex flex-col gap-l edge-s p-xxl", p.line, p.surface)}
                    >
                      <div className="flex gap-xxs">
                        {STARS.map((star) => (
                          <StarIcon key={star} className="size-4 fill-amber-400 text-amber-400" />
                        ))}
                      </div>
                      <div className="flex flex-col gap-m">
                        <SketchBar className={cn("h-3 w-full", p.inkSoft)} />
                        <SketchBar className={cn("h-3 w-11/12", p.inkSoft)} />
                        <SketchBar className={cn("h-3 w-2/3", p.inkSoft)} />
                      </div>
                      <div className="mt-xs flex items-center gap-l">
                        <span className={cn("size-8 corner-full", p.fill)} />
                        <SketchBar className={cn("h-3 w-24", p.ink)} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {home.showMap && contact.address.trim() !== "" ? (
          <motion.div
            key="map"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={transition}
            className="overflow-hidden"
          >
            <div
              className={cn(
                "mx-auto grid w-full max-w-360",
                gutter,
                phone
                  ? "gap-xxl py-[calc(var(--space-xxl)*4/3)]"
                  : "grid-cols-2 gap-[calc(var(--space-xxl)*4/3)] py-[calc(var(--space-xxl)*2)]",
              )}
            >
              <div className="flex flex-col gap-xxl">
                <SketchBar className={cn("h-7 w-32", p.ink)} />
                {practicalInfo}
                <div className="flex flex-col gap-xl">
                  <SketchContactRow palette={p} icon={MapPinIcon} text={contact.address.trim()} />
                  {contact.channels.phone && contact.phone.trim() ? (
                    <SketchContactRow palette={p} icon={PhoneIcon} text={contact.phone.trim()} />
                  ) : null}
                  {contact.channels.email && contact.email.trim() ? (
                    <SketchContactRow palette={p} icon={MailIcon} text={contact.email.trim()} />
                  ) : null}
                </div>
              </div>
              <div
                className={cn(
                  "relative flex items-center justify-center transition-colors duration-300",
                  phone ? "h-64" : "h-96",
                  p.fillSoft,
                )}
              >
                <MapPinIcon className="size-10" />
              </div>
            </div>
          </motion.div>
        ) : (
          <div
            key="practical-info"
            className={cn("mx-auto w-full max-w-360", gutter, phone ? "py-9" : "py-16")}
          >
            {practicalInfo}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
