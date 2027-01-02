"use client";

import { useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  toastManager,
} from "@louez/ui";
import { formatCurrency } from "@louez/utils";
import type { DashboardExtra } from "@louez/validations";

import { HomeEmptyState } from "@/components/dashboard/home/home-empty-state";
import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { SettingsSection } from "@/components/dashboard/settings-section";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { ExtraFormDialog } from "./extra-form-dialog";
import {
  EXTRA_TEMPLATES,
  type ExtraFormValues,
  type ExtraTemplate,
  newExtraForm,
  toExtraForm,
} from "./util.extra-form";

interface ExtrasManagerProps {
  extras: DashboardExtra[];
  currency: string;
  /** The rental contract does not say yet whether the items are insured. */
  isInsuranceOpen: boolean;
}

/** The store's extras: what a customer may add to a rental, one row each. */
export const ExtrasManager = ({ extras, currency, isInsuranceOpen }: ExtrasManagerProps) => {
  const t = useTranslations("dashboard.settings.extras");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const { intl: locale } = useFormatLocale();
  const router = useRouter();
  const [form, setForm] = useState<ExtraFormValues | null>(null);
  const [toDelete, setToDelete] = useState<DashboardExtra | null>(null);
  const remove = useMutation(orpc.dashboard.products.delete.mutationOptions());

  const money = (amount: string) => formatCurrency(Number(amount), currency, locale);

  const openTemplate = (template: ExtraTemplate) =>
    setForm(
      newExtraForm(template, {
        name: template === "blank" ? "" : t(`templates.${template}`),
        choiceGroup: template === "mileage" ? t("mileageGroup") : undefined,
      }),
    );

  const handleDelete = () => {
    if (!toDelete) return;
    remove.mutate(
      { id: toDelete.id },
      {
        onSuccess: () => {
          toastManager.add({ title: t("deleted"), type: "success" });
          setToDelete(null);
          router.refresh();
        },
        onError: (error) =>
          toastManager.add({ title: apiErrorText(error, tErrors), type: "error" }),
      },
    );
  };

  const detailsOf = ({ extra, ...row }: DashboardExtra): string =>
    [
      `${money(row.price)} ${row.priceKind === "day" ? t("perDay") : t("once")}`,
      extra.chargePer === "item" ? t("perItem") : t("perBooking"),
      extra.mileage
        ? extra.mileage.includedKm === null
          ? t("unlimited")
          : t("kmIncluded", { km: extra.mileage.includedKm })
        : null,
      extra.mileage?.extraKmPrice
        ? t("perExtraKm", { price: money(extra.mileage.extraKmPrice) })
        : null,
      extra.productIds.length + extra.categoryIds.length > 0 ? t("someDevices") : t("allDevices"),
      extra.choiceGroup ? t("inGroup", { group: extra.choiceGroup }) : null,
    ]
      .filter(Boolean)
      .join(" · ");

  const addButton = (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button />}>
        <Plus />
        {t("add")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {EXTRA_TEMPLATES.filter((template) => template !== "insurance" || !isInsuranceOpen).map(
          (template) => (
            <DropdownMenuItem
              key={template}
              className="min-h-11 sm:min-h-9"
              onClick={() => openTemplate(template)}
            >
              {t(`templates.${template}`)}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <SettingsPageShell
      title={t("title")}
      description={t("description")}
      actions={extras.length > 0 ? addButton : undefined}
    >
      {extras.length === 0 ? (
        <section className="flex">
          <HomeEmptyState
            illustration="accessories"
            title={t("empty")}
            description={t("emptyDescription")}
            action={addButton}
          />
        </section>
      ) : (
        <SettingsSection>
          <ul className="divide-y">
            {extras.map((extra) => (
              <li key={extra.id} className="flex items-start gap-l py-l first:pt-zero last:pb-zero">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-m text-body-m font-medium">
                    <span className="[overflow-wrap:anywhere]">{extra.name}</span>
                    {extra.isActive ? null : <Badge variant="tertiary">{t("inactive")}</Badge>}
                  </p>
                  <p className="text-body-s text-muted-foreground">{detailsOf(extra)}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label={`${tCommon("edit")} ${extra.name}`}
                  onClick={() => setForm(toExtraForm(extra, locale))}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label={`${tCommon("delete")} ${extra.name}`}
                  onClick={() => setToDelete(extra)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </SettingsSection>
      )}

      {isInsuranceOpen ? (
        <p className="text-body-s text-muted-foreground">
          {t("insuranceOpen")}{" "}
          <Link
            href="/dashboard/settings/contract"
            className="inline-flex min-h-11 items-center font-medium text-foreground underline"
          >
            {t("insuranceOpenLink")}
          </Link>
        </p>
      ) : null}

      <ExtraFormDialog
        initial={form}
        onClose={() => setForm(null)}
        currencySymbol={currency === "EUR" ? "€" : currency}
      />

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogIcon tone="destructive">
              <Trash2 />
            </AlertDialogIcon>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("deleteDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter variant="stacked">
            <AlertDialogClose render={<Button variant="ghost" size="lg" />}>
              {tCommon("cancel")}
            </AlertDialogClose>
            <Button
              variant="destructive"
              size="xl"
              isPending={remove.isPending}
              onClick={handleDelete}
            >
              {tCommon("delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsPageShell>
  );
};
