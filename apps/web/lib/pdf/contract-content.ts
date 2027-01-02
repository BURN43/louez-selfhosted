import { isRunByOwner } from "@louez/api/contracts/company-fields";
import { reservationBilledPeriod } from "@louez/api/services/billed-period";
import {
  getCustomerFieldValues,
  listCustomerFieldDefinitions,
} from "@louez/api/services/customer-fields";
import { listReservationItemDetails } from "@louez/api/services/customer-fields-online";
import {
  companyContractLine,
  companyNameLine,
  getCompanyIdentity,
} from "@louez/api/services/company-identity";
import { EXTRA_DRIVER_FIELD_KEY } from "@louez/api/services/extras";
import { readRentalContract } from "@louez/api/services/rental-contract";
import { getReservationUnitRecords } from "@louez/api/services/unit-checks";
import {
  db,
  documents,
  productCategories,
  reservations,
  stores,
  type Transaction,
} from "@louez/db";
import type {
  CustomerFieldDefinition,
  CustomerFieldValues,
  PricingBreakdown,
  ProductExtra,
} from "@louez/types";
import {
  isReservationItemInsured,
  rentalContractHtml,
  resolveReservationBilling,
} from "@louez/utils";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { getReservationInsuredProductIds } from "@/lib/reservations/get-insured-product-ids";
import { reservationCurrency } from "@/lib/reservations/payment-billing-facts";
import { getCustomerPaymentRows } from "@/lib/reservations/util.payment-status";
import { isGermanStore } from "@/lib/utils/util.german-store";

/** A read of the database, or of a write's transaction. */
export type DocumentReader = typeof db | Transaction;

const nonEmpty = (value: string | null | undefined): string | null =>
  value && value.trim().length > 0 ? value : null;

/** What a contract prints of a custom field: never its help text, form layout or settings. */
const printedField = (definition: CustomerFieldDefinition) => ({
  id: definition.id,
  label: definition.label,
  type: definition.type,
  format: definition.format,
  unit: definition.unit,
  appliesTo: definition.appliesTo,
  showOnContract: true as const,
  isActive: true as const,
});

const onContract = (definition: CustomerFieldDefinition) =>
  definition.isActive && definition.showOnContract;

/** The values of the fields given as the contract prints them: set, a checkbox only ticked. */
const valuesOf = (
  values: CustomerFieldValues,
  fields: ReadonlyArray<Pick<CustomerFieldDefinition, "id" | "type">>,
): CustomerFieldValues =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const value = values[field.id]?.trim() ?? "";
      return value === "" || (field.type === "checkbox" && value !== "true")
        ? []
        : [[field.id, value]];
    }),
  );

/**
 * One day of everything rented, at the price the booking was made with; null
 * when a line is not priced by the day, or its price was set by hand. An
 * extra is nothing that is brought back late.
 */
export const dailyPriceOf = (
  items: ReadonlyArray<{
    quantity: number;
    pricingBreakdown: PricingBreakdown | null;
    product: {
      pricingKind: string;
      pricingMode: string;
      basePeriodMinutes: number | null;
      extra: ProductExtra | null;
    } | null;
  }>,
): string | null => {
  let total = 0;
  const rented = items.filter(({ product }) => !product?.extra);
  for (const { product, quantity, pricingBreakdown } of rented) {
    if (!product || product.pricingKind !== "duration") return null;
    const isDaily = product.basePeriodMinutes
      ? product.basePeriodMinutes === 1440
      : product.pricingMode === "day";
    if (!isDaily || !pricingBreakdown || pricingBreakdown.isManualOverride) return null;
    total += pricingBreakdown.basePrice * quantity;
  }
  return rented.length > 0 ? total.toFixed(2) : null;
};

/**
 * Everything a contract prints but its signature, in no language: read once,
 * it gives the page the customer reads, the PDF they sign and the fingerprint
 * of both (lib/signing/document-snapshot.ts). Null while the contract has no
 * number yet (services/document-numbers.ts), or once the reservation is gone.
 */
export async function readContractContent(executor: DocumentReader, reservationId: string) {
  const reservation = await executor.query.reservations.findFirst({
    where: eq(reservations.id, reservationId),
    with: {
      items: {
        orderBy: (item, { asc }) => [asc(item.createdAt), asc(item.id)],
        with: {
          assignedUnits: { orderBy: (unit, { asc }) => [asc(unit.id)] },
          // What tells whether a line is billed by calendar days.
          product: {
            columns: { pricingKind: true, pricingMode: true, basePeriodMinutes: true, extra: true },
          },
        },
      },
      customer: true,
      payments: { orderBy: (payment, { asc }) => [asc(payment.createdAt), asc(payment.id)] },
    },
  });
  if (!reservation?.contractNumber) return null;
  const store = await executor.query.stores.findFirst({
    where: eq(stores.id, reservation.storeId),
  });
  if (!store) return null;
  const [working, customerFieldDefinitions, customerFieldValues, itemDetails] = await Promise.all([
    executor.query.documents.findFirst({
      where: and(
        eq(documents.reservationId, reservationId),
        eq(documents.type, "contract"),
        isNull(documents.version),
      ),
      columns: { cgvSnapshot: true },
      orderBy: asc(documents.id),
    }),
    listCustomerFieldDefinitions(store.id, { activeOnly: true, scope: "customer" }, executor),
    getCustomerFieldValues(store.id, reservation.customer.id, executor),
    listReservationItemDetails({ storeId: store.id, reservationId, audience: "team" }, executor),
  ]);
  const { customer } = reservation;
  // A final contract keeps the rental terms it was stored with (its working
  // copy's), whatever the store's setting now.
  const frozenCgv = working?.cgvSnapshot ?? null;
  // The lines its insurance contract covers, read now with the rest: what
  // the page shows, the PDF prints and the fingerprint covers.
  const insuredProductIds = await getReservationInsuredProductIds(
    {
      tulipContractId: reservation.tulipContractId,
      tulipContractStatus: reservation.tulipContractStatus,
      items: reservation.items,
    },
    executor,
  );
  const currency = reservationCurrency(reservation.currency, store.settings);
  const identity = isGermanStore(store.settings)
    ? await getCompanyIdentity(store.id, executor)
    : null;
  // The reservation keeps the terms of when it was made. One older than the
  // store's first terms prints what its contract froze, or else the current ones.
  const ownTerms = await readRentalContract(store.id, reservation.contractTemplateId, executor);
  const rentalTerms =
    ownTerms ??
    (frozenCgv === null
      ? await readRentalContract(store.id, store.contractTemplateId, executor)
      : null);
  const productIds = reservation.items.flatMap((item) => item.productId ?? []);
  const rentedCategories =
    rentalTerms && productIds.length > 0
      ? await executor
          .selectDistinct({ id: productCategories.categoryId })
          .from(productCategories)
          .where(inArray(productCategories.productId, productIds))
      : [];
  const driverLines = reservation.items.filter((item) => item.product?.extra?.kind === "driver");
  const extraDrivers = itemDetails.flatMap(({ reservationItemId, fields, units }) => {
    const nameField = fields.find((field) => field.key === EXTRA_DRIVER_FIELD_KEY);
    return nameField && driverLines.some((line) => line.id === reservationItemId)
      ? units.flatMap(({ values }) => values[nameField.id]?.trim() || [])
      : [];
  });
  const unitRecords = identity
    ? await getReservationUnitRecords({ storeId: store.id, reservationId }, executor)
    : [];
  const termsHtml =
    rentalTerms &&
    rentalContractHtml(rentalTerms, {
      company: identity && companyContractLine(identity),
      currency,
      booking: {
        rentTotal: reservation.totalAmount,
        deposit: reservation.depositAmount,
        dailyPrice: dailyPriceOf(reservation.items),
        categoryIds: rentedCategories.map((category) => category.id),
        extraDrivers: driverLines.length > 0 ? extraDrivers : null,
      },
    });
  // Only the custom fields the contract prints: one the team keeps for
  // itself changes nothing the customer signs.
  const customerFields = customerFieldDefinitions
    .filter(
      (definition) =>
        onContract(definition) &&
        (definition.appliesTo === "all" || definition.appliesTo === customer.customerType),
    )
    .map(printedField);

  return {
    number: reservation.contractNumber,
    reservation: {
      number: reservation.number,
      startDate: reservation.startDate,
      endDate: reservation.endDate,
      subtotalAmount: reservation.subtotalAmount,
      depositAmount: reservation.depositAmount,
      totalAmount: reservation.totalAmount,
      deliveryFee: reservation.deliveryFee,
      discountAmount: reservation.discountAmount,
      subtotalExclTax: reservation.subtotalExclTax,
      taxAmount: reservation.taxAmount,
      taxRate: reservation.taxRate,
      taxDisplayMode: reservation.taxDisplayMode,
      createdAt: reservation.createdAt,
      outboundMethod: reservation.outboundMethod,
      returnMethod: reservation.returnMethod,
      deliveryAddress: reservation.deliveryAddress,
      deliveryCity: reservation.deliveryCity,
      deliveryPostalCode: reservation.deliveryPostalCode,
      returnAddress: reservation.returnAddress,
      returnCity: reservation.returnCity,
      returnPostalCode: reservation.returnPostalCode,
      pickupLocationSnapshot: reservation.pickupLocationSnapshot,
      returnLocationSnapshot: reservation.returnLocationSnapshot,
    },
    customer: {
      firstName: customer.firstName,
      lastName: customer.lastName,
      email: customer.email,
      phone: customer.phone,
      address: customer.address,
      city: customer.city,
      postalCode: customer.postalCode,
      ...resolveReservationBilling(reservation, customer),
    },
    customerFields: {
      customerType: customer.customerType,
      definitions: customerFields,
      values: valuesOf(customerFieldValues, customerFields),
    },
    items: reservation.items.map((item) => ({
      id: item.id,
      insured: isReservationItemInsured(item, insuredProductIds),
      productSnapshot: {
        name: item.productSnapshot.name,
        description: item.productSnapshot.description ?? null,
      },
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalPrice: item.totalPrice,
      assignedUnitIdentifiers: item.assignedUnits.flatMap((unit) =>
        unit.identifierSnapshot ? [unit.identifierSnapshot] : [],
      ),
      /** The numbers of the units handed over, on a German store's contract. */
      units: unitRecords
        .filter((unit) => unit.reservationItemId === item.id)
        .map(({ assetNumber, licensePlate, vin, serialNumber }) => ({
          assetNumber,
          licensePlate,
          vin,
          serialNumber,
        })),
      mileage: item.productSnapshot.mileage ?? null,
      // Only where there is one: a contract waiting for its signature keeps its fingerprint.
      ...(item.productSnapshot.mileageAllowance
        ? { mileageAllowance: item.productSnapshot.mileageAllowance }
        : {}),
      /** What an extra covers, in the store's words. */
      extraDescription: item.product?.extra
        ? item.productSnapshot.description?.trim() || null
        : null,
    })),
    // Each line's details the contract prints, of the units it rents.
    itemDetails: itemDetails.flatMap((line) => {
      const fields = line.fields.filter(onContract).map(printedField);
      return fields.length > 0
        ? [
            {
              reservationItemId: line.reservationItemId,
              quantity: line.quantity,
              fields,
              units: line.units
                .filter((unit) => unit.unitIndex >= 0 && unit.unitIndex < line.quantity)
                .map((unit) => ({
                  unitIndex: unit.unitIndex,
                  participantName: unit.participantName,
                  values: valuesOf(unit.values, fields),
                })),
            },
          ]
        : [];
    }),
    // Of the deposit holds, the contract states the one on the customer's card, held
    // or captured: an attempt, a refusal, a second authorization and a released
    // hold are no payment of the contract.
    payments: getCustomerPaymentRows(reservation.payments, reservation.depositPaymentIntentId)
      .filter((payment) => !(payment.type === "deposit_hold" && payment.status === "cancelled"))
      .map((payment) => ({
        id: payment.id,
        amount: payment.amount,
        type: payment.type as "rental" | "deposit" | "deposit_return" | "damage",
        method: payment.method as "stripe" | "cash" | "card" | "transfer" | "check" | "other",
        status: payment.status as "pending" | "completed" | "failed" | "refunded",
        paidAt: payment.paidAt,
        createdAt: payment.createdAt,
      })),
    // The days billed when the reservation does not bill its pickup day.
    billedPeriod: reservationBilledPeriod(reservation, store.settings?.timezone),
    store: {
      id: store.id,
      name: store.name,
      slug: store.slug,
      logoUrl: store.logoUrl,
      darkLogoUrl: store.darkLogoUrl,
      theme: store.theme ? { mode: store.theme.mode } : null,
      address: store.address,
      phone: store.phone,
      email: store.email,
      /** The company as its own page gives it: its name, and who stands for it. */
      legalName: identity ? companyNameLine(identity) : null,
      owner:
        identity?.ownerName && identity.ownerName !== identity.name
          ? { name: identity.ownerName, isOwner: isRunByOwner(identity.legalForm) }
          : null,
      /** § 19 UStG: the contract says why it shows no VAT. */
      smallBusiness: identity?.smallBusiness ?? false,
      tvaNumber: identity ? identity.vatNumber : store.settings?.tax?.taxNumber || null,
      primaryColor: store.theme?.primaryColor || "#0066FF",
      billingAddress: identity?.street
        ? {
            useSameAsStore: false,
            address: identity.street,
            postalCode: identity.postalCode ?? undefined,
            city: identity.city ?? undefined,
          }
        : store.settings?.billingAddress || null,
    },
    currency,
    timezone: store.settings?.timezone || null,
    /** The terms are the contract's own, in full: no other condition is printed. */
    hasRentalTerms: Boolean(termsHtml),
    cgvHtml: termsHtml
      ? termsHtml
      : frozenCgv !== null
        ? nonEmpty(frozenCgv)
        : store.includeCgvInContract
          ? nonEmpty(store.cgv)
          : null,
    // A test reservation's contract binds no one (packages/db test-reservations.ts).
    isTest: reservation.isTest,
  };
}

export type ContractContent = NonNullable<Awaited<ReturnType<typeof readContractContent>>>;
