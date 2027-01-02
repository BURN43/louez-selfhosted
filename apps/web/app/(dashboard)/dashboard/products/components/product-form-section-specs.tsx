"use client";

import { useTranslations } from "next-intl";

import { ASSET_TYPES, type AssetType } from "@louez/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@louez/ui";
import { getCurrencySymbol, SPEC_FIELDS, SPEC_TEXT_MAX_LENGTH } from "@louez/utils";

import { useStore } from "@/contexts/store-context";

import type { ProductFormComponentApi } from "../types";

const NO_TYPE = "none";
const SIZE_EXAMPLE = "250 × 130 × 35 cm";

const isAssetType = (value: unknown): value is AssetType =>
  ASSET_TYPES.some((type) => type === value);

/**
 * What the product is, then the few technical details that type can show on
 * its page. Nothing is required: an empty field is not shown to customers.
 */
export function ProductFormSectionSpecs({
  form,
  disabled,
  bare = false,
}: {
  form: ProductFormComponentApi;
  disabled?: boolean;
  /** Inside a new product's folded section: the fields alone, no card nor title. */
  bare?: boolean;
}) {
  const t = useTranslations("assets");
  const { currency } = useStore();
  const typeLabels: Record<string, string> = {
    [NO_TYPE]: t("types.none"),
    ...Object.fromEntries(ASSET_TYPES.map((type) => [type, t(`types.${type}`)])),
  };

  const content = (
    <form.Field name="assetType">
      {(typeField) => {
        const type: AssetType | null = typeField.state.value;
        return (
          <div className="grid gap-xl">
            <div className="grid gap-m sm:max-w-xs">
              <Label id="asset-type-label">{t("type")}</Label>
              <Select
                items={typeLabels}
                value={type ?? NO_TYPE}
                disabled={disabled}
                onValueChange={(next) => typeField.handleChange(isAssetType(next) ? next : null)}
              >
                <SelectTrigger aria-labelledby="asset-type-label">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[NO_TYPE, ...ASSET_TYPES].map((value) => (
                    <SelectItem key={value} value={value}>
                      {typeLabels[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {bare && type ? (
              <p className="text-muted-foreground text-body-m">{t("sectionDescription")}</p>
            ) : null}
            {type ? (
              <div className="grid items-start gap-xl sm:grid-cols-2">
                {SPEC_FIELDS[type].map(({ key, kind, unit }) => (
                  <form.AppField key={key} name={`specs.${key}`}>
                    {(field) =>
                      kind === "boolean" ? (
                        <Label className="flex min-h-11 items-center gap-m font-regular">
                          <Checkbox
                            checked={field.state.value === "true"}
                            disabled={disabled}
                            onCheckedChange={(checked) => field.handleChange(checked ? "true" : "")}
                          />
                          {t(`specs.${key}`)}
                        </Label>
                      ) : (
                        <field.Input
                          label={t(`specs.${key}`)}
                          value={field.state.value ?? ""}
                          disabled={disabled}
                          inputMode={kind === "number" || kind === "money" ? "decimal" : undefined}
                          maxLength={SPEC_TEXT_MAX_LENGTH}
                          suffix={kind === "money" ? getCurrencySymbol(currency) : unit}
                          placeholder={
                            key === "loadArea" || key === "dimensions" ? SIZE_EXAMPLE : undefined
                          }
                          description={
                            key === "licence"
                              ? t("licenceHint")
                              : key === "freeKmPerDay"
                                ? t("freeKmHint")
                                : undefined
                          }
                        />
                      )
                    }
                  </form.AppField>
                ))}
              </div>
            ) : null}
          </div>
        );
      }}
    </form.Field>
  );

  if (bare) return content;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("sectionTitle")}</CardTitle>
        <CardDescription>{t("sectionDescription")}</CardDescription>
      </CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  );
}
