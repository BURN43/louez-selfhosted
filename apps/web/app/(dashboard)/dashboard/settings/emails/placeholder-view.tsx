"use client";

import type { EmailPlaceholderId } from "@louez/types";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

/** A placeholder by its name, as one piece that is typed around and deleted whole. */
export const PlaceholderView = ({ node, selected }: ReactNodeViewProps) => {
  const t = useTranslations("dashboard.settings.customerEmails.placeholders");
  const id: EmailPlaceholderId = node.attrs.id;
  return (
    <NodeViewWrapper
      as="span"
      className={cn(
        "mx-px inline-block rounded-md bg-[#eef1f6] px-1.5 align-baseline leading-[1.4] whitespace-nowrap text-[#2b3a55]",
        selected && "ring-2 ring-[#2b3a55]",
      )}
    >
      {t(id)}
    </NodeViewWrapper>
  );
};
