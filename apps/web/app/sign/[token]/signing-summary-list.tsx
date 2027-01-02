"use client";

import { useFormatter, useTranslations } from "next-intl";

import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@louez/ui/components/description-list";
import { storeTimezone } from "@louez/utils";

import type { SigningCharge, SigningSummary } from "@/lib/signing/signing-summary";

/** What the document says, at a glance: the contract's terms, or the report's findings. */
export const SigningSummaryList = ({ summary }: { summary: SigningSummary }) => {
  const t = useTranslations("signing");
  const format = useFormatter();
  const timeZone = storeTimezone(summary.timezone);

  if (summary.kind === "contract") {
    const money = (value: number) =>
      format.number(value, { style: "currency", currency: summary.currency });
    const date = (value: Date) =>
      format.dateTime(value, { dateStyle: "medium", timeStyle: "short", timeZone });
    const chargeLabels: Record<SigningCharge["kind"], string> = {
      discount: t("discount"),
      deliveryFee: t("deliveryFee"),
      adjustment: t("adjustment"),
      tax:
        summary.taxRate === null
          ? t("taxNoRate")
          : t("tax", { rate: format.number(summary.taxRate, { maximumFractionDigits: 2 }) }),
    };
    return (
      <DescriptionList>
        <DescriptionItem>
          <DescriptionTerm>{t("period")}</DescriptionTerm>
          <DescriptionDetails>
            {date(summary.startDate)} → {date(summary.endDate)}
          </DescriptionDetails>
        </DescriptionItem>
        {summary.items.map((item) => (
          <DescriptionItem key={item.id}>
            <DescriptionTerm>
              {item.quantity > 1 ? `${item.quantity} × ${item.name}` : item.name}
            </DescriptionTerm>
            <DescriptionDetails>{money(item.totalPrice)}</DescriptionDetails>
          </DescriptionItem>
        ))}
        {summary.charges.map((charge) => (
          <DescriptionItem key={charge.kind}>
            <DescriptionTerm>{chargeLabels[charge.kind]}</DescriptionTerm>
            <DescriptionDetails>
              {charge.kind === "deliveryFee" && charge.amount === 0
                ? t("free")
                : money(charge.amount)}
            </DescriptionDetails>
          </DescriptionItem>
        ))}
        <DescriptionItem emphasis="total">
          <DescriptionTerm>{t("total")}</DescriptionTerm>
          <DescriptionDetails>{money(summary.total)}</DescriptionDetails>
        </DescriptionItem>
        {summary.deposit > 0 && (
          <DescriptionItem>
            <DescriptionTerm>{t("deposit")}</DescriptionTerm>
            <DescriptionDetails>{money(summary.deposit)}</DescriptionDetails>
          </DescriptionItem>
        )}
      </DescriptionList>
    );
  }

  const money = (amount: number) =>
    format.number(amount, { style: "currency", currency: summary.currency });
  const { settlement } = summary;
  const refund = settlement
    ? settlement.deductions.reduce(
        (left, { amount }) => left - Number(amount),
        Number(settlement.deposit),
      )
    : 0;

  return (
    <DescriptionList>
      {summary.items.map((item) => (
        <DescriptionItem key={item.id}>
          <DescriptionTerm>
            {item.name}
            {item.notes && (
              <span className="block text-body-s text-muted-foreground">{item.notes}</span>
            )}
            {item.defects.map(({ id, description, isUnsafe, isNew }) => (
              <span key={id} className="block text-body-s text-foreground">
                {isNew ? t("newDamage") : t("presentAtHandover")}: {description}
                {isUnsafe ? ` (${t("unsafe")})` : ""}
              </span>
            ))}
          </DescriptionTerm>
          <DescriptionDetails>
            {item.condition ? t(`conditions.${item.condition}`) : "—"}
            {item.isClean === false ? `, ${t("notClean")}` : ""}
          </DescriptionDetails>
        </DescriptionItem>
      ))}
      {/* "None" would contradict the defects listed above. */}
      {summary.hasDamage || summary.items.every(({ defects }) => defects.length === 0) ? (
        <DescriptionItem>
          <DescriptionTerm>{t("damage")}</DescriptionTerm>
          <DescriptionDetails>
            {summary.hasDamage ? t("damageFound") : t("noDamage")}
          </DescriptionDetails>
        </DescriptionItem>
      ) : null}
      {settlement ? (
        <>
          <DescriptionItem>
            <DescriptionTerm>{t("deposit")}</DescriptionTerm>
            <DescriptionDetails>{money(Number(settlement.deposit))}</DescriptionDetails>
          </DescriptionItem>
          {settlement.deductions.map((deduction, index) => (
            <DescriptionItem key={index}>
              <DescriptionTerm>{deduction.label}</DescriptionTerm>
              <DescriptionDetails>{money(-Number(deduction.amount))}</DescriptionDetails>
            </DescriptionItem>
          ))}
          <DescriptionItem emphasis="total">
            <DescriptionTerm>{refund >= 0 ? t("refund") : t("owed")}</DescriptionTerm>
            <DescriptionDetails>{money(Math.abs(refund))}</DescriptionDetails>
          </DescriptionItem>
        </>
      ) : null}
    </DescriptionList>
  );
};
