import {
  categories,
  db,
  inspectionTemplateFields,
  inspectionTemplates,
  lockStoreRow,
  productCategories,
  products,
} from "@louez/db";
import { meterUnitNamed } from "@louez/utils";
import type {
  InspectionChecklistInput,
  InspectionChecklistPoint,
  InspectionChecklistTargets,
} from "@louez/validations";
import { and, asc, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";

import { platformErrors } from "../platform/errors";

/**
 * What the store checks at each handover beside an item's state: points for
 * every item, and a list for a category or a product. An inspection copies
 * the name of each point it records, so a later change leaves it as it was.
 *
 * Each category and each product has a list of its own in the database. Those
 * saved together hold the same name and points, and show as one.
 */

export interface InspectionPoint extends InspectionChecklistPoint {
  id: string;
}

/** The list of one target; both ids are null for the points of every item. */
interface TargetList {
  categoryId: string | null;
  productId: string | null;
  name: string;
  points: InspectionPoint[];
}

export interface InspectionChecklist {
  name: string;
  targets: InspectionChecklistTargets;
  points: InspectionPoint[];
}

async function readTargetLists(storeId: string): Promise<TargetList[]> {
  const rows = await db
    .select({ template: inspectionTemplates, field: inspectionTemplateFields })
    .from(inspectionTemplateFields)
    .innerJoin(inspectionTemplates, eq(inspectionTemplates.id, inspectionTemplateFields.templateId))
    .where(and(eq(inspectionTemplates.storeId, storeId), eq(inspectionTemplates.isActive, true)))
    .orderBy(asc(inspectionTemplateFields.displayOrder), asc(inspectionTemplateFields.id));
  const lists = new Map<string, TargetList>();
  for (const { template, field } of rows) {
    const { fieldType } = field;
    if (fieldType !== "checkbox" && fieldType !== "number" && fieldType !== "text") continue;
    const { categoryId, productId, name } = template;
    const list = lists.get(template.id) ?? { categoryId, productId, name, points: [] };
    list.points.push({
      id: field.id,
      name: field.name,
      fieldType,
      numberUnit: field.numberUnit,
      appliesTo: field.appliesTo,
      isRequired: field.isRequired,
    });
    lists.set(template.id, list);
  }
  return [...lists.values()];
}

/** The store's checklists, the one of every item first, then by name. */
export async function listInspectionChecklists(storeId: string): Promise<InspectionChecklist[]> {
  const shown = new Map<string, InspectionChecklist>();
  for (const { categoryId, productId, name, points } of await readTargetLists(storeId)) {
    const isForAll = !categoryId && !productId;
    const key = JSON.stringify([isForAll, name, points.map((point) => ({ ...point, id: null }))]);
    const list = shown.get(key) ?? { name, targets: { categoryIds: [], productIds: [] }, points };
    if (categoryId) list.targets.categoryIds.push(categoryId);
    if (productId) list.targets.productIds.push(productId);
    shown.set(key, list);
  }
  const isForEvery = ({ targets }: InspectionChecklist) =>
    targets.categoryIds.length + targets.productIds.length === 0;
  return [...shown.values()].toSorted(
    (a, b) => Number(isForEvery(b)) - Number(isForEvery(a)) || a.name.localeCompare(b.name),
  );
}

const nameOf = (point: InspectionPoint) => point.name.trim().toLocaleLowerCase();

/** The same thing asked twice: one name, or one meter under two names. */
const isSamePoint = (a: InspectionPoint, b: InspectionPoint) => {
  const meter = a.fieldType === "number" ? meterUnitNamed(a.numberUnit) : null;
  return (
    nameOf(a) === nameOf(b) ||
    (meter !== null && b.fieldType === "number" && meterUnitNamed(b.numberUnit) === meter)
  );
};

/**
 * The points to check on each product, on this side of the rental: those of
 * every item, then those of the product's own list, or else of its
 * categories. What the closer list asks for as well is asked once, its way.
 */
export async function inspectionPointsOf(
  storeId: string,
  productIds: readonly string[],
  type: "departure" | "return",
): Promise<Map<string, InspectionPoint[]>> {
  if (productIds.length === 0) return new Map();
  const [lists, links] = await Promise.all([
    readTargetLists(storeId),
    db
      .select()
      .from(productCategories)
      .where(inArray(productCategories.productId, [...productIds])),
  ]);
  const everywhere = lists.filter(({ categoryId, productId }) => !categoryId && !productId);
  return new Map(
    productIds.map((id) => {
      const own = lists.filter(({ productId }) => productId === id);
      const closest =
        own.length > 0
          ? own
          : lists.filter(({ categoryId }) =>
              links.some((link) => link.productId === id && link.categoryId === categoryId),
            );
      const asked = (list: TargetList[]) =>
        list
          .flatMap(({ points }) => points)
          .filter(({ appliesTo }) => appliesTo === "both" || appliesTo === type);
      const closer = asked(closest).filter(
        (point, index, all) => all.findIndex((other) => isSamePoint(other, point)) === index,
      );
      return [
        id,
        [
          ...asked(everywhere).filter((point) => !closer.some((c) => isSamePoint(c, point))),
          ...closer,
        ],
      ];
    }),
  );
}

type Target = { scope: "store" | "category" | "product"; id: string | null };
const targetsOf = ({ categoryIds, productIds }: InspectionChecklistTargets): Target[] =>
  categoryIds.length + productIds.length === 0
    ? [{ scope: "store", id: null }]
    : [
        ...[...new Set(categoryIds)].map((id): Target => ({ scope: "category", id })),
        ...[...new Set(productIds)].map((id): Target => ({ scope: "product", id })),
      ];

/**
 * Saves a checklist for each of its targets, and takes it from those it no
 * longer has. A target with another list takes this one: there is one each.
 * A known point keeps its id, so that a return finds what its departure noted.
 */
export async function saveInspectionChecklist(
  storeId: string,
  { name, targets, previous, points }: InspectionChecklistInput,
) {
  await db.transaction(async (tx) => {
    // One list per target: the unique index cannot say so, as it holds nulls.
    if (!(await lockStoreRow(tx, storeId))) throw platformErrors.noStore();
    const idsOf = (rows: { id: string }[]) => new Set(rows.map(({ id }) => id));
    const owned = {
      category: idsOf(
        await tx
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.storeId, storeId)),
      ),
      product: idsOf(
        await tx.select({ id: products.id }).from(products).where(eq(products.storeId, storeId)),
      ),
    };
    const templates = await tx
      .select()
      .from(inspectionTemplates)
      .where(eq(inspectionTemplates.storeId, storeId));
    const templateOf = ({ scope, id }: Target) =>
      templates.find(
        (template) =>
          template.scope === scope &&
          (scope === "store" ||
            (scope === "category" ? template.categoryId : template.productId) === id),
      );
    const fields =
      templates.length > 0
        ? await tx
            .select({
              id: inspectionTemplateFields.id,
              templateId: inspectionTemplateFields.templateId,
              name: inspectionTemplateFields.name,
            })
            .from(inspectionTemplateFields)
            .where(
              inArray(
                inspectionTemplateFields.templateId,
                templates.map(({ id }) => id),
              ),
            )
        : [];

    // A target deleted meanwhile has nothing left to check.
    const wanted = targetsOf(targets).filter(
      ({ scope, id }) => scope === "store" || owned[scope].has(id ?? ""),
    );
    const kept = points.length > 0 ? wanted : [];
    const isKept = (target: Target) =>
      kept.some(({ scope, id }) => scope === target.scope && id === target.id);
    const dropped = (previous ? targetsOf(previous) : []).filter((target) => !isKept(target));
    const replaced = [...kept, ...dropped].flatMap((target) => templateOf(target)?.id ?? []);
    if (replaced.length > 0) {
      await tx
        .delete(inspectionTemplateFields)
        .where(inArray(inspectionTemplateFields.templateId, replaced));
    }
    for (const target of kept) {
      const existing = templateOf(target);
      const templateId = existing?.id ?? nanoid();
      if (existing) {
        await tx
          .update(inspectionTemplates)
          .set({ name, updatedAt: new Date() })
          .where(eq(inspectionTemplates.id, templateId));
      } else {
        await tx.insert(inspectionTemplates).values({
          id: templateId,
          storeId,
          scope: target.scope,
          categoryId: target.scope === "category" ? target.id : null,
          productId: target.scope === "product" ? target.id : null,
          name,
        });
      }
      // The dialog sends the ids of one target's points: the others' are found by name.
      const before = fields.filter((field) => field.templateId === templateId);
      const keptId = (id: string | null) => {
        const sent = fields.find((field) => field.id === id);
        const index = before.findIndex((field) => field.id === id || field.name === sent?.name);
        // Each once: a list sent with one twice gives the second its own.
        return index < 0 ? undefined : before.splice(index, 1)[0]?.id;
      };
      await tx.insert(inspectionTemplateFields).values(
        points.map(({ id, ...point }, displayOrder) => ({
          ...point,
          id: (id && keptId(id)) || nanoid(),
          templateId,
          numberUnit: point.fieldType === "number" ? point.numberUnit : null,
          displayOrder,
        })),
      );
    }
  });
}
