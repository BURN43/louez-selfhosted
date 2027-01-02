"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { updateInvoiceNumberingInput, type InvoiceNumbering } from "@louez/api/contracts/invoices";
import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  toastManager,
} from "@louez/ui";
import { Field, FieldControl, FieldLabel } from "@louez/ui/components/field";

import { apiErrorCode } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

const SERIES = [
  { title: "invoices", prefix: "invoicePrefix", next: "nextInvoiceNumber" },
  { title: "cancellations", prefix: "cancellationPrefix", next: "nextCancellationNumber" },
] as const;

/** The two number series: what their numbers start with, and the next one, which only goes up. */
export const InvoiceNumberingDialog = ({ numbering }: { numbering: InvoiceNumbering }) => {
  const t = useTranslations("dashboard.invoices.numbering");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({
    invoicePrefix: numbering.invoicePrefix,
    cancellationPrefix: numbering.cancellationPrefix,
    nextInvoiceNumber: String(numbering.nextInvoiceNumber),
    nextCancellationNumber: String(numbering.nextCancellationNumber),
  });
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    ...orpc.dashboard.settings.updateInvoiceNumbering.mutationOptions(),
    onSuccess: () => {
      toastManager.add({ title: t("saved"), type: "success" });
      setOpen(false);
      router.refresh();
    },
    onError: (failure) => {
      const code = apiErrorCode(failure);
      setError(
        code === "INVOICE_PREFIX_TAKEN"
          ? t("prefixTaken")
          : code === "INVOICE_NUMBER_TAKEN"
            ? t("numberTaken")
            : t("error"),
      );
    },
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const input = updateInvoiceNumberingInput.safeParse({
      ...values,
      nextInvoiceNumber: Number(values.nextInvoiceNumber),
      nextCancellationNumber: Number(values.nextCancellationNumber),
    });
    if (!input.success) {
      setError(t("invalid"));
      return;
    }
    setError(null);
    save.mutate(input.data);
  };
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setValues({ ...values, [key]: event.target.value });
  };

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {t("action")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="sm:max-w-lg">
          <form className="contents" onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>{t("title")}</DialogTitle>
              <DialogDescription>{t("description")}</DialogDescription>
            </DialogHeader>
            <DialogPanel className="flex flex-col gap-xl">
              {SERIES.map(({ title, prefix, next }) => (
                <fieldset key={title} className="flex flex-col gap-s">
                  <legend className="mb-s text-body-m font-medium">{t(title)}</legend>
                  <div className="grid grid-cols-2 gap-m">
                    <Field>
                      <FieldLabel>{t("prefix")}</FieldLabel>
                      <FieldControl
                        render={
                          <Input
                            value={values[prefix]}
                            maxLength={8}
                            autoCapitalize="characters"
                            autoComplete="off"
                            onChange={set(prefix)}
                          />
                        }
                      />
                    </Field>
                    <Field>
                      <FieldLabel>{t("next")}</FieldLabel>
                      <FieldControl
                        render={
                          <Input
                            value={values[next]}
                            inputMode="numeric"
                            maxLength={6}
                            autoComplete="off"
                            onChange={set(next)}
                          />
                        }
                      />
                    </Field>
                  </div>
                  <p className="text-body-s text-muted-foreground" aria-live="polite">
                    {t("preview", {
                      number: `${values[prefix].trim().toUpperCase()}-${numbering.year}-${values[next].padStart(4, "0")}`,
                    })}
                  </p>
                </fieldset>
              ))}
              {error ? (
                <p role="alert" className="text-body-m text-destructive">
                  {error}
                </p>
              ) : null}
            </DialogPanel>
            <DialogFooter variant="stacked">
              <Button type="button" variant="ghost" size="lg" onClick={() => setOpen(false)}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" size="xl" isPending={save.isPending}>
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </>
  );
};
