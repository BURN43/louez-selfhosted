"use client";

import { useTranslations } from "next-intl";

import { useInstanceConfig } from "@/components/instance-provider";

interface SourceCodeLinkProps {
  className?: string;
}

/**
 * The offer of the running version's source to everyone who uses it (AGPL-3.0 section
 * 13). A legal notice, not a credit: no plan nor white-label option may hide it.
 */
export const SourceCodeLink = ({ className }: SourceCodeLinkProps) => {
  const t = useTranslations("common");
  const { sourceUrl } = useInstanceConfig();

  return (
    <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className={className}>
      {t("sourceCode")}
    </a>
  );
};
