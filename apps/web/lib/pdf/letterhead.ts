import { isRunByOwner } from "@louez/api/contracts/company-fields";
import {
  companyAddressLine,
  companyNameLine,
  getCompanyIdentity,
} from "@louez/api/services/company-identity";
import { customers, db, reservations, stores } from "@louez/db";
import { resolveReservationBilling } from "@louez/utils";
import { eq } from "drizzle-orm";

import type { Locale } from "@/i18n/config";
import { isGermanStore } from "@/lib/utils/util.german-store";

import { getContractTranslations } from "./contract-i18n";
import { readStoreLogoForPdf } from "./image-utils";
import type { Letterhead } from "./letter";

/** Who the documents of a store are from, in the language given. */
export async function readLetterhead(storeId: string, locale: Locale): Promise<Letterhead> {
  const store = await db.query.stores.findFirst({ where: eq(stores.id, storeId) });
  if (!store) throw new Error(`Store not found: ${storeId}`);
  const identity = isGermanStore(store.settings) ? await getCompanyIdentity(store.id) : null;
  const { parties } = getContractTranslations(locale);
  const addressLine = (identity && companyAddressLine(identity)) ?? store.address;
  return {
    logoUrl: await readStoreLogoForPdf(store),
    accent: store.theme?.primaryColor ?? undefined,
    company: {
      name: identity ? companyNameLine(identity) : store.name,
      person:
        identity?.ownerName && identity.ownerName !== identity.name
          ? (isRunByOwner(identity.legalForm) ? parties.owner : parties.representedBy).replace(
              "{name}",
              identity.ownerName,
            )
          : null,
      address: identity?.street
        ? [identity.street, [identity.postalCode, identity.city].filter(Boolean).join(" ")]
        : [addressLine ?? ""],
      contact: [store.phone, store.email].flatMap((line) => line ?? []),
      tax: identity
        ? [
            identity.taxNumber && parties.taxNumber.replace("{number}", identity.taxNumber),
            identity.vatNumber && parties.vatNumber.replace("{number}", identity.vatNumber),
          ].flatMap((line) => line || [])
        : [],
    },
  };
}

/** The reservation's customer as an address is written, a line each. */
export async function readLetterRecipient(reservationId: string): Promise<string[]> {
  const [row] = await db
    .select({ reservation: reservations, customer: customers })
    .from(reservations)
    .innerJoin(customers, eq(customers.id, reservations.customerId))
    .where(eq(reservations.id, reservationId))
    .limit(1);
  if (!row) return [];
  const { customer } = row;
  return letterRecipient({ ...customer, ...resolveReservationBilling(row.reservation, customer) });
}

export const letterRecipient = (customer: {
  firstName: string;
  lastName: string;
  customerType?: string | null;
  companyName?: string | null;
  address?: string | null;
  postalCode?: string | null;
  city?: string | null;
}): string[] =>
  [
    customer.customerType === "business" ? customer.companyName : null,
    `${customer.firstName} ${customer.lastName}`.trim(),
    customer.address,
    [customer.postalCode, customer.city].filter(Boolean).join(" "),
  ].flatMap((line) => line || []);
