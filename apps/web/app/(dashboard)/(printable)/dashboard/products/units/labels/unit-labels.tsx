"use client";

import { useCallback, useEffect, useState } from "react";

import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";

import type { LabelSize } from "@louez/api/contracts/printing";
import { Button, toastManager } from "@louez/ui";
import { cn } from "@louez/utils";

import { PaperSelect } from "@/components/dashboard/printing/paper-select";
import { PrintButton } from "@/components/dashboard/printing/print-button";
import { useSigningLinkQrCode } from "@/components/dashboard/use-signing-link-qr-code";
import {
  A4_LABEL,
  A4_LABELS_PER_SHEET,
  getLabelLayout,
  labelSizeKey,
} from "@/lib/labels/label-layout";
import { printDocument } from "@/lib/native/capabilities";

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
  /** One label per page, or null for sheets of A4. */
  size: LabelSize | null;
}

const UnitLabel = ({
  label,
  size,
  onDrawn,
}: {
  label: UnitLabelData;
  size: LabelSize;
  onDrawn: (id: string) => void;
}) => {
  const code = useSigningLinkQrCode(label.url);
  const layout = getLabelLayout(size);
  const qrStyle = { width: `${layout.qrSize}mm`, height: `${layout.qrSize}mm` };

  return (
    <div
      className={cn(
        "flex h-full w-full items-center overflow-hidden text-black outline-1 outline-border -outline-offset-1 print:outline-none",
        !layout.isWide && "flex-col",
      )}
      style={{ gap: `${layout.gap}mm`, padding: `${layout.padding}mm` }}
    >
      {code ? (
        // eslint-disable-next-line @next/next/no-img-element -- drawn in the browser, a blob
        <img
          src={code}
          alt={label.url}
          className="shrink-0"
          style={qrStyle}
          onLoad={() => onDrawn(label.id)}
        />
      ) : (
        <span className="shrink-0" style={qrStyle} />
      )}
      <div
        className={cn("min-w-0 leading-tight", layout.isWide ? "flex-1" : "w-full")}
        style={{ fontSize: `${layout.textSize}pt` }}
      >
        <p
          className="font-bold whitespace-nowrap tabular-nums"
          style={{ fontSize: `${layout.numberSize}pt` }}
        >
          {label.number}
        </p>
        <p className="line-clamp-2 break-words">{label.name}</p>
        {label.storageLocation ? (
          <p className="line-clamp-2 font-bold break-words">{label.storageLocation}</p>
        ) : null}
      </div>
    </div>
  );
};

/** The labels as they print, under the choice of paper that stays on the screen. */
export const UnitLabels = ({ labels, size }: UnitLabelsProps) => {
  const t = useTranslations("assets");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const format = size ? labelSizeKey(size) : "a4";
  // A label the browser prints before its code is drawn would be blank: the button waits.
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set());
  const onDrawn = useCallback((id: string) => setDrawn((current) => new Set(current).add(id)), []);
  useEffect(() => setDrawn(new Set()), [format]);

  const perSheet = size ? 1 : A4_LABELS_PER_SHEET;
  const sheets = Array.from({ length: Math.ceil(labels.length / perSheet) }, (_, index) =>
    labels.slice(index * perSheet, (index + 1) * perSheet),
  );
  const ids = labels.map(({ id }) => id);
  const print = () =>
    printDocument({ title: document.title }).catch(() =>
      toastManager.add({ title: tErrors("generic"), type: "error" }),
    );

  return (
    <div className="p-l print:p-zero">
      <style>{`@page { size: ${size ? `${size.width}mm ${size.height}mm` : "A4"}; margin: 0; }`}</style>
      <div className="mx-auto mb-l max-w-3xl space-y-l print:hidden">
        <Button
          variant="ghost"
          className="max-sm:h-11"
          render={<Link href="/dashboard/products/units" />}
        >
          <ArrowLeft className="size-4" />
          {t("unitsTitle")}
        </Button>
        <div className="space-y-m">
          <div className="flex flex-wrap items-center gap-m">
            <PaperSelect
              allowA4
              size={size}
              onChange={(paper) =>
                router.replace(
                  `/dashboard/products/units/labels?ids=${ids.join(",")}&format=${paper ? labelSizeKey(paper) : "a4"}`,
                )
              }
            />
            <PrintButton
              variant="default"
              documentType="unit_label"
              ids={ids}
              labelSize={size}
              browser={() => void print()}
              isReady={drawn.size >= labels.length}
            />
          </div>
          <p className="text-muted-foreground text-body-m">{t("labelsHint")}</p>
        </div>
      </div>
      <div className="space-y-l overflow-x-auto print:space-y-zero print:overflow-visible">
        {sheets.map((sheet) => (
          <div
            key={sheet[0].id}
            className={cn(
              "mx-auto bg-white print:break-after-page print:last:break-after-auto",
              !size &&
                "grid h-[296mm] w-[210mm] grid-cols-3 content-start [grid-auto-rows:37mm] max-sm:mx-zero",
            )}
            style={size ? { width: `${size.width}mm`, height: `${size.height}mm` } : undefined}
          >
            {sheet.map((label) => (
              <UnitLabel
                key={`${format}:${label.id}`}
                label={label}
                size={size ?? A4_LABEL}
                onDrawn={onDrawn}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
