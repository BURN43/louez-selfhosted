import type { ProductExtraChargePer, ProductExtraKind } from "@louez/types";
import type { DashboardExtra, SaveExtraInput } from "@louez/validations";

/** What a new extra starts from. Names and terms only: the store sets every price. */
export const EXTRA_TEMPLATES = ["mileage", "insurance", "driver", "straps", "blank"] as const;
export type ExtraTemplate = (typeof EXTRA_TEMPLATES)[number];

export interface ExtraFormValues {
  id?: string;
  kind: ProductExtraKind;
  name: string;
  description: string;
  price: string;
  priceKind: "day" | "fixed";
  isActive: boolean;
  chargePer: ProductExtraChargePer;
  choiceGroup: string;
  appliesToAll: boolean;
  targets: { type: "product" | "category"; id: string }[];
  isUnlimited: boolean;
  includedKm: string;
  extraKmPrice: string;
}

/** Texts a template fills in, in the store's language. */
export interface ExtraTemplateTexts {
  name: string;
  choiceGroup?: string;
}

export const newExtraForm = (
  template: ExtraTemplate,
  texts: ExtraTemplateTexts,
): ExtraFormValues => ({
  kind: template === "mileage" || template === "driver" ? template : "standard",
  name: texts.name,
  description: "",
  price: "",
  priceKind: template === "insurance" ? "day" : "fixed",
  isActive: true,
  chargePer: template === "insurance" ? "item" : "booking",
  choiceGroup: texts.choiceGroup ?? "",
  appliesToAll: true,
  targets: [],
  isUnlimited: false,
  includedKm: "",
  extraKmPrice: "",
});

/** A stored amount as the reader writes it: "12.00" reads "12", "0.30" reads "0,3" in German. */
const toFigure = (value: string | null | undefined, locale: string): string =>
  value
    ? new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(
        Number(value),
      )
    : "";

export const toExtraForm = (
  { extra, ...row }: DashboardExtra,
  locale: string,
): ExtraFormValues => ({
  id: row.id,
  kind: extra.kind,
  name: row.name,
  description: row.description,
  price: toFigure(row.price, locale),
  priceKind: row.priceKind,
  isActive: row.isActive,
  chargePer: extra.chargePer,
  choiceGroup: extra.choiceGroup ?? "",
  appliesToAll: extra.productIds.length === 0 && extra.categoryIds.length === 0,
  targets: [
    ...extra.categoryIds.map((id) => ({ type: "category" as const, id })),
    ...extra.productIds.map((id) => ({ type: "product" as const, id })),
  ],
  isUnlimited: extra.mileage !== null && extra.mileage.includedKm === null,
  includedKm: extra.mileage?.includedKm?.toString() ?? "",
  extraKmPrice: toFigure(extra.mileage?.extraKmPrice, locale),
});

export type ExtraFormField = "name" | "price" | "includedKm" | "targets";

const AMOUNT = /^\d{1,7}([.,]\d{1,2})?$/;

/** The fields still to fill in; a price is asked for, "0" included, never assumed. */
export const getExtraFormErrors = (form: ExtraFormValues): ExtraFormField[] => [
  ...(form.name.trim().length < 2 ? (["name"] as const) : []),
  ...(AMOUNT.test(form.price.trim()) ? [] : (["price"] as const)),
  ...(form.kind === "mileage" && !form.isUnlimited && !/^\d{1,6}$/.test(form.includedKm)
    ? (["includedKm"] as const)
    : []),
  ...(!form.appliesToAll && form.targets.length === 0 ? (["targets"] as const) : []),
];

export const toSaveExtraInput = (
  form: ExtraFormValues,
  driverFieldLabel: string,
): SaveExtraInput => {
  const idsOf = (type: "product" | "category") =>
    form.appliesToAll
      ? []
      : form.targets.filter((target) => target.type === type).map((target) => target.id);
  return {
    id: form.id,
    kind: form.kind,
    name: form.name,
    description: form.description,
    price: form.price,
    priceKind: form.priceKind,
    isActive: form.isActive,
    chargePer: form.chargePer,
    choiceGroup: form.choiceGroup,
    productIds: idsOf("product"),
    categoryIds: idsOf("category"),
    includedKm: form.kind === "mileage" && !form.isUnlimited ? Number(form.includedKm) : null,
    extraKmPrice: form.kind === "mileage" && !form.isUnlimited ? form.extraKmPrice : "",
    ...(form.kind === "driver" ? { driverFieldLabel } : {}),
  };
};
