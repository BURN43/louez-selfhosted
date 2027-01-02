import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CheckIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { getSentServiceRequest } from "@louez/api/services/service-requests";
import { Button } from "@louez/ui";

import { OutcomeHeader } from "@/components/storefront/ui/outcome-header";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import { generateStoreMetadata } from "@/lib/seo";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";

interface SentRequestPageProps {
  params: Promise<{ slug: string; requestId: string }>;
}

export const instant = false;

export const generateMetadata = async ({ params }: SentRequestPageProps): Promise<Metadata> => {
  const { slug } = await params;
  const [store, t] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.services"),
  ]);
  return store
    ? generateStoreMetadata(store, { title: `${t("sent.title")} | ${store.name}`, noIndex: true })
    : {};
};

/** Anyone with the link sees it: the number and the services, never who asked. */
const SentRequestPage = async ({ params }: SentRequestPageProps) => {
  const { slug, requestId } = await params;
  const store = await getStoreBySlug(slug);
  const request = store ? await getSentServiceRequest(store.id, requestId) : null;
  if (!store || !request) notFound();
  const t = await getTranslations("storefront.services");

  return (
    <StorefrontSection width="narrow">
      <OutcomeHeader
        tone="success"
        icon={<CheckIcon />}
        title={t("sent.title")}
        description={t("sent.text", { name: store.name })}
      >
        <Button size="xl" variant="outline" render={<StorefrontLink href="/" />}>
          {t("sent.home")}
        </Button>
      </OutcomeHeader>
      <dl className="mx-auto mt-10 grid max-w-md gap-l corner-m border border-border p-xl text-body-m">
        <div className="flex justify-between gap-l">
          <dt className="text-muted-foreground">{t("sent.number")}</dt>
          <dd className="font-heavy tabular-nums">{request.number}</dd>
        </div>
        <div className="flex justify-between gap-l">
          <dt className="text-muted-foreground">{t("title")}</dt>
          <dd className="text-end font-semibold">{request.services.join(", ")}</dd>
        </div>
      </dl>
    </StorefrontSection>
  );
};

export default SentRequestPage;
