import { useTranslations } from "next-intl";

import { LegalSection } from "@/components/storefront/shell/legal-section";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";

/** Where the legal notice and the terms send a reader who asks about their data. */
export const PrivacyReference = () => {
  const t = useTranslations("storefront.privacy");

  return (
    <LegalSection title={t("short")}>
      <p>
        {t.rich("reference", {
          link: (chunks) => (
            <StorefrontLink
              href="/privacy"
              className="font-medium text-foreground underline underline-offset-4"
            >
              {chunks}
            </StorefrontLink>
          ),
        })}
      </p>
    </LegalSection>
  );
};
