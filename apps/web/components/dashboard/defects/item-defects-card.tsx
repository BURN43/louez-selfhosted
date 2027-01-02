"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import { useTranslations } from "next-intl";

import { Button, Card, CardContent, CardHeader, CardTitle } from "@louez/ui";
import { PlusIcon } from "@louez/ui/icons";

import { DefectDialog } from "./defect-dialog";
import { DefectList, type ShownDefect } from "./defect-list";
import { useItemDefects } from "./use-item-defects";

interface ItemDefectsCardProps {
  productId: string;
  /** Null on a product whose units are not told apart. */
  productUnitId: string | null;
  defects: ShownDefect[];
  canWrite: boolean;
}

/** What is wrong with the item now: the next handover lists it until it is fixed. */
export const ItemDefectsCard = ({
  productId,
  productUnitId,
  defects,
  canWrite,
}: ItemDefectsCardProps) => {
  const t = useTranslations("dashboard.settings.inspection.defects");
  const router = useRouter();
  const [isAdding, setIsAdding] = useState(false);
  const { isPending, add, fix } = useItemDefects({ productId, productUnitId });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("existing")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-m">
        <p className="text-body-s text-muted-foreground">
          {t("hint")}
          {productUnitId ? "" : ` ${t("onProduct")}`}
        </p>
        <DefectList
          defects={defects}
          action={
            canWrite
              ? ({ id }) => (
                  <Button
                    type="button"
                    variant="outline"
                    touch
                    disabled={isPending}
                    onClick={() => fix(id, () => router.refresh())}
                  >
                    {t("fixed")}
                  </Button>
                )
              : undefined
          }
        />
        {canWrite ? (
          <Button
            type="button"
            variant="outline"
            touch
            className="justify-self-start"
            onClick={() => setIsAdding(true)}
          >
            <PlusIcon data-slot="icon" />
            {t("add")}
          </Button>
        ) : null}
        {isAdding ? (
          <DefectDialog
            title={t("add")}
            isPending={isPending}
            onSave={(draft) =>
              add(draft, () => {
                setIsAdding(false);
                router.refresh();
              })
            }
            onClose={() => setIsAdding(false)}
          />
        ) : null}
      </CardContent>
    </Card>
  );
};
