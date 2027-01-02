import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getLocale, getTranslations } from "next-intl/server";

import { SERVICE_REQUEST_KEPT_MONTHS } from "@louez/api/contracts/service-requests";
import { getCompanyIdentity } from "@louez/api/services/company-identity";

import { ConsentServiceList } from "@/components/storefront/consent/consent-service-list";
import { ConsentSettingsButton } from "@/components/storefront/consent/consent-settings-button";
import { LegalPageShell } from "@/components/storefront/shell/legal-page-shell";
import { LegalSection } from "@/components/storefront/shell/legal-section";
import { StoreIdentity } from "@/components/storefront/shell/store-identity";
import { RichText } from "@/components/storefront/ui/rich-text";
import { isAdvisorActiveForStore } from "@/lib/ai/advisor/eligibility";
import { loadActiveServices } from "@/lib/consent/active-services";
import { isGooglePlacesConfigured } from "@/lib/google-places";
import { generateStoreMetadata } from "@/lib/seo";
import { hasOwnPrivacyText } from "@/lib/service-requests/own-privacy-text";
import { getContactRecipient } from "@/lib/storefront/contact-recipient";
import { getStoreBySlug, type StorefrontStore } from "@/lib/storefront/get-store-by-slug";
import { loadServices } from "@/lib/storefront/services.queries";
import { resolveStoreContactChannels } from "@/lib/storefront/util.store-contact";
import { isGermanStore } from "@/lib/utils/util.german-store";

interface PrivacyPageProps {
  params: Promise<{ slug: string }>;
}

export const unstable_dynamicStaleTime = 300;

export const generateMetadata = async ({ params }: PrivacyPageProps): Promise<Metadata> => {
  const { slug } = await params;
  const [store, t, locale] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.privacy"),
    getLocale(),
  ]);

  if (!store) {
    return {};
  }

  return generateStoreMetadata(store, {
    title: `${t("title")} - ${store.name}`,
    description: t("metaDescription", { name: store.name }),
    path: "/privacy",
    locale,
  });
};

/**
 * What this store really does with personal data: a passage shows only when
 * what it tells about is in use. Change it with the code it describes
 * (docs/privacy/storefront.md).
 */
const StandardPrivacyText = async ({ store }: { store: StorefrontStore }) => {
  const [t, tLegal, active, hasAdvisor, services] = await Promise.all([
    getTranslations("storefront.privacy"),
    getTranslations("storefront.legal"),
    loadActiveServices(store),
    isAdvisorActiveForStore(store),
    loadServices(store.id),
  ]);
  const { form } = resolveStoreContactChannels(store);
  const keepsMessages = form !== null && getContactRecipient(form) === null;
  const searchesAddresses =
    Boolean(store.settings?.delivery?.enabled) && isGooglePlacesConfigured();
  const hasMap = active.includes("openfreemap");

  return (
    <>
      <LegalSection title={t("visit.title")}>
        <p>{t("visit.server")}</p>
        <p>{t("visit.statistics")}</p>
      </LegalSection>

      <LegalSection title={t("booking.title")}>
        <p>{t("booking.data")}</p>
        <p>{t("booking.account")}</p>
        {active.includes("stripe") ? <p>{t("booking.payment")}</p> : null}
      </LegalSection>

      <LegalSection title={tLegal("rental.title")}>
        <p>{tLegal("rental.documents")}</p>
        <p>{tLegal("rental.signature")}</p>
        <p>{tLegal("rental.emails")}</p>
        <p>{tLegal("rental.purpose")}</p>
      </LegalSection>

      {hasMap || searchesAddresses ? (
        <LegalSection title={t("maps.title")}>
          {hasMap ? <p>{t("maps.map")}</p> : null}
          {searchesAddresses ? <p>{t("maps.addresses")}</p> : null}
        </LegalSection>
      ) : null}

      <LegalSection title={t("contact.title")}>
        <p>{t("contact.text")}</p>
        {keepsMessages ? <p>{t("contact.kept", { months: SERVICE_REQUEST_KEPT_MONTHS })}</p> : null}
      </LegalSection>

      {services.length > 0 ? (
        <LegalSection title={tLegal("serviceRequests.title")}>
          <p>{tLegal("serviceRequests.data")}</p>
          <p>{tLegal("serviceRequests.purpose")}</p>
          <p>{tLegal("serviceRequests.photos", { name: store.name })}</p>
          <p>{tLegal("serviceRequests.retention", { months: SERVICE_REQUEST_KEPT_MONTHS })}</p>
        </LegalSection>
      ) : null}

      {hasAdvisor ? (
        <LegalSection title={t("advisor.title")}>
          <p>{t("advisor.text")}</p>
        </LegalSection>
      ) : null}

      <LegalSection title={t("recipients.title")}>
        <p>{t("recipients.text")}</p>
      </LegalSection>

      <LegalSection title={t("storage.title")}>
        <p>{t("storage.text")}</p>
      </LegalSection>

      <LegalSection title={t("rights.title")}>
        <p>{t("rights.text")}</p>
        <p>{t("rights.complaint")}</p>
      </LegalSection>
    </>
  );
};

const PrivacyPage = async ({ params }: PrivacyPageProps) => {
  const { slug } = await params;
  const [store, t, tConsent] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.privacy"),
    getTranslations("storefront.consent"),
  ]);

  if (!store) {
    notFound();
  }

  const services = await loadActiveServices(store);
  const identity = isGermanStore(store.settings) ? await getCompanyIdentity(store.id) : null;

  return (
    <LegalPageShell title={t("title")}>
      <LegalSection title={t("controller")}>
        <StoreIdentity store={store} identity={identity} />
      </LegalSection>

      {/* A store that wrote about personal data itself keeps to its own text. */}
      {store.legalNotice && hasOwnPrivacyText(store.legalNotice) ? (
        <RichText html={store.legalNotice} />
      ) : (
        <StandardPrivacyText store={store} />
      )}

      {/* Under either text: what the banner asks about, from the same list. */}
      <LegalSection title={tConsent("title")}>
        <ConsentServiceList services={services} storeName={store.name} />
        <ConsentSettingsButton className="inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4" />
      </LegalSection>
    </LegalPageShell>
  );
};

export default PrivacyPage;
