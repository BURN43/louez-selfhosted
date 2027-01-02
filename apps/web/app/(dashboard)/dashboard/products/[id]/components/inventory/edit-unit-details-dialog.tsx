"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  Button,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Label,
  Textarea,
  toastManager,
} from "@louez/ui";
import { meterUnitOf, toDatePickerValue, unitFieldsOf, type UnitRecordField } from "@louez/utils";

import { DatePicker } from "@/components/ui/date-time-picker";
import { invalidateProductInventory } from "@/lib/orpc/invalidation";
import { orpc } from "@/lib/orpc/react";

import type { ProductInventoryUnit } from "../../queries";
import { getApiErrorMessage } from "./util.inventory-format";
import { UnitBarcodeFillIcon } from "@louez/ui/icons/fill";

const EMPTY_RECORD = {
  licensePlate: "",
  vin: "",
  serialNumber: "",
  huUntil: "",
  inspectionUntil: "",
  meterReading: "",
} satisfies Record<UnitRecordField, string>;

const isDateField = (field: UnitRecordField) => field === "huUntil" || field === "inspectionUntil";

/** What the dialog edits: a row of a product's stock, or the unit's own page. */
export type EditableUnit = Pick<
  ProductInventoryUnit,
  | "id"
  | "identifier"
  | "assetNumber"
  | "notes"
  | "purchasePrice"
  | "purchasedAt"
  | "assetType"
  | "storageLocation"
  | UnitRecordField
>;

interface EditUnitDetailsDialogProps {
  open: boolean;
  unit: EditableUnit | null;
  onOpenChange: (open: boolean) => void;
}

export const EditUnitDetailsDialog = ({ open, unit, onOpenChange }: EditUnitDetailsDialogProps) => {
  const t = useTranslations("dashboard.inventory.editDialog");
  const tAssets = useTranslations("assets");
  const tReservationForm = useTranslations("dashboard.reservations.manualForm");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const queryClient = useQueryClient();
  const updateMutation = useMutation(orpc.dashboard.products.updateUnitDetails.mutationOptions());
  const [ownName, setOwnName] = useState("");
  const [notes, setNotes] = useState("");
  const [purchasePrice, setPurchasePrice] = useState("");
  const [purchasedAt, setPurchasedAt] = useState<Date | undefined>();
  const [record, setRecord] = useState(EMPTY_RECORD);
  const [storageLocation, setStorageLocation] = useState("");
  const fields = unitFieldsOf(unit?.assetType);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !unit) {
      return;
    }

    setOwnName(unit.identifier === unit.assetNumber ? "" : unit.identifier);
    setNotes(unit.notes ?? "");
    setPurchasePrice(unit.purchasePrice ?? "");
    setPurchasedAt(toDatePickerValue(unit.purchasedAt));
    setRecord({
      licensePlate: unit.licensePlate ?? "",
      vin: unit.vin ?? "",
      serialNumber: unit.serialNumber ?? "",
      huUntil: unit.huUntil ?? "",
      inspectionUntil: unit.inspectionUntil ?? "",
      meterReading: unit.meterReading ?? "",
    });
    setStorageLocation(unit.storageLocation ?? "");
    setIsSubmitting(false);
  }, [open, unit]);

  const handleSubmit = async () => {
    if (!unit) {
      return;
    }

    setIsSubmitting(true);
    try {
      await updateMutation.mutateAsync({
        unitId: unit.id,
        identifier: ownName.trim() || null,
        notes,
        purchasePrice: purchasePrice.trim() || null,
        purchasedAt: purchasedAt ?? null,
        storageLocation: storageLocation.trim() || null,
        ...Object.fromEntries(fields.map((field) => [field, record[field].trim() || null])),
      });

      toastManager.add({ title: t("successToast"), type: "success" });
      await invalidateProductInventory(queryClient);
      router.refresh();
      onOpenChange(false);
    } catch (error) {
      toastManager.add({
        title: getApiErrorMessage(error, tErrors),
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogHeader sky="lagon" layout="hero" heroKey={<UnitBarcodeFillIcon />}>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {unit ? t("description", { identifier: unit.assetNumber ?? unit.identifier }) : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="space-y-xl">
            <div className="grid items-start gap-l sm:grid-cols-2">
              <div className="grid gap-m">
                <Label htmlFor="unit-storage">{tAssets("storageLocation")}</Label>
                <Input
                  id="unit-storage"
                  maxLength={100}
                  value={storageLocation}
                  onChange={(event) => setStorageLocation(event.target.value)}
                  placeholder={tAssets("storageLocationPlaceholder")}
                />
              </div>
              {fields.map((field) => (
                <div key={field} className="grid gap-m">
                  <Label htmlFor={`unit-${field}`}>
                    {field === "meterReading"
                      ? tAssets(`record.meter_${meterUnitOf(unit?.assetType)}`)
                      : tAssets(`record.${field}`)}
                  </Label>
                  <Input
                    id={`unit-${field}`}
                    type={isDateField(field) ? "date" : "text"}
                    inputMode={field === "meterReading" ? "decimal" : undefined}
                    maxLength={field === "serialNumber" ? 100 : field === "vin" ? 30 : 20}
                    aria-describedby={field === "huUntil" ? "unit-hu-hint" : undefined}
                    value={record[field]}
                    onChange={(event) => {
                      const { value } = event.target;
                      setRecord((current) => ({ ...current, [field]: value }));
                    }}
                  />
                  {field === "huUntil" ? (
                    <p id="unit-hu-hint" className="text-body-s text-muted-foreground">
                      {tAssets("huHint")}
                    </p>
                  ) : null}
                </div>
              ))}
              <div className="grid gap-m">
                <Label htmlFor="unit-own-name">{tAssets("stock.ownName")}</Label>
                <Input
                  id="unit-own-name"
                  maxLength={255}
                  value={ownName}
                  onChange={(event) => setOwnName(event.target.value)}
                  placeholder={tAssets("stock.ownNamePlaceholder")}
                />
              </div>
            </div>
            <div className="grid gap-m">
              <Label htmlFor="unit-notes">{t("notes")}</Label>
              <Textarea
                id="unit-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t("notesPlaceholder")}
              />
            </div>
            <div className="grid gap-l sm:grid-cols-2">
              <div className="grid gap-m">
                <Label htmlFor="unit-purchase-price">{t("purchasePrice")}</Label>
                <Input
                  id="unit-purchase-price"
                  inputMode="decimal"
                  value={purchasePrice}
                  onChange={(event) => setPurchasePrice(event.target.value)}
                  placeholder={t("purchasePricePlaceholder")}
                />
              </div>
              <div className="grid gap-m">
                <Label>{t("purchasedAt")}</Label>
                <DatePicker
                  date={purchasedAt}
                  setDate={setPurchasedAt}
                  placeholder={tReservationForm("pickDate")}
                />
              </div>
            </div>
          </div>
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>{t("cancel")}</DialogClose>
          <Button onClick={handleSubmit} isPending={isSubmitting} disabled={!unit}>
            {t("submit")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
