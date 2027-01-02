"use client";

import { useState } from "react";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@louez/ui";

import type { ProductInventoryUnit } from "../../queries";
import { RetireDialog } from "./retire-dialog";

interface RemoveUnitDialogProps {
  open: boolean;
  /** The product's units in service. */
  units: ProductInventoryUnit[];
  onOpenChange: (open: boolean) => void;
}

/** A lower count: which unit is gone, then why. It is retired, never deleted. */
export const RemoveUnitDialog = ({ open, units, onOpenChange }: RemoveUnitDialogProps) => {
  const t = useTranslations("assets.stock");
  const [chosen, setChosen] = useState<ProductInventoryUnit | null>(null);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogPopup className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("removeTitle")}</DialogTitle>
            <DialogDescription>{t("removeDescription")}</DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <ul className="divide-y corner-l edge-s">
              {units.map((unit) => (
                <li key={unit.id}>
                  <button
                    type="button"
                    className="hover:bg-accent/50 focus-visible:bg-accent/50 flex min-h-14 w-full items-center gap-m px-l py-m text-start text-body-l outline-none"
                    onClick={() => {
                      setChosen(unit);
                      onOpenChange(false);
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium tabular-nums">
                        {unit.assetNumber ?? unit.identifier}
                      </span>
                      <span className="text-muted-foreground block truncate text-body-m empty:hidden">
                        {[
                          unit.identifier !== unit.assetNumber ? unit.identifier : null,
                          unit.licensePlate,
                          unit.storageLocation,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <ChevronRight aria-hidden className="text-muted-foreground size-5 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          </DialogPanel>
        </DialogPopup>
      </Dialog>
      <RetireDialog
        open={chosen !== null}
        unit={chosen}
        onOpenChange={(next) => {
          if (!next) setChosen(null);
        }}
      />
    </>
  );
};
