"use client";

import { type ReactNode, useId, useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { ChevronDown, Printer } from "lucide-react";
import { useTranslations } from "next-intl";

import { MAX_COPIES, type PrintOptions, type PrintRoute } from "@louez/api/contracts/printing";
import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@louez/ui";
import { cn } from "@louez/utils";

import { followPrintJob } from "@/components/dashboard/printing/follow-print-job";
import { PaperSelect } from "@/components/dashboard/printing/paper-select";
import { orpc } from "@/lib/orpc/react";

import { usePrintingWrite } from "./use-printing-write";

const COPIES = Array.from({ length: MAX_COPIES }, (_, index) => index + 1);

interface PrintRouteOptionsProps {
  route: PrintRoute;
  isLabel: boolean;
}

const Option = ({ id, label, hint, children }: OptionProps) => (
  <div className="flex items-center justify-between gap-l">
    <div className="min-w-0 space-y-xs">
      <Label htmlFor={id}>{label}</Label>
      {hint ? <p className="text-muted-foreground text-body-s">{hint}</p> : null}
    </div>
    {children}
  </div>
);
interface OptionProps {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}

/** How a document prints, folded away: most stores never need it. Saved as chosen. */
export const PrintRouteOptions = ({
  route: { documentType, options },
  isLabel,
}: PrintRouteOptionsProps) => {
  const t = useTranslations("printing");
  const tRoot = useTranslations();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const save = useMutation(usePrintingWrite(orpc.dashboard.printing.setOptions.mutationOptions()));
  const change = (values: Partial<PrintOptions>) =>
    save.mutate({ documentType, options: { ...options, ...values } });
  const test = useMutation({
    mutationFn: () =>
      followPrintJob(() => orpc.dashboard.printing.printTest.call({ documentType }), tRoot),
  });
  const toggle = (key: "duplex" | "grayscale") => (
    <Option id={`${id}-${key}`} label={t(key)}>
      <Switch
        id={`${id}-${key}`}
        checked={options[key]}
        disabled={save.isPending}
        onCheckedChange={(checked) => change({ [key]: checked })}
      />
    </Option>
  );

  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        className="-ms-l max-sm:h-11"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        {t("more")}
        <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} />
      </Button>
      {isOpen ? (
        <div className="space-y-l pt-m">
          {isLabel ? (
            <PaperSelect
              allowA4
              size={options.labelSize}
              disabled={save.isPending}
              onChange={(size) => change({ labelSize: size, mode: size ? options.mode : "driver" })}
            />
          ) : null}
          <Option id={`${id}-copies`} label={t("copies")}>
            <Select
              value={String(options.copies)}
              disabled={save.isPending}
              onValueChange={(copies) => change({ copies: Number(copies) })}
            >
              <SelectTrigger id={`${id}-copies`} className="w-20 max-sm:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COPIES.map((copies) => (
                  <SelectItem key={copies} value={String(copies)}>
                    {copies}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Option>
          {isLabel ? null : toggle("duplex")}
          {isLabel ? null : toggle("grayscale")}
          {isLabel && options.labelSize ? (
            <Option id={`${id}-mode`} label={t("direct")} hint={t("directHint")}>
              <Switch
                id={`${id}-mode`}
                className="shrink-0"
                checked={options.mode === "tspl"}
                disabled={save.isPending}
                onCheckedChange={(isDirect) => change({ mode: isDirect ? "tspl" : "driver" })}
              />
            </Option>
          ) : null}
          <Button
            variant="outline"
            className="max-sm:h-11"
            isPending={test.isPending}
            onClick={() => test.mutate()}
          >
            <Printer data-slot="icon" />
            {t("testTitle")}
          </Button>
        </div>
      ) : null}
    </div>
  );
};
