"use client";

import { useTranslations } from "next-intl";

import { Alert, AlertDescription, AlertTitle, Button } from "@louez/ui";
import { PlusIcon, WarningIcon } from "@louez/ui/icons";

import type { DefectDraft } from "@/components/dashboard/defects/defect-dialog";
import { DefectDialog } from "@/components/dashboard/defects/defect-dialog";
import { DefectList, type ShownDefect } from "@/components/dashboard/defects/defect-list";
import { useItemDefects } from "@/components/dashboard/defects/use-item-defects";

/** A damage found at the return: on the item once the return is finished. */
export interface NewDamage extends DefectDraft {
  id: string;
}

interface ItemDefectsProps {
  item: { productId: string; productUnitId: string | null };
  isReturn: boolean;
  /** What was wrong already: at a return, as it left. */
  defects: ShownDefect[];
  damages: NewDamage[];
  /** The text the dialog opens with; null while it is closed. */
  draft: string | null;
  onDraft: (draft: string | null) => void;
  onDefects: (defects: ShownDefect[]) => void;
  onDamages: (damages: NewDamage[]) => void;
}

/**
 * What is wrong with one item. At the handover: what the customer does not
 * answer for, kept on the item until it is fixed. At the return: that list as
 * it was signed, and apart from it what is new.
 */
export const ItemDefects = ({
  item,
  isReturn,
  defects,
  damages,
  draft,
  onDraft,
  onDefects,
  onDamages,
}: ItemDefectsProps) => {
  const t = useTranslations("dashboard.settings.inspection.defects");
  const tCommon = useTranslations("common");
  const { isPending, add, fix } = useItemDefects(item);
  const title = isReturn ? t("addDamage") : t("add");

  const save = (next: DefectDraft) => {
    if (isReturn) {
      onDamages([...damages, { ...next, id: `damage-${Date.now()}` }]);
      onDraft(null);
      return;
    }
    add(next, (defect) => {
      onDefects([...defects, defect]);
      onDraft(null);
    });
  };

  return (
    <div className="mt-l grid grid-cols-1 gap-l">
      {defects.length > 0 || !isReturn ? (
        <section className="grid grid-cols-1 gap-s">
          <h3 className="text-body-m font-semibold">{isReturn ? t("atPickup") : t("existing")}</h3>
          {defects.length === 0 || (!item.productUnitId && !isReturn) ? (
            <p className="text-body-s text-muted-foreground">
              {[
                defects.length === 0 ? t("none") : null,
                item.productUnitId || isReturn ? null : t("onProduct"),
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
          ) : null}
          <DefectList
            defects={defects}
            action={
              isReturn
                ? undefined
                : ({ id }) => (
                    <Button
                      type="button"
                      variant="outline"
                      touch
                      disabled={isPending}
                      onClick={() =>
                        fix(id, () => onDefects(defects.filter((defect) => defect.id !== id)))
                      }
                    >
                      {t("fixed")}
                    </Button>
                  )
            }
          />
          {!isReturn && defects.some(({ isUnsafe }) => isUnsafe) ? (
            <Alert variant="error">
              <WarningIcon aria-hidden />
              <AlertTitle>{t("unsafe")}</AlertTitle>
              <AlertDescription>{t("unsafeHint")}</AlertDescription>
            </Alert>
          ) : null}
        </section>
      ) : null}
      {isReturn && damages.length > 0 ? (
        <section className="grid grid-cols-1 gap-s">
          <h3 className="text-body-m font-semibold text-destructive">{t("newDamage")}</h3>
          <DefectList
            defects={damages.map(({ photo, ...damage }) => ({
              ...damage,
              photoUrl: photo?.url ?? null,
            }))}
            action={({ id }) => (
              <Button
                type="button"
                variant="ghost"
                touch
                onClick={() => onDamages(damages.filter((damage) => damage.id !== id))}
              >
                {tCommon("delete")}
              </Button>
            )}
          />
          <p className="text-body-s text-muted-foreground">{t("newHint")}</p>
        </section>
      ) : null}
      <Button
        type="button"
        variant="outline"
        touch
        className="justify-self-start"
        onClick={() => onDraft("")}
      >
        <PlusIcon data-slot="icon" />
        {title}
      </Button>
      {draft === null ? null : (
        <DefectDialog
          title={title}
          description={draft}
          isPending={isPending}
          onSave={save}
          onClose={() => onDraft(null)}
        />
      )}
    </div>
  );
};
