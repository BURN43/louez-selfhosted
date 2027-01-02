import { useLocale, useTranslations } from "next-intl";

import { StarIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

interface GoogleRatingPillProps {
  rating: number;
  reviewCount: number | null;
  /** `#reviews` when the reviews section renders, else the Google Maps page; nothing = plain text. */
  href: string | null;
  className?: string;
}

/** Google rating of the store; tapping it goes to the reviews. */
export const GoogleRatingPill = ({
  rating,
  reviewCount,
  href,
  className,
}: GoogleRatingPillProps) => {
  const t = useTranslations("storefront.hero");
  const locale = useLocale();
  const formattedRating = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rating);
  const external = href !== null && !href.startsWith("#");

  const content = (
    <>
      <StarIcon aria-hidden className="size-4 fill-warning text-warning" />
      <span className="tabular-nums">{formattedRating}</span>
      {reviewCount !== null ? (
        <span className="text-body-s text-muted-foreground">({reviewCount})</span>
      ) : null}
    </>
  );
  const pillClassName = cn(
    "inline-flex min-h-8 items-center gap-s text-body-m font-medium text-foreground",
    className,
  );

  if (!href) {
    return (
      <span className={pillClassName} data-slot="google-rating-pill">
        {content}
      </span>
    );
  }

  return (
    <a
      href={href}
      className={cn(pillClassName, "min-h-11 underline-offset-4 hover:underline")}
      aria-label={t("seeReviews", { rating: formattedRating })}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      data-slot="google-rating-pill"
    >
      {content}
    </a>
  );
};
