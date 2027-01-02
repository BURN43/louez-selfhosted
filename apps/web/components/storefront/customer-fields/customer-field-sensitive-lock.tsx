"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";

import { HelpTip } from "@/components/storefront/ui/help-tip";

import { useStore } from "@/contexts/store-context";

/**
 * Lock beside the label of a sensitive field. Its tooltip answers "why do they
 * need my ID number?" before the customer has to ask.
 */
export const CustomerFieldSensitiveLock = () => {
  const t = useTranslations("storefront.customerFields");
  const { storeName } = useStore();
  const note = t("sensitiveNote", { store: storeName });

  return (
    <HelpTip className="-my-xs" icon={<Lock aria-hidden className="size-4" />} label={note}>
      {note}
    </HelpTip>
  );
};
