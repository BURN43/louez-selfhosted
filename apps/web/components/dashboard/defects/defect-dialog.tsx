"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import {
  Button,
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Switch,
} from "@louez/ui";
import { Field, FieldControl, FieldLabel } from "@louez/ui/components/field";

import {
  type CapturedPhoto,
  PhotoCapture,
} from "@/app/(dashboard)/dashboard/reservations/[id]/inspection/[type]/components/photo-capture";

export interface DefectDraft {
  description: string;
  isUnsafe: boolean;
  photo: CapturedPhoto | null;
}

interface DefectDialogProps {
  title: string;
  /** What the text starts with, such as the point that is not in order. */
  description?: string;
  isPending?: boolean;
  onSave: (draft: DefectDraft) => void;
  onClose: () => void;
}

/** What is wrong with an item: a short text, a photo when it helps, and whether it can still go out. */
export const DefectDialog = ({
  title,
  description = "",
  isPending = false,
  onSave,
  onClose,
}: DefectDialogProps) => {
  const t = useTranslations("dashboard.settings.inspection.defects");
  const tCommon = useTranslations("common");
  const [draft, setDraft] = useState<DefectDraft>({ description, isUnsafe: false, photo: null });
  const change = (patch: Partial<DefectDraft>) => setDraft((current) => ({ ...current, ...patch }));

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="grid gap-xl">
          <Field>
            <FieldLabel>{t("what")}</FieldLabel>
            <FieldControl
              render={
                <Input
                  value={draft.description}
                  maxLength={500}
                  placeholder={t("placeholder")}
                  onChange={(event) => change({ description: event.target.value })}
                />
              }
            />
          </Field>
          <div className="grid gap-m">
            <p className="text-body-m font-medium">{t("photo")}</p>
            <PhotoCapture
              compact
              maxPhotos={1}
              photos={draft.photo ? [draft.photo] : []}
              onPhotosChange={([photo]) => change({ photo: photo ?? null })}
            />
          </div>
          <label className="flex min-h-11 items-center justify-between gap-l text-body-m font-medium">
            {t("unsafe")}
            <Switch checked={draft.isUnsafe} onCheckedChange={(isUnsafe) => change({ isUnsafe })} />
          </label>
        </DialogPanel>
        <DialogFooter>
          <Button type="button" variant="outline" touch onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            touch
            isPending={isPending}
            disabled={!draft.description.trim() || draft.photo?.isUploading}
            onClick={() => onSave({ ...draft, description: draft.description.trim() })}
          >
            {tCommon("save")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
