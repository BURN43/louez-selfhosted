"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@louez/ui";
import { CATEGORY_ICONS, type CategoryIcon as CategoryIconName } from "@louez/validations";

import { useStorePrimaryColor } from "@/contexts/store-context";
import { cn } from "@/lib/utils";
import { suggestCategoryIcon } from "@/lib/utils/util.category-icon";

import { CategoryIcon } from "./category-icon";

interface CategoryIconControlProps {
  /** The picked drawing; null follows the name. */
  icon: CategoryIconName | null;
  categoryName: string;
  onChange: (icon: CategoryIconName | null) => void;
  /** The drawings to pick from; every one by default. */
  options?: readonly CategoryIconName[];
  /** Says that a category's own image replaces the drawing; on by default. */
  hasHint?: boolean;
}

/** The category's drawing: suggested from the name as it is typed, or picked from the grid. */
export const CategoryIconControl = ({
  icon,
  categoryName,
  onChange,
  options = CATEGORY_ICONS,
  hasHint = true,
}: CategoryIconControlProps) => {
  const t = useTranslations("categories");
  const primaryColor = useStorePrimaryColor();
  const [isOpen, setIsOpen] = useState(false);
  const shownIcon = icon ?? suggestCategoryIcon(categoryName);

  return (
    <div className="space-y-m">
      <p className="text-body-m font-medium">{t("icon")}</p>
      <div className="flex items-center gap-l">
        <div className="flex size-16 shrink-0 items-center justify-center bg-muted corner-m edge-s">
          <CategoryIcon icon={shownIcon} color={primaryColor} className="size-11" />
        </div>
        <div className="min-w-0 space-y-s">
          <p className="text-body-m">
            {t(`icons.${shownIcon}`)}
            {icon ? null : (
              <span className="block text-body-s text-muted-foreground">{t("automaticIcon")}</span>
            )}
          </p>
          <Button
            type="button"
            variant="outline"
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
          >
            {t("changeIcon")}
          </Button>
        </div>
      </div>
      {isOpen ? (
        <fieldset className="space-y-m">
          <legend className="sr-only">{t("icon")}</legend>
          {icon ? (
            <Button type="button" variant="outline" onClick={() => onChange(null)}>
              {t("automaticIcon")}
            </Button>
          ) : null}
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
            {options.map((option) => (
              <label
                key={option}
                title={t(`icons.${option}`)}
                className={cn(
                  "flex aspect-square cursor-pointer items-center justify-center corner-m edge-s hover:bg-muted",
                  "has-checked:bg-muted has-checked:inset-ring-2 has-checked:inset-ring-foreground",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground",
                )}
              >
                <input
                  type="radio"
                  name="category-icon"
                  value={option}
                  checked={shownIcon === option}
                  onChange={() => onChange(option)}
                  className="sr-only"
                  aria-label={t(`icons.${option}`)}
                />
                <CategoryIcon icon={option} color={primaryColor} className="size-9" />
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {hasHint ? <p className="text-body-s text-muted-foreground">{t("iconHint")}</p> : null}
    </div>
  );
};
