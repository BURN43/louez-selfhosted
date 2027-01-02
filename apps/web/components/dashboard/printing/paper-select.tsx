"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import { LABEL_SIZES, type LabelSize, labelSize } from "@louez/api/contracts/printing";
import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@louez/ui";

import { isUsualLabelSize, labelSizeKey } from "@/lib/labels/label-layout";

const A4 = "a4";
const OTHER = "other";

interface PaperSelectProps {
  /** Null is A4. */
  size: LabelSize | null;
  onChange: (size: LabelSize | null) => void;
  allowA4?: boolean;
  disabled?: boolean;
}

/** The label sizes most printers hold, and any other, typed in millimetres. */
export const PaperSelect = ({ size, onChange, allowA4, disabled }: PaperSelectProps) => {
  const t = useTranslations("printing");
  const [isTyping, setIsTyping] = useState(false);
  const [width, setWidth] = useState(String(size?.width ?? ""));
  const [height, setHeight] = useState(String(size?.height ?? ""));
  const sizes = size && !isUsualLabelSize(size) ? [size, ...LABEL_SIZES] : LABEL_SIZES;
  const nameOf = (value: LabelSize | null) => (value ? t("labelOf", value) : t("a4Sheet"));
  const side = (text: string) => Number(text.trim().replace(",", "."));
  const typed = labelSize.safeParse({ width: side(width), height: side(height) });

  return (
    <div className="flex flex-wrap items-end gap-m">
      <Select
        value={isTyping ? OTHER : size ? labelSizeKey(size) : A4}
        disabled={disabled}
        onValueChange={(value) => {
          setIsTyping(value === OTHER);
          if (value === OTHER) return;
          onChange(sizes.find((candidate) => labelSizeKey(candidate) === value) ?? null);
        }}
      >
        <SelectTrigger aria-label={t("paper")} className="w-64 max-w-full max-sm:h-11">
          <SelectValue>{isTyping ? t("otherSize") : nameOf(size)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {allowA4 ? <SelectItem value={A4}>{nameOf(null)}</SelectItem> : null}
          {sizes.map((candidate) => (
            <SelectItem key={labelSizeKey(candidate)} value={labelSizeKey(candidate)}>
              {nameOf(candidate)}
            </SelectItem>
          ))}
          <SelectItem value={OTHER}>{t("otherSize")}</SelectItem>
        </SelectContent>
      </Select>
      {isTyping ? (
        <form
          className="flex flex-wrap items-end gap-m"
          onSubmit={(event) => {
            event.preventDefault();
            if (!typed.success) return;
            onChange(typed.data);
            setIsTyping(false);
          }}
        >
          {(
            [
              ["width", width, setWidth],
              ["height", height, setHeight],
            ] as const
          ).map(([name, value, setValue]) => (
            <label key={name} className="space-y-xs text-body-s">
              <span className="block">{t(name)}</span>
              <Input
                inputMode="decimal"
                className="w-24 max-sm:h-11"
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            </label>
          ))}
          <Button type="submit" variant="outline" className="max-sm:h-11" disabled={!typed.success}>
            {t("apply")}
          </Button>
        </form>
      ) : null}
    </div>
  );
};
