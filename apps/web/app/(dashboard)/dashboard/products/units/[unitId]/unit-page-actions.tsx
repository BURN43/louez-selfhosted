"use client";

import { useState } from "react";

import { Pencil, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button } from "@louez/ui";

import {
  type EditableUnit,
  EditUnitDetailsDialog,
} from "../../[id]/components/inventory/edit-unit-details-dialog";

interface UnitPageActionsProps {
  unit: EditableUnit;
  canWrite: boolean;
}

export const UnitPageActions = ({ unit, canWrite }: UnitPageActionsProps) => {
  const t = useTranslations("assets");
  const [editing, setEditing] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        className="max-sm:h-11"
        render={<Link href={`/dashboard/products/units/labels?ids=${unit.id}`} />}
      >
        <Printer className="size-4" />
        {t("label")}
      </Button>
      {canWrite ? (
        <>
          <Button className="max-sm:h-11" onClick={() => setEditing(true)}>
            <Pencil className="size-4" />
            {t("edit")}
          </Button>
          <EditUnitDetailsDialog open={editing} unit={unit} onOpenChange={setEditing} />
        </>
      ) : null}
    </>
  );
};
