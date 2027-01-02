"use client";

import { useId, useState } from "react";

import { Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogTitle,
  Input,
  Label,
} from "@louez/ui";

interface WorkstationNameDialogProps {
  trigger: "add" | "rename";
  name?: string;
  onSave: (name: string) => Promise<unknown>;
}

/** Names a workstation, a new one or one that is there. */
export const WorkstationNameDialog = ({
  trigger,
  name = "",
  onSave,
}: WorkstationNameDialogProps) => {
  const t = useTranslations("printing");
  const tCommon = useTranslations("common");
  const fieldId = useId();
  const [value, setValue] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const title = trigger === "add" ? t("add") : t("rename");

  const save = async () => {
    const trimmed = (value ?? "").trim();
    if (!trimmed) return;
    setIsSaving(true);
    try {
      await onSave(trimmed);
      setValue(null);
    } catch {
      // Said by the mutation; the name stays to try again.
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {trigger === "add" ? (
        <Button className="w-full max-sm:h-11 sm:w-auto" onClick={() => setValue(name)}>
          <Plus className="size-4" />
          {title}
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          className="max-sm:size-11"
          aria-label={`${title}: ${name}`}
          onClick={() => setValue(name)}
        >
          <Pencil className="size-4" />
        </Button>
      )}
      <Dialog open={value !== null} onOpenChange={(open) => !open && setValue(null)}>
        <DialogContent className="sm:max-w-sm">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{t("addText")}</DialogDescription>
            </DialogHeader>
            <DialogPanel className="space-y-m">
              <Label htmlFor={fieldId}>{t("name")}</Label>
              <Input
                id={fieldId}
                value={value ?? ""}
                maxLength={100}
                placeholder={t("namePlaceholder")}
                onChange={(event) => setValue(event.target.value)}
              />
            </DialogPanel>
            <DialogFooter variant="stacked">
              <Button type="button" variant="ghost" size="lg" onClick={() => setValue(null)}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" size="xl" disabled={!value?.trim()} isPending={isSaving}>
                {trigger === "add" ? t("next") : tCommon("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
