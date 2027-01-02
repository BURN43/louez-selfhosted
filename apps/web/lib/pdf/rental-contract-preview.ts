import { companyContractLine, getCompanyIdentity } from "@louez/api/services/company-identity";
import type { RentalContractTemplate } from "@louez/types";
import { rentalContractHtml } from "@louez/utils";
import { renderToBuffer } from "@react-pdf/renderer";

import { resolveStoreLocale } from "@/lib/i18n/store-locale";
import type { StoreWithFullData } from "@/lib/store-context";

import { getContractTranslations } from "./contract-i18n";
import { GermanContractDocument } from "./german-contract";
import { readLetterhead } from "./letterhead";

const DAY_MS = 86_400_000;

/** A contract that was never made, to read the terms on: every addition in it, sample amounts. */
export async function renderRentalContractPreview(
  store: StoreWithFullData,
  template: RentalContractTemplate,
): Promise<Buffer> {
  const identity = await getCompanyIdentity(store.id);
  const currency = store.settings?.currency ?? "EUR";
  const start = new Date();
  start.setUTCHours(8, 0, 0, 0);
  const locale = resolveStoreLocale(store.settings);
  // Three days of 40 € for each addition.
  const dailyPrice = (40 * template.additions.length).toFixed(2);
  const rentTotal = (120 * template.additions.length).toFixed(2);

  return renderToBuffer(
    GermanContractDocument({
      letterhead: await readLetterhead(store.id, locale),
      isSmallBusiness: identity?.smallBusiness,
      reservation: {
        number: "0000",
        startDate: new Date(start.getTime() + DAY_MS),
        endDate: new Date(start.getTime() + 4 * DAY_MS),
        subtotalAmount: rentTotal,
        depositAmount: "250.00",
        totalAmount: rentTotal,
        createdAt: new Date(),
        customer: {
          firstName: "Sabine",
          lastName: "Beispiel",
          email: "sabine@example.com",
          address: "Beispielweg 7",
          postalCode: "12345",
          city: "Musterstadt",
        },
        items: template.additions.map((addition) => ({
          productSnapshot: { name: addition.title },
          quantity: 1,
          unitPrice: "40.00",
          totalPrice: "120.00",
        })),
        payments: [],
      },
      store: {
        name: store.name,
        slug: store.slug,
      },
      document: { number: "MUSTER", generatedAt: new Date() },
      locale,
      translations: getContractTranslations(locale),
      currency,
      timezone: store.settings?.timezone,
      fullCgvHtml: rentalContractHtml(template, {
        company: identity && companyContractLine(identity),
        currency,
        booking: {
          rentTotal,
          deposit: "250.00",
          dailyPrice,
          categoryIds: template.additions.flatMap(({ categoryIds }) => categoryIds),
          extraDrivers: [],
        },
      }),
      hasRentalTerms: true,
      watermark: getContractTranslations(locale).previewWatermark,
    }),
  );
}
