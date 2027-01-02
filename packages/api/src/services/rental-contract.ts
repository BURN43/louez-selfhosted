import {
  categories,
  contractTemplates,
  db,
  documents,
  lockStoreRow,
  productCategories,
  products,
  reservations,
  stores,
  type Transaction,
} from "@louez/db";
import type { RentalContractTemplate, StoreSettings } from "@louez/types";
import {
  defaultRentalContract,
  fromStoredRentalContract,
  rentalContractHtml,
  withProductCategories,
} from "@louez/utils";
import { DEFAULT_CANCELLATION_POLICY, type RentalContractTemplateInput } from "@louez/validations";
import { and, eq, inArray, isNotNull, isNull, ne, notExists } from "drizzle-orm";
import { nanoid } from "nanoid";

import { platformErrors } from "../platform/errors";
import { companyContractLine, getCompanyIdentity } from "./company-identity";

/**
 * The store's rental terms. Each save adds a version (`contract_templates`)
 * and never changes one: a reservation keeps the version in force when it was
 * made, whatever the store writes later. The storefront's terms page shows
 * the current one in general words, kept in `stores.cgv` where every page
 * that links to the terms already reads them.
 */

type Executor = typeof db | Transaction;

export async function readRentalContract(
  storeId: string,
  templateId: string | null,
  executor: Executor = db,
): Promise<RentalContractTemplate | null> {
  if (!templateId) return null;
  const [row] = await executor
    .select({ content: contractTemplates.content })
    .from(contractTemplates)
    .where(and(eq(contractTemplates.id, templateId), eq(contractTemplates.storeId, storeId)));
  return row ? fromStoredRentalContract(row.content) : null;
}

/** The default additions, each for the categories whose products ask for it. */
async function suggestedAdditions(storeId: string) {
  const rows = await db
    .selectDistinct({ categoryId: productCategories.categoryId, assetType: products.assetType })
    .from(productCategories)
    .innerJoin(products, eq(products.id, productCategories.productId))
    .where(and(eq(products.storeId, storeId), ne(products.status, "archived")));
  return withProductCategories(defaultRentalContract().additions, rows);
}

/**
 * What the settings page edits: the terms in force, or the default ones
 * before a first save. Terms saved before an addition existed list it
 * switched off: nothing prints until the store saves it.
 */
export async function getRentalContractDraft(store: {
  id: string;
  settings: StoreSettings | null;
  contractTemplateId: string | null;
}): Promise<{ template: RentalContractTemplate; isActive: boolean }> {
  const saved = await readRentalContract(store.id, store.contractTemplateId);
  const suggested = await suggestedAdditions(store.id);
  if (saved) {
    const additions = suggested.map(
      (addition) =>
        saved.additions.find(({ key }) => key === addition.key) ?? { ...addition, enabled: false },
    );
    return { template: { ...saved, additions }, isActive: true };
  }
  const template = { ...defaultRentalContract(), additions: suggested };
  const policy = store.settings?.cancellationPolicy;
  if (policy?.enabled) {
    template.values.freeCancellationHours = policy.freeCancellationHours ?? null;
  }
  return { template, isActive: false };
}

/** The terms page of the storefront, from the terms and the company as they are now. */
async function writeTermsPage(
  tx: Transaction,
  storeId: string,
  template: RentalContractTemplate,
  currency: string,
) {
  const identity = await getCompanyIdentity(storeId, tx);
  await tx
    .update(stores)
    .set({
      cgv: rentalContractHtml(template, {
        company: identity && companyContractLine(identity),
        currency,
        booking: null,
      }),
      updatedAt: new Date(),
    })
    .where(eq(stores.id, storeId));
}

/** Adds a version and puts it in force for the reservations made from now on. */
async function addVersion(
  tx: Transaction,
  store: { id: string; contractTemplateId: string | null; currency: string },
  content: RentalContractTemplate,
) {
  const id = nanoid();
  await tx.insert(contractTemplates).values({ id, storeId: store.id, content });
  await tx.update(stores).set({ contractTemplateId: id }).where(eq(stores.id, store.id));
  if (!store.contractTemplateId) {
    // The first terms: the open reservations without any take them, and keep
    // them from then on. One whose contract already printed a text keeps that.
    await tx
      .update(reservations)
      .set({ contractTemplateId: id })
      .where(
        and(
          eq(reservations.storeId, store.id),
          isNull(reservations.contractTemplateId),
          inArray(reservations.status, ["quote", "pending", "confirmed", "ongoing"]),
          notExists(
            tx
              .select({ id: documents.id })
              .from(documents)
              .where(
                and(
                  eq(documents.reservationId, reservations.id),
                  eq(documents.type, "contract"),
                  isNotNull(documents.cgvSnapshot),
                ),
              ),
          ),
        ),
      );
  }
  await writeTermsPage(tx, store.id, content, store.currency);
}

/** Only the sections the contract knows, in their order, with categories of the store. */
async function checkedContent(
  tx: Transaction,
  storeId: string,
  input: RentalContractTemplateInput,
): Promise<RentalContractTemplate> {
  const defaults = defaultRentalContract();
  const wanted = input.additions.flatMap(({ categoryIds }) => categoryIds);
  const owned = new Set(
    wanted.length > 0
      ? (
          await tx
            .select({ id: categories.id })
            .from(categories)
            .where(and(eq(categories.storeId, storeId), inArray(categories.id, wanted)))
        ).map((category) => category.id)
      : [],
  );
  const textsOf = (section: { title: string; text: string; enabled: boolean }) => ({
    title: section.title,
    text: section.text,
    enabled: section.enabled && section.text.length > 0,
  });
  return {
    values: input.values,
    sections: defaults.sections.map((section) => {
      const sent = input.sections.find(({ key }) => key === section.key);
      return sent ? { ...section, ...textsOf(sent) } : section;
    }),
    additions: defaults.additions.map((addition) => {
      const sent = input.additions.find(({ key }) => key === addition.key);
      if (!sent) return addition;
      return {
        ...addition,
        ...textsOf(sent),
        categoryIds: [...new Set(sent.categoryIds)].filter((id) => owned.has(id)),
      };
    }),
  };
}

/**
 * Saves the terms as the page sends them. The free cancellation is the
 * reservation rules' own: saved there too, so the shop and the contract say
 * the same.
 */
export async function saveRentalContract(storeId: string, input: RentalContractTemplateInput) {
  await db.transaction(async (tx) => {
    if (!(await lockStoreRow(tx, storeId))) throw platformErrors.noStore();
    const [store] = await tx
      .select({ settings: stores.settings, contractTemplateId: stores.contractTemplateId })
      .from(stores)
      .where(eq(stores.id, storeId));
    if (!store?.settings) throw platformErrors.noStore();
    const content = await checkedContent(tx, storeId, input);
    const { settings } = store;
    await tx
      .update(stores)
      .set({
        settings: {
          ...settings,
          cancellationPolicy: {
            ...(settings.cancellationPolicy ?? DEFAULT_CANCELLATION_POLICY),
            freeCancellationHours: content.values.freeCancellationHours,
          },
        },
      })
      .where(eq(stores.id, storeId));
    await addVersion(
      tx,
      {
        id: storeId,
        contractTemplateId: store.contractTemplateId,
        currency: settings.currency ?? "EUR",
      },
      content,
    );
  });
}

/**
 * After the reservation rules changed, under the store's lock: terms that
 * print another free cancellation get a version with the new one.
 */
export async function syncRentalContractRules(tx: Transaction, storeId: string) {
  const [store] = await tx
    .select({ settings: stores.settings, contractTemplateId: stores.contractTemplateId })
    .from(stores)
    .where(eq(stores.id, storeId));
  const current = await readRentalContract(storeId, store?.contractTemplateId ?? null, tx);
  if (!store || !current) return;
  const freeCancellationHours = store.settings?.cancellationPolicy?.freeCancellationHours ?? null;
  if (freeCancellationHours === current.values.freeCancellationHours) return;
  await addVersion(
    tx,
    {
      id: storeId,
      contractTemplateId: store.contractTemplateId,
      currency: store.settings?.currency ?? "EUR",
    },
    { ...current, values: { ...current.values, freeCancellationHours } },
  );
}

/** After the company's details changed, under the store's lock: the terms page names it anew. */
export async function refreshTermsPage(tx: Transaction, storeId: string) {
  const [store] = await tx
    .select({ settings: stores.settings, contractTemplateId: stores.contractTemplateId })
    .from(stores)
    .where(eq(stores.id, storeId));
  const current = await readRentalContract(storeId, store?.contractTemplateId ?? null, tx);
  if (current) await writeTermsPage(tx, storeId, current, store?.settings?.currency ?? "EUR");
}
