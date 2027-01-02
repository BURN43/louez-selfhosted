import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getLocale, getTranslations } from "next-intl/server";

import { getCompanyIdentity } from "@louez/api/services/company-identity";
import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionTerm,
} from "@louez/ui/components/description-list";

import { SourceCodeLink } from "@/components/shared/source-code-link";
import { LegalPageShell } from "@/components/storefront/shell/legal-page-shell";
import { LegalSection } from "@/components/storefront/shell/legal-section";
import { PrivacyReference } from "@/components/storefront/shell/privacy-reference";
import { StoreIdentity } from "@/components/storefront/shell/store-identity";
import { RichText } from "@/components/storefront/ui/rich-text";
import { getHostedBy } from "@/lib/hosting";
import { generateStoreMetadata } from "@/lib/seo";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import { isGermanStore } from "@/lib/utils/util.german-store";
import { hasRichTextContent } from "@louez/utils";

interface LegalNoticePageProps {
  params: Promise<{ slug: string }>;
}

export const unstable_dynamicStaleTime = 300;

export const generateMetadata = async ({ params }: LegalNoticePageProps): Promise<Metadata> => {
  const { slug } = await params;
  const [store, t, locale] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.legal"),
    getLocale(),
  ]);

  if (!store) {
    return {};
  }

  return generateStoreMetadata(
    {
      id: store.id,
      demoVertical: store.demoVertical,
      allowSearchIndexing: store.allowSearchIndexing,
      name: store.name,
      slug: store.slug,
      tagline: store.tagline,
      faviconUrl: store.faviconUrl,
      settings: store.settings,
      theme: store.theme,
    },
    {
      title: `${t("legalNotice.title")} - ${store.name}`,
      description: t("legalNotice.metaDescription", { name: store.name }),
      path: "/legal",
      locale,
    },
  );
};

const LegalNoticePage = async ({ params }: LegalNoticePageProps) => {
  const { slug } = await params;
  const [store, t] = await Promise.all([getStoreBySlug(slug), getTranslations("storefront.legal")]);

  if (!store) {
    notFound();
  }

  const identity = isGermanStore(store.settings) ? await getCompanyIdentity(store.id) : null;

  // The hosting line names LumyCloud, so it only holds on Louez Cloud; any other
  // instance is hosted by whoever runs it.
  const showHosting = getHostedBy() === "lumycloud";

  return (
    <LegalPageShell title={t("legalNotice.title")}>
      <LegalSection title={t("legalNotice.editorInfo")}>
        {/* A store in Germany names its company whatever else it writes, as the law asks. */}
        {hasRichTextContent(store.legalNotice) && !identity ? (
          <RichText html={store.legalNotice} />
        ) : (
          <StoreIdentity store={store} identity={identity}>
            {identity?.registerCourt && identity.registerNumber ? (
              <DescriptionItem>
                <DescriptionTerm>{t("legalNotice.register")}</DescriptionTerm>
                <DescriptionDetails>
                  {identity.registerCourt}, {identity.registerNumber}
                </DescriptionDetails>
              </DescriptionItem>
            ) : null}
            {identity?.vatNumber ? (
              <DescriptionItem>
                <DescriptionTerm>{t("legalNotice.vatNumber")}</DescriptionTerm>
                <DescriptionDetails>{identity.vatNumber}</DescriptionDetails>
              </DescriptionItem>
            ) : null}
          </StoreIdentity>
        )}
        {identity && hasRichTextContent(store.legalNotice) ? (
          <RichText html={store.legalNotice} />
        ) : null}
      </LegalSection>

      {showHosting ? (
        <LegalSection title={t("hosting.title")}>
          <p>{t("hosting.description")}</p>
        </LegalSection>
      ) : null}

      {/* The offer AGPL-3.0 section 13 requires: always shown, whatever the plan or settings. */}
      <LegalSection title={t("software.title")}>
        <p>
          {t("software.description")}{" "}
          <SourceCodeLink className="font-medium text-foreground underline underline-offset-4" />
        </p>
      </LegalSection>

      <LegalSection title={t("intellectualProperty.title")}>
        <p>{t("intellectualProperty.content1", { name: store.name })}</p>
        <p>{t("intellectualProperty.content2", { name: store.name })}</p>
      </LegalSection>

      <PrivacyReference />
    </LegalPageShell>
  );
};

export default LegalNoticePage;
