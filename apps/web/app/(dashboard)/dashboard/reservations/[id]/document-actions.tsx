"use client";

import type { ReactNode } from "react";

import { Ellipsis, Printer } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Button,
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "@louez/ui";
import { printOfDocument } from "@louez/types";
import { cn } from "@louez/utils";

import { usePrint } from "@/components/dashboard/printing/print-button";

import { IN_CARD_BUTTON, type SplitActionChoice } from "./split-action";

interface DocumentActionsProps {
  /** The main button's `data-attr` (`reservation-detail.<name>`). */
  dataAttr: string;
  /** What the buttons act on, for who cannot see the row they stand in. */
  name: string;
  /** The main action, sending where the store can. */
  children: ReactNode;
  onMain: () => void;
  /** The document to print, as the reservation's documents name it (`type:id`), and its PDF. */
  print?: { key: string; href: string };
  more: SplitActionChoice[];
  disabled?: boolean;
}

const TOUCH = "pointer-coarse:min-h-11";

/** One document's buttons, the same on every row: send it, print it, and the rest in a menu. */
export const DocumentActions = ({
  dataAttr,
  name,
  children,
  onMain,
  print,
  more,
  disabled,
}: DocumentActionsProps) => {
  const t = useTranslations();
  const target = print ? printOfDocument(print.key) : null;
  const printing = usePrint({
    documentType: target?.documentType ?? "invoice",
    ids: target ? [target.id] : [],
    browser: `${print?.href}?inline`,
    disabled: disabled || !print,
  });
  const button = { variant: "outline", size: "sm", disabled } as const;

  return (
    <span className="flex flex-wrap items-center justify-end gap-s">
      <Button
        {...button}
        className={cn(IN_CARD_BUTTON, TOUCH)}
        data-attr={`reservation-detail.${dataAttr}`}
        aria-description={name}
        onClick={onMain}
      >
        {children}
      </Button>
      {print ? (
        <Button
          {...button}
          className={cn(IN_CARD_BUTTON, TOUCH)}
          data-attr={`reservation-detail.${dataAttr}-print`}
          aria-description={name}
          isPending={printing.isPending}
          onClick={printing.print}
        >
          <Printer data-slot="icon" />
          {t("printing.print")}
        </Button>
      ) : null}
      {more.length > 0 || print ? (
        <Menu>
          <MenuTrigger
            render={
              <Button
                {...button}
                size="icon-sm"
                className={cn(IN_CARD_BUTTON, "pointer-coarse:size-11")}
                aria-label={t("dashboard.reservations.counter.primary.moreFor", { action: name })}
                data-attr={`reservation-detail.${dataAttr}-more`}
              />
            }
          >
            <Ellipsis aria-hidden />
          </MenuTrigger>
          <MenuPopup align="end" className="min-w-56">
            {more.map((item) => (
              <MenuItem
                key={item.id}
                className="pointer-coarse:min-h-11"
                disabled={Boolean(item.disabledReason)}
                data-attr={`reservation-detail.${item.id}`}
                onClick={item.onSelect}
              >
                {item.label}
              </MenuItem>
            ))}
            {print ? (
              <>
                {more.length > 0 ? <MenuSeparator /> : null}
                <MenuGroup>
                  <MenuGroupLabel>{t("printing.print")}</MenuGroupLabel>
                  {printing.choices}
                </MenuGroup>
              </>
            ) : null}
          </MenuPopup>
        </Menu>
      ) : null}
    </span>
  );
};
