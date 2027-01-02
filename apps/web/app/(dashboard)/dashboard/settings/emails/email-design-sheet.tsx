"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";
import { EMAIL_FONTS, type EmailDesign, type EmailFont } from "@louez/types";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetTitle,
  Switch,
  Textarea,
  toastManager,
} from "@louez/ui";

import { LogoUploadField } from "@/components/online-store/fields/logo-upload-field";
import { PrimaryColorField } from "@/components/online-store/fields/primary-color-field";
import { usePendingImageUploads } from "@/components/online-store/use-pending-image-uploads";
import { DEFAULT_PRIMARY_COLOR } from "@/components/online-store/util.online-store-form";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

interface EmailDesignSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saved: EmailDesign | undefined;
  storeColor: string | undefined;
  /** Shows the look on the e-mail behind, before it is saved. */
  onPreview: (design: EmailDesign | undefined) => void;
}

const FONTS = Object.keys(EMAIL_FONTS) as EmailFont[];
const FONT_NAMES = { arial: "Arial", verdana: "Verdana", georgia: "Georgia" } as const;

/** The look all the customer e-mails share; what is not set follows the store. */
export const EmailDesignSheet = ({
  open,
  onOpenChange,
  saved,
  storeColor = DEFAULT_PRIMARY_COLOR,
  onPreview,
}: EmailDesignSheetProps) => {
  const t = useTranslations("dashboard.settings.customerEmails.design");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const uploads = usePendingImageUploads();
  const [design, setDesign] = useState<EmailDesign>(saved ?? {});
  const save = useMutation(orpc.dashboard.customerEmails.saveDesign.mutationOptions());

  const fontName = (font: EmailFont) => (font === "system" ? t("fontSystem") : FONT_NAMES[font]);
  const change = (part: EmailDesign) => {
    const next = { ...design, ...part };
    setDesign(next);
    onPreview(next);
  };
  const handleOpenChange = (next: boolean) => {
    // Closed without saving: the e-mail goes back to the saved look.
    if (!next) {
      setDesign(saved ?? {});
      onPreview(saved);
    }
    onOpenChange(next);
  };

  const handleSave = () =>
    save.mutate(
      {
        logoUrl: design.logoUrl || null,
        color: design.color || null,
        font: design.font ?? "system",
        footer: design.footer?.trim() || null,
      },
      {
        onSuccess: () => {
          const replaced = saved?.logoUrl && saved.logoUrl !== design.logoUrl;
          uploads.settle({ logos: replaced ? [saved.logoUrl!] : [], heroes: [] });
          toastManager.add({ title: t("saved"), type: "success" });
          onOpenChange(false);
          router.refresh();
        },
        onError: (error) =>
          toastManager.add({ title: apiErrorText(error, tErrors), type: "error" }),
      },
    );

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
        </SheetHeader>
        <SheetPanel className="space-y-xl">
          <LogoUploadField
            id="email-logo"
            label={t("logo")}
            helper={t("logoHelp")}
            value={design.logoUrl ?? null}
            savedValue={saved?.logoUrl ?? null}
            uploads={uploads}
            surface="white"
            onChange={(logoUrl) => change({ logoUrl })}
          />
          <div className="space-y-l">
            <div className="flex min-h-11 items-center justify-between gap-m">
              <Label htmlFor="email-store-color">{t("storeColor")}</Label>
              <Switch
                id="email-store-color"
                checked={!design.color}
                onCheckedChange={(follows) => change({ color: follows ? null : storeColor })}
              />
            </div>
            {design.color && (
              <PrimaryColorField value={design.color} onChange={(color) => change({ color })} />
            )}
          </div>
          <div className="space-y-s">
            <Label htmlFor="email-font">{t("font")}</Label>
            <Select
              value={design.font ?? "system"}
              onValueChange={(font) => change({ font: font as EmailFont })}
            >
              <SelectTrigger id="email-font" className="max-md:min-h-11">
                <SelectValue>{fontName(design.font ?? "system")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {FONTS.map((font) => (
                  <SelectItem key={font} value={font}>
                    <span style={{ fontFamily: EMAIL_FONTS[font] ?? undefined }}>
                      {fontName(font)}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-s">
            <Label htmlFor="email-footer">{t("footer")}</Label>
            <Textarea
              id="email-footer"
              rows={3}
              maxLength={600}
              value={design.footer ?? ""}
              placeholder={t("footerPlaceholder")}
              onChange={(event) => change({ footer: event.target.value })}
            />
            <p className="text-body-s text-muted-foreground">{t("footerHelp")}</p>
          </div>
        </SheetPanel>
        <SheetFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            {tCommon("cancel")}
          </Button>
          <Button
            disabled={
              save.isPending ||
              uploads.isUploading ||
              (Boolean(design.color) && !/^#[0-9a-f]{6}$/i.test(design.color!))
            }
            onClick={handleSave}
          >
            {tCommon("save")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
