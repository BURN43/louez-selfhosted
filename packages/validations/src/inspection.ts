import { z } from "zod";

import { uploadedImageFileNameSchema } from "./image";
import { drawnSignatureSchema } from "./signature";

// ============================================================================
// Enums
// ============================================================================

export const inspectionTypeSchema = z.enum(["departure", "return"]);
export const inspectionStatusSchema = z.enum(["draft", "completed", "signed"]);
export const conditionRatingSchema = z.enum(["excellent", "good", "fair", "damaged"]);
export const inspectionTemplateScopeSchema = z.enum(["store", "category", "product"]);
export const inspectionFieldTypeSchema = z.enum(["checkbox", "rating", "text", "number", "select"]);
export const inspectionModeSchema = z.enum(["optional", "recommended", "required"]);

// ============================================================================
// Settings
// ============================================================================

/**
 * Schema for inspection settings in store configuration
 */
export const inspectionSettingsSchema = z.object({
  enabled: z.boolean(),
  mode: inspectionModeSchema,
  requireCustomerSignature: z.boolean(),
  autoGeneratePdf: z.boolean(),
  maxPhotosPerItem: z.number().int().min(1).max(50),
});

export type InspectionSettingsInput = z.infer<typeof inspectionSettingsSchema>;

// ============================================================================
// Template Fields
// ============================================================================

/**
 * Schema for a template field
 */
export const inspectionTemplateFieldSchema = z.object({
  id: z.string().length(21).optional(),
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional().nullable(),
  fieldType: inspectionFieldTypeSchema,
  options: z.array(z.string().max(100)).max(20).optional().nullable(),
  ratingMin: z.number().int().min(0).max(10).optional().nullable(),
  ratingMax: z.number().int().min(1).max(10).optional().nullable(),
  numberUnit: z.string().max(50).optional().nullable(),
  isRequired: z.boolean().default(false),
  sectionName: z.string().max(100).optional().nullable(),
  displayOrder: z.number().int().min(0).default(0),
});

export type InspectionTemplateFieldInput = z.infer<typeof inspectionTemplateFieldSchema>;

// ============================================================================
// Templates
// ============================================================================

/**
 * Schema for creating/updating an inspection template
 */
export const inspectionTemplateSchema = z
  .object({
    name: z.string().min(1).max(255),
    description: z.string().max(2000).optional().nullable(),
    scope: inspectionTemplateScopeSchema,
    categoryId: z.string().length(21).optional().nullable(),
    productId: z.string().length(21).optional().nullable(),
    isActive: z.boolean().default(true),
    fields: z.array(inspectionTemplateFieldSchema).min(1).max(50),
  })
  .refine(
    (data) => {
      // Category scope requires categoryId
      if (data.scope === "category" && !data.categoryId) {
        return false;
      }
      // Product scope requires productId
      if (data.scope === "product" && !data.productId) {
        return false;
      }
      return true;
    },
    {
      message: "Category ID required for category scope, Product ID required for product scope",
    },
  );

export type InspectionTemplateInput = z.infer<typeof inspectionTemplateSchema>;

/** One point of a store's checklist, as the settings page edits it. */
export const inspectionChecklistPointSchema = z.object({
  /** Kept by a point that exists: a return then finds what the departure recorded for it. */
  id: z.string().length(21).nullable(),
  name: z.string().trim().min(1).max(255),
  fieldType: z.enum(["checkbox", "number", "text"]),
  numberUnit: z.string().trim().max(50).nullable(),
  appliesTo: z.enum(["both", "departure", "return"]),
  isRequired: z.boolean(),
});
export type InspectionChecklistPoint = z.infer<typeof inspectionChecklistPointSchema>;

/** What a checklist is for: an empty one is for every item. */
export const inspectionChecklistTargetsSchema = z.object({
  categoryIds: z.array(z.string().min(1).max(21)).max(100),
  productIds: z.array(z.string().min(1).max(21)).max(100),
});
export type InspectionChecklistTargets = z.infer<typeof inspectionChecklistTargetsSchema>;

/** A checklist as its dialog saves it; without points, it is deleted. */
export const inspectionChecklistSchema = z.object({
  name: z.string().trim().min(1).max(255),
  targets: inspectionChecklistTargetsSchema,
  /** What it was for when the dialog opened; null for a new one. */
  previous: inspectionChecklistTargetsSchema.nullable(),
  points: z.array(inspectionChecklistPointSchema).max(50),
});
export type InspectionChecklistInput = z.infer<typeof inspectionChecklistSchema>;

// ============================================================================
// Field Values
// ============================================================================

/**
 * Schema for a field value during inspection
 */
export const inspectionFieldValueSchema = z.object({
  templateFieldId: z.string().length(21),
  /** The meter's own point (`METER_POINT_ID`) is on no checklist: its name, as the team read it. */
  label: z.string().trim().min(1).max(100).optional(),
  checkboxValue: z.boolean().optional().nullable(),
  ratingValue: z.number().int().min(0).max(10).optional().nullable(),
  textValue: z.string().max(5000).optional().nullable(),
  numberValue: z.number().optional().nullable(),
  selectValue: z.string().max(255).optional().nullable(),
  hasIssue: z.boolean().default(false),
});

export type InspectionFieldValueInput = z.infer<typeof inspectionFieldValueSchema>;

/**
 * A photo the wizard uploaded: its file name in the store's inspections
 * folder. The server derives the stored key and URL from it.
 */
export const inspectionPhotoSchema = z.object({
  key: uploadedImageFileNameSchema,
  caption: z.string().max(500).optional().nullable(),
});

export type InspectionPhotoInput = z.infer<typeof inspectionPhotoSchema>;

// ============================================================================
// Defects
// ============================================================================

/** What is wrong with an item, as the team writes it down. */
export const defectFactsSchema = z.object({
  description: z.string().trim().min(1).max(500),
  /** The item should not be used or driven with it. */
  isUnsafe: z.boolean(),
  photoKey: uploadedImageFileNameSchema.nullable(),
});
export type DefectFacts = z.infer<typeof defectFactsSchema>;

export const createDefectSchema = defectFactsSchema.extend({
  productId: z.string().min(1).max(21),
  /** Null where the product's units are not told apart. */
  productUnitId: z.string().min(1).max(21).nullable(),
});
export type CreateDefectInput = z.infer<typeof createDefectSchema>;

// ============================================================================
// Inspection Items
// ============================================================================

/**
 * Schema for an inspection item
 */
export const inspectionItemSchema = z.object({
  reservationItemId: z.string().length(21),
  productUnitId: z.string().length(21).optional().nullable(),
  overallCondition: conditionRatingSchema,
  isClean: z.boolean().optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
  fieldValues: z.array(inspectionFieldValueSchema).default([]),
  photos: z.array(inspectionPhotoSchema).max(50).default([]),
  /** What a return found that was not there when the item left. Ignored on a departure. */
  newDamages: z.array(defectFactsSchema).max(20).optional(),
});

export type InspectionItemInput = z.infer<typeof inspectionItemSchema>;

// ============================================================================
// Create Inspection
// ============================================================================

/**
 * Schema for creating a new inspection
 */
export const createInspectionSchema = z.object({
  reservationId: z.string().length(21),
  type: inspectionTypeSchema,
  templateId: z.string().length(21).optional().nullable(),
  notes: z.string().max(10000).optional().nullable(),
  items: z.array(inspectionItemSchema).min(1),
  /** What a return keeps from the deposit. Ignored on a departure. */
  depositDeductions: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(200),
        amount: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/),
        /** Damage is charged without VAT, as compensation; the rest as a service. */
        kind: z.enum(["service", "damage"]).default("service"),
        /**
         * The item whose extra kilometres it charges, as counted: the server counts them again
         * and refuses another amount. Left out once the team typed its own.
         */
        mileageOf: z
          .object({
            reservationItemId: z.string().length(21),
            productUnitId: z.string().length(21).nullable(),
          })
          .optional(),
      }),
    )
    .max(20)
    .optional(),
});

export type CreateInspectionInput = z.infer<typeof createInspectionSchema>;

// ============================================================================
// Update Inspection
// ============================================================================

/**
 * Schema for updating inspection notes
 */
export const updateInspectionNotesSchema = z.object({
  notes: z.string().max(10000).optional().nullable(),
});

/**
 * Schema for updating an inspection item
 */
export const updateInspectionItemSchema = z.object({
  overallCondition: conditionRatingSchema.optional(),
  notes: z.string().max(5000).optional().nullable(),
  fieldValues: z.array(inspectionFieldValueSchema).optional(),
});

// ============================================================================
// Complete Inspection
// ============================================================================

/**
 * Schema for completing an inspection
 */
export const completeInspectionSchema = z.object({
  notes: z.string().max(10000).optional().nullable(),
  hasDamage: z.boolean(),
  damageDescription: z.string().max(5000).optional().nullable(),
  estimatedDamageCost: z
    .number()
    .min(0)
    .max(1000000)
    .optional()
    .nullable()
    .transform((val) => (val === undefined ? null : val)),
  /** The signature of the member who completes it, as a PNG data URL. */
  staffSignature: drawnSignatureSchema.optional().nullable(),
});

export type CompleteInspectionInput = z.infer<typeof completeInspectionSchema>;

// ============================================================================
// Damage Recording
// ============================================================================

/**
 * Schema for recording damage
 */
export const recordDamageSchema = z.object({
  inspectionId: z.string().length(21),
  description: z.string().min(10).max(2000),
  estimatedCost: z.number().min(0).max(1000000).optional().nullable(),
  setUnitToMaintenance: z.boolean().default(true),
});

export type RecordDamageInput = z.infer<typeof recordDamageSchema>;
