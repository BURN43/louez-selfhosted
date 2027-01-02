"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  Button,
} from "@louez/ui";

interface ProductImageDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/** Asks before a photo leaves the product from its actions menu. */
export const ProductImageDeleteDialog = ({
  open,
  onOpenChange,
  onConfirm,
}: ProductImageDeleteDialogProps) => {
  const t = useTranslations("dashboard.products.form");
  const tCommon = useTranslations("common");

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogIcon tone="destructive">
            <Trash2 />
          </AlertDialogIcon>
          <AlertDialogTitle>{t("imageDeleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("imageDeleteDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter variant="stacked">
          <AlertDialogClose render={<Button type="button" variant="ghost" size="lg" />}>
            {tCommon("cancel")}
          </AlertDialogClose>
          <Button type="button" variant="destructive" size="xl" onClick={onConfirm}>
            {t("removeImage")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
