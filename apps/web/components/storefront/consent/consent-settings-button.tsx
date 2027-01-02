"use client";

import { useTranslations } from "next-intl";

import { useConsent } from "@/contexts/consent-context";

/** Opens the choice again, to change or withdraw it; nothing where the store asks for none. */
export const ConsentSettingsButton = ({ className }: { className?: string }) => {
  const t = useTranslations("storefront.consent");
  const { canChoose, setSettingsOpen } = useConsent();
  if (!canChoose) return null;

  return (
    <button type="button" className={className} onClick={() => setSettingsOpen(true)}>
      {t("settings")}
    </button>
  );
};
