import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getLocale, getTranslations } from "next-intl/server";

import { isRunByOwner } from "@louez/api/contracts/company-fields";
import {
  companyAddressLine,
  companyNameLine,
  getCompanyIdentity,
} from "@louez/api/services/company-identity";
import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@louez/ui/components/description-list";

import { SourceCodeLink } from "@/components/shared/source-code-link";
import { LegalPageShell } from "@/components/storefront/shell/legal-page-shell";
import { LegalSection } from "@/components/storefront/shell/legal-section";
import { RichText } from "@/components/storefront/ui/rich-text";
import { getHostedBy } from "@/lib/hosting";
import { hasOwnPrivacyText } from "@/lib/service-requests/own-privacy-text";
import { generateStoreMetadata } from "@/lib/seo";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import { isGermanStore } from "@/lib/utils/util.german-store";
import { loadServices } from "@/lib/storefront/services.queries";
import { SERVICE_REQUEST_KEPT_MONTHS } from "@louez/api/contracts/service-requests";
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
  const address = (identity && companyAddressLine(identity)) ?? store.address;
  // A store that wrote about personal data itself keeps to its own text.
  const showPrivacyDetails = !hasOwnPrivacyText(store.legalNotice);
  const showServiceRequests = showPrivacyDetails && (await loadServices(store.id)).length > 0;

  // The hosting line names LumyCloud, so it only holds on Louez Cloud; any other
  // instance is hosted by whoever runs it.
  const showHosting = getHostedBy() === "lumycloud";
  const contactLink = store.email ? (
    <a
      href={`mailto:${store.email}`}
      className="font-medium text-foreground underline underline-offset-4"
    >
      {store.email}
    </a>
  ) : (
    t("personalData.siteManager")
  );

  return (
    <LegalPageShell title={t("legalNotice.title")}>
      <LegalSection title={t("legalNotice.editorInfo")}>
        {/* A store in Germany names its company whatever else it writes, as the law asks. */}
        {hasRichTextContent(store.legalNotice) && !identity ? (
          <RichText html={store.legalNotice} />
        ) : (
          <DescriptionList layout="stacked">
            <DescriptionItem>
              <DescriptionTerm>{t("legalNotice.companyName")}</DescriptionTerm>
              <DescriptionDetails>
                {identity ? companyNameLine(identity) : store.name}
              </DescriptionDetails>
            </DescriptionItem>
            {identity?.ownerName ? (
              <DescriptionItem>
                <DescriptionTerm>
                  {isRunByOwner(identity.legalForm)
                    ? t("legalNotice.owner")
                    : t("legalNotice.representedBy")}
                </DescriptionTerm>
                <DescriptionDetails>{identity.ownerName}</DescriptionDetails>
              </DescriptionItem>
            ) : null}
            {address ? (
              <DescriptionItem>
                <DescriptionTerm>{t("legalNotice.headquarters")}</DescriptionTerm>
                <DescriptionDetails className="whitespace-pre-line">{address}</DescriptionDetails>
              </DescriptionItem>
            ) : null}
            {store.email ? (
              <DescriptionItem>
                <DescriptionTerm>{t("legalNotice.email")}</DescriptionTerm>
                <DescriptionDetails>
                  <a
                    href={`mailto:${store.email}`}
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {store.email}
                  </a>
                </DescriptionDetails>
              </DescriptionItem>
            ) : null}
            {store.phone ? (
              <DescriptionItem>
                <DescriptionTerm>{t("legalNotice.phone")}</DescriptionTerm>
                <DescriptionDetails>
                  <a
                    href={`tel:${store.phone}`}
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {store.phone}
                  </a>
                </DescriptionDetails>
              </DescriptionItem>
            ) : null}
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
          </DescriptionList>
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

      <LegalSection title={t("personalData.title")}>
        <p>{t("personalData.content1", { name: store.name })}</p>
        <p>
          {t("personalData.content2")} {contactLink}.
        </p>
      </LegalSection>

      {showPrivacyDetails ? (
        <LegalSection title={t("rental.title")}>
          <p>{t("rental.documents")}</p>
          <p>{t("rental.signature")}</p>
          <p>{t("rental.emails")}</p>
          <p>{t("rental.purpose")}</p>
        </LegalSection>
      ) : null}

      {showServiceRequests ? (
        <LegalSection title={t("serviceRequests.title")}>
          <p>{t("serviceRequests.data")}</p>
          <p>{t("serviceRequests.purpose")}</p>
          <p>{t("serviceRequests.photos", { name: store.name })}</p>
          <p>{t("serviceRequests.retention", { months: SERVICE_REQUEST_KEPT_MONTHS })}</p>
        </LegalSection>
      ) : null}
    </LegalPageShell>
  );
};

export default LegalNoticePage;
