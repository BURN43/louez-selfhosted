"use client";

import { useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  SERVICE_POINTS_MAX,
  SERVICE_TEXT_MAX,
  type StoreService,
} from "@louez/api/contracts/store-services";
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
  Drawer,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
  Input,
  Switch,
  Textarea,
} from "@louez/ui";
import {
  Field,
  FieldControl,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@louez/ui/components/field";
import { categoryIconSchema, type CategoryIcon as CategoryIconName } from "@louez/validations";

import { CategoryIcon } from "@/components/categories/category-icon";
import { CategoryIconControl } from "@/components/categories/category-icon-control";
import { useStorePrimaryColor } from "@/contexts/store-context";
import { useImageUpload } from "@/hooks/use-image-upload";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { orpc } from "@/lib/orpc/react";

import { ServiceImagesControl } from "./service-images-control";
import { SERVICE_ICONS, SERVICE_TEMPLATES } from "./service-templates";
import { useServicesWrite } from "./use-services-write";

interface ServiceEditorDrawerProps {
  open: boolean;
  /** Null for a new one: it starts from a template. */
  service: StoreService | null;
  inGermany: boolean;
  onClose: () => void;
}

interface Draft {
  name: string;
  description: string;
  /** One per line. */
  points: string;
  icon: CategoryIconName | null;
  images: string[];
  isActive: boolean;
}

const EMPTY_DRAFT: Draft = {
  name: "",
  description: "",
  points: "",
  icon: null,
  images: [],
  isActive: true,
};

const toLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

const toDraft = (service: StoreService): Draft => ({
  name: service.name,
  description: service.description ?? "",
  points: service.points.join("\n"),
  icon: categoryIconSchema.safeParse(service.icon).data ?? null,
  images: service.images,
  isActive: service.isActive,
});

/** One service: a template to start from, then its few fields. */
export const ServiceEditorDrawer = ({
  open,
  service,
  inGermany,
  onClose,
}: ServiceEditorDrawerProps) => {
  const t = useTranslations("dashboard.services");
  const tCommon = useTranslations("common");
  const primaryColor = useStorePrimaryColor();
  const files = useImageUpload("service");
  const [isUploading, setIsUploading] = useState(false);
  const [start, setStart] = useState<Draft | null>(service ? toDraft(service) : null);
  const [draft, setDraft] = useState<Draft>(start ?? EMPTY_DRAFT);
  const [needsRegister, setNeedsRegister] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const change = (values: Partial<Draft>) => setDraft((current) => ({ ...current, ...values }));

  const create = useMutation(
    useServicesWrite(orpc.dashboard.storeServices.create.mutationOptions()),
  );
  const update = useMutation(
    useServicesWrite(orpc.dashboard.storeServices.update.mutationOptions()),
  );
  const remove = useMutation(
    useServicesWrite(orpc.dashboard.storeServices.delete.mutationOptions()),
  );
  const isSaving = create.isPending || update.isPending;

  const savedImages = service?.images ?? [];
  const dropImages = (images: string[]) => {
    for (const image of images) void files.deleteImage(image).catch(() => undefined);
  };

  const isDirty = open && start !== null && JSON.stringify(start) !== JSON.stringify(draft);
  const { guard, dialog: leaveDialog } = useLeaveGuard(isDirty);
  const leave = () =>
    guard(() => {
      dropImages(draft.images.filter((image) => !savedImages.includes(image)));
      onClose();
    });

  const begin = (next: Draft, register = false) => {
    setStart(next);
    setDraft(next);
    setNeedsRegister(register);
  };

  const points = toLines(draft.points);
  const nameError = draft.name.trim().length < 2;
  const pointsError =
    points.length > SERVICE_POINTS_MAX || points.some((line) => line.length > 160);

  const save = async () => {
    if (nameError || pointsError) {
      setShowErrors(true);
      return;
    }
    const fields = { ...draft, points };
    try {
      if (service) await update.mutateAsync({ id: service.id, ...fields });
      else await create.mutateAsync(fields);
    } catch {
      // Said by the mutation; what was typed stays.
      return;
    }
    dropImages(savedImages.filter((image) => !draft.images.includes(image)));
    onClose();
  };

  const templates = (
    <>
      <DrawerHeader>
        <DrawerTitle>{t("add")}</DrawerTitle>
        <DrawerDescription>{t("templatesHint")}</DrawerDescription>
      </DrawerHeader>
      <DrawerPanel>
        <ul className="grid grid-cols-2 gap-m">
          {SERVICE_TEMPLATES.map((template) => {
            const register = inGermany && "needsRegister" in template;
            return (
              <li key={template.key} className="flex">
                <button
                  type="button"
                  onClick={() =>
                    begin(
                      {
                        name: t(`templates.${template.key}.name`),
                        description: t(`templates.${template.key}.description`),
                        points: t(`templates.${template.key}.points`),
                        icon: template.icon,
                        images: [],
                        isActive: !register,
                      },
                      register,
                    )
                  }
                  className={TEMPLATE_CLASS_NAME}
                >
                  <CategoryIcon icon={template.icon} color={primaryColor} className="size-10" />
                  <span className="hyphens-auto">{t(`templates.${template.key}.name`)}</span>
                </button>
              </li>
            );
          })}
          <li className="flex">
            <button
              type="button"
              onClick={() => begin(EMPTY_DRAFT)}
              className={TEMPLATE_CLASS_NAME}
            >
              <span className="flex size-10 items-center justify-center">
                <PlusIcon aria-hidden className="size-6" />
              </span>
              {t("blank")}
            </button>
          </li>
        </ul>
      </DrawerPanel>
    </>
  );

  const form = (
    <>
      <DrawerHeader>
        <DrawerTitle>{service ? t("edit") : t("add")}</DrawerTitle>
      </DrawerHeader>
      <DrawerPanel>
        <div className="space-y-xl">
          {needsRegister ? (
            <p className="corner-m bg-muted px-l py-m text-body-m">{t("registerHint")}</p>
          ) : null}
          <div className="flex items-center justify-between gap-l">
            <span id="service-active" className="text-body-m font-medium">
              {t("showInShop")}
            </span>
            <Switch
              aria-labelledby="service-active"
              checked={draft.isActive}
              onCheckedChange={(isActive) => change({ isActive })}
            />
          </div>
          <Field invalid={showErrors && nameError}>
            <FieldLabel>{t("name")}</FieldLabel>
            <FieldControl
              render={
                <Input
                  value={draft.name}
                  maxLength={120}
                  onChange={(event) => change({ name: event.target.value })}
                />
              }
            />
            <FieldError>{showErrors && nameError ? t("nameRequired") : null}</FieldError>
          </Field>
          <Field>
            <FieldLabel>{t("text")}</FieldLabel>
            <FieldControl
              render={
                <Textarea
                  rows={4}
                  value={draft.description}
                  maxLength={SERVICE_TEXT_MAX}
                  onChange={(event) => change({ description: event.target.value })}
                />
              }
            />
          </Field>
          <Field invalid={showErrors && pointsError}>
            <FieldLabel>{t("points")}</FieldLabel>
            <FieldControl
              render={
                <Textarea
                  rows={6}
                  value={draft.points}
                  onChange={(event) => change({ points: event.target.value })}
                />
              }
            />
            <FieldDescription>{t("pointsHint", { max: SERVICE_POINTS_MAX })}</FieldDescription>
            <FieldError>
              {showErrors && pointsError ? t("pointsTooMany", { max: SERVICE_POINTS_MAX }) : null}
            </FieldError>
          </Field>
          <CategoryIconControl
            icon={draft.icon}
            categoryName={draft.name}
            options={SERVICE_ICONS}
            hasHint={false}
            onChange={(icon) => change({ icon })}
          />
          <ServiceImagesControl
            images={draft.images}
            upload={files.uploadImage}
            isUploading={isUploading}
            onUploadingChange={setIsUploading}
            onChange={(images) => change({ images })}
          />
          {service ? (
            <Button
              type="button"
              variant="ghost"
              className="-ms-l text-destructive max-sm:h-11"
              onClick={() => setIsDeleting(true)}
            >
              <Trash2Icon data-slot="icon" />
              {t("delete")}
            </Button>
          ) : null}
        </div>
      </DrawerPanel>
      <DrawerFooter>
        <Button type="button" variant="outline" onClick={leave} disabled={isUploading}>
          {tCommon("cancel")}
        </Button>
        <Button
          type="button"
          isPending={isSaving}
          disabled={isUploading}
          onClick={() => void save()}
        >
          {tCommon("save")}
        </Button>
      </DrawerFooter>
    </>
  );

  return (
    <Drawer
      position="right"
      open={open}
      onOpenChange={(next) => {
        if (!next && !isUploading) leave();
      }}
    >
      <DrawerPopup variant="inset" showCloseButton>
        {start ? form : templates}
        {leaveDialog}
        <AlertDialog open={isDeleting} onOpenChange={setIsDeleting}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogIcon tone="destructive">
                <Trash2Icon />
              </AlertDialogIcon>
              <AlertDialogTitle>{t("deleteTitle", { name: service?.name ?? "" })}</AlertDialogTitle>
              <AlertDialogDescription>{t("deleteText")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter variant="stacked">
              <AlertDialogClose render={<Button type="button" variant="ghost" size="lg" />}>
                {tCommon("cancel")}
              </AlertDialogClose>
              <Button
                type="button"
                variant="destructive"
                size="xl"
                isPending={remove.isPending}
                onClick={() => {
                  if (!service) return;
                  remove.mutate(
                    { id: service.id },
                    {
                      onSuccess: () => {
                        dropImages([...new Set([...savedImages, ...draft.images])]);
                        onClose();
                      },
                    },
                  );
                }}
              >
                {tCommon("delete")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DrawerPopup>
    </Drawer>
  );
};

const TEMPLATE_CLASS_NAME =
  "flex min-h-28 w-full flex-col justify-between gap-m corner-m edge-s p-l text-start text-body-m font-heavy hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
