"use client";

import { useRef, useState } from "react";

import { useTranslations } from "next-intl";

import type { RentalContractAddition, RentalContractSection } from "@louez/types";
import {
  Button,
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@louez/ui";
import { Field, FieldControl, FieldDescription, FieldLabel } from "@louez/ui/components/field";
import {
  RENTAL_CONTRACT_PLACEHOLDERS,
  defaultRentalContract,
  rentalContractPlaceholdersIn,
} from "@louez/utils";

interface RentalContractSectionDialogProps {
  section: RentalContractSection | RentalContractAddition;
  categories: Array<{ id: string; name: string }>;
  onSave: (patch: Partial<RentalContractAddition>) => void;
  onClose: () => void;
}

/** One section of the terms: its heading, its text, and the values it can name. */
export function RentalContractSectionDialog({
  section,
  categories,
  onSave,
  onClose,
}: RentalContractSectionDialogProps) {
  const t = useTranslations("dashboard.settings.rentalContract.editor");
  const tCommon = useTranslations("common");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(section.title);
  const [text, setText] = useState(section.text);
  const isAddition = "categoryId" in section;
  const [categoryId, setCategoryId] = useState(isAddition ? section.categoryId : null);
  const defaults = defaultRentalContract();
  const original = [...defaults.sections, ...defaults.additions].find(
    ({ key }) => key === section.key,
  );
  const { unknown } = rentalContractPlaceholdersIn(text);

  const insert = (name: string) => {
    const field = textarea.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    const token = `[${name}]`;
    setText(`${text.slice(0, start)}${token}${text.slice(end)}`);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="grid gap-xl">
          <Field>
            <FieldLabel>{t("heading")}</FieldLabel>
            <FieldControl
              render={
                <Input
                  value={title}
                  maxLength={120}
                  onChange={(event) => setTitle(event.target.value)}
                />
              }
            />
          </Field>
          {isAddition ? (
            <Field className="grid gap-m">
              <FieldLabel id="addition-category">{t("category")}</FieldLabel>
              <Select
                items={categories.map(({ id, name }) => ({ value: id, label: name }))}
                value={categoryId}
                onValueChange={(next) => setCategoryId(next)}
              >
                <SelectTrigger
                  aria-labelledby="addition-category"
                  className="pointer-coarse:min-h-11"
                >
                  <SelectValue placeholder={t("chooseCategory")} />
                </SelectTrigger>
                <SelectContent>
                  {categories.map(({ id, name }) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>{t("categoryHint")}</FieldDescription>
            </Field>
          ) : null}
          <Field>
            <FieldLabel>{t("text")}</FieldLabel>
            <FieldControl
              render={
                <Textarea
                  ref={textarea}
                  rows={12}
                  value={text}
                  maxLength={6000}
                  onChange={(event) => setText(event.target.value)}
                />
              }
            />
            <FieldDescription>{t("textHint")}</FieldDescription>
          </Field>
          {unknown.length > 0 ? (
            <p role="status" className="text-body-m text-warning-ink">
              {t("unknown", { names: unknown.map((name) => `[${name}]`).join(", ") })}
            </p>
          ) : null}
          <div className="grid gap-m">
            <p className="text-body-m">{t("insert")}</p>
            <div className="flex flex-wrap gap-m">
              {RENTAL_CONTRACT_PLACEHOLDERS.map((name) => (
                <Button
                  key={name}
                  type="button"
                  variant="outline"
                  touch
                  // Keeps the cursor in the text on a mouse press.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => insert(name)}
                >
                  {name}
                </Button>
              ))}
            </div>
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            touch
            disabled={title === original?.title && text === original.text}
            onClick={() => {
              setTitle(original?.title ?? title);
              setText(original?.text ?? text);
            }}
          >
            {t("reset")}
          </Button>
          <Button type="button" variant="outline" touch onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            touch
            disabled={!title.trim()}
            onClick={() => onSave({ title, text, ...(isAddition ? { categoryId } : {}) })}
          >
            {t("apply")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
