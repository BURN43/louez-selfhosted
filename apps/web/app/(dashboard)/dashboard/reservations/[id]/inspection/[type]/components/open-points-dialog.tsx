"use client";

import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
} from "@louez/ui";

/** What an item's report would leave open. */
export interface OpenPoints {
  id: string;
  name: string;
  /** Not ticked: printed as "no". */
  unticked: string[];
  /** A number or a text not filled in. */
  empty: string[];
  /** Why its kilometres, though charged, could not be counted. */
  warning: string | null;
}

interface OpenPointsDialogProps {
  /** The items with open points; the dialog is open while there are any. */
  items: OpenPoints[];
  onFinish: () => void;
  onClose: () => void;
}

/** Before a report is finished with points left open: what it will then say. */
export const OpenPointsDialog = ({ items, onFinish, onClose }: OpenPointsDialogProps) => {
  const t = useTranslations("dashboard.settings.inspection.points.open");
  // Money is lost by going on: going back is then the answer offered first.
  const isCostly = items.some(({ warning }) => warning);

  return (
    <AlertDialog open={items.length > 0} onOpenChange={(open) => (open ? undefined : onClose())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid max-h-[45dvh] gap-l overflow-y-auto px-xl pb-l">
          {items.map(({ id, name, unticked, empty, warning }) => (
            <section key={id} className="grid gap-s">
              <h3 className="text-body-m font-medium break-words">{name}</h3>
              {warning ? (
                <p className="text-body-m font-medium text-warning-ink">{warning}</p>
              ) : null}
              <ul className="grid gap-xs text-body-m">
                {[
                  ...unticked.map((point) => ({ point, value: t("no") })),
                  ...empty.map((point) => ({ point, value: t("empty") })),
                ].map(({ point, value }, index) => (
                  <li key={index} className="flex justify-between gap-l">
                    <span className="min-w-0 break-words text-muted-foreground">{point}</span>
                    <span className="shrink-0">{value}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant={isCostly ? "default" : "outline"} touch />}>
            {t("back")}
          </AlertDialogClose>
          <Button variant={isCostly ? "outline" : "default"} touch onClick={onFinish}>
            {t("finish")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
