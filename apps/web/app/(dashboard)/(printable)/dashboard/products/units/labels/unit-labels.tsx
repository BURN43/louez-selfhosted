"use client";

import { useCallback, useEffect, useState } from "react";

import { ArrowLeft, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button, toastManager } from "@louez/ui";

import { useSigningLinkQrCode } from "@/components/dashboard/use-signing-link-qr-code";
import { printDocument } from "@/lib/native/capabilities";

/** 24 labels of 70 x 37 mm, without margins: a sheet every stationer sells. */
const A4_LABELS_PER_SHEET = 24;

interface UnitLabelData {
  id: string;
  number: string;
  name: string;
  storageLocation: string | null;
  /** The unit's own address, in its QR code. */
  url: string;
}

interface UnitLabelsProps {
  labels: UnitLabelData[];
  /** Sheets of A4, or a roll of 62 x 29 mm labels. */
  format: "a4" | "roll";
}

const UnitLabel = ({ label, onDrawn }: { label: UnitLabelData; onDrawn: (id: string) => void }) => {
  const code = useSigningLinkQrCode(label.url);

  return (
    <div className="flex h-full w-full items-center gap-[3mm] overflow-hidden p-[3mm] text-black outline-1 outline-border -outline-offset-1 print:outline-none">
      {code ? (
        // eslint-disable-next-line @next/next/no-img-element -- drawn in the browser, a blob
        <img
          src={code}
          alt={label.url}
          className="size-[23mm] shrink-0"
          onLoad={() => onDrawn(label.id)}
        />
      ) : (
        <span className="size-[23mm] shrink-0" />
      )}
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[12pt] font-bold whitespace-nowrap tabular-nums">{label.number}</p>
        <p className="mt-[0.5mm] line-clamp-2 text-[8pt] break-words">{label.name}</p>
        {label.storageLocation ? (
          <p className="mt-[1mm] line-clamp-2 text-[8pt] font-medium break-words">
            {label.storageLocation}
          </p>
        ) : null}
      </div>
    </div>
  );
};

/** The labels as they print, under the choice of paper that stays on the screen. */
export const UnitLabels = ({ labels, format }: UnitLabelsProps) => {
  const t = useTranslations("assets");
  const tPrint = useTranslations("dashboard.reservations.preparationSheet");
  const tErrors = useTranslations("errors");
  // A label printed before its code is drawn would be blank: the button waits.
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());
  const onDrawn = useCallback((id: string) => setDrawn((current) => new Set(current).add(id)), []);
  useEffect(() => setDrawn(new Set()), [format]);

  const perSheet = format === "a4" ? A4_LABELS_PER_SHEET : 1;
  const sheets = Array.from({ length: Math.ceil(labels.length / perSheet) }, (_, index) =>
    labels.slice(index * perSheet, (index + 1) * perSheet),
  );
  const ids = labels.map(({ id }) => id).join(",");
  const print = () =>
    printDocument({ title: document.title }).catch(() =>
      toastManager.add({ title: tErrors("generic"), type: "error" }),
    );

  return (
    <div className="p-l print:p-zero">
      <style>{`@page { size: ${format === "a4" ? "A4" : "62mm 29mm"}; margin: 0; }`}</style>
      <div className="mx-auto mb-l max-w-3xl space-y-m print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-m">
          <Button
            variant="ghost"
            className="max-sm:h-11"
            render={<Link href="/dashboard/products/units" />}
          >
            <ArrowLeft className="size-4" />
            {t("unitsTitle")}
          </Button>
          <Button
            className="max-sm:h-11"
            isPending={drawn.size < labels.length}
            onClick={() => void print()}
          >
            <Printer className="size-4" />
            {tPrint("print")}
          </Button>
        </div>
        <div className="flex flex-wrap gap-m">
          {(["a4", "roll"] as const).map((choice) => (
            <Button
              key={choice}
              variant={choice === format ? "secondary" : "outline"}
              aria-current={choice === format ? "true" : undefined}
              className="max-sm:h-11"
              render={
                <Link
                  replace
                  href={`/dashboard/products/units/labels?ids=${ids}&format=${choice}`}
                />
              }
            >
              {t(`formats.${choice}`)}
            </Button>
          ))}
        </div>
        <p className="text-muted-foreground text-body-m">{t("labelsHint")}</p>
      </div>
      <div className="space-y-l overflow-x-auto print:space-y-zero print:overflow-visible">
        {sheets.map((sheet) => (
          <div
            key={sheet[0].id}
            className={
              format === "a4"
                ? "mx-auto grid h-[296mm] w-[210mm] grid-cols-3 content-start bg-white [grid-auto-rows:37mm] max-sm:mx-zero print:break-after-page print:last:break-after-auto"
                : "mx-auto h-[29mm] w-[62mm] bg-white print:break-after-page print:last:break-after-auto"
            }
          >
            {sheet.map((label) => (
              <UnitLabel key={`${format}:${label.id}`} label={label} onDrawn={onDrawn} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
