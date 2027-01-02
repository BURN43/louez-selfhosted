"use client";

import { useMemo, useRef, useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, ChevronsUpDown, Plus, Search, Settings2, X } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Badge,
  Button,
  Combobox,
  ComboboxCollection,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxTrigger,
  toastManager,
} from "@louez/ui";
import { cn, findMatchingVariant, normalizeAxisKey } from "@louez/utils";

import {
  buildVariantRegistry,
  type VariantCatalogDefinition,
  type VariantRegistryEntry,
} from "@/components/dashboard/util.variant-registry";
import {
  VariantManagerDrawer,
  type WithdrawnVariant,
} from "@/components/dashboard/variant-manager";
import { apiErrorKey } from "@/lib/orpc/errors";
import { invalidateVariantCatalog } from "@/lib/orpc/invalidation";
import { orpc } from "@/lib/orpc/react";
import { productsQueries } from "@/lib/queries/products.queries";
import { resolveVariantPresets } from "@/lib/variant-presets";

interface BookingAttributeAxisInput {
  key: string;
  label: string;
  position: number;
}

interface EnsureDefinitionInput {
  key?: string;
  label: string;
  kind: "size" | "color" | "custom";
  isActive?: boolean;
  values: Array<{ label: string; colorHex?: string }>;
}

// Variant chips on unit rows and in the popup: stone. The colours only told
// axes apart (categorical); colour is kept for status and choice.
const AXIS_CHIP_CLASS = "bg-muted text-foreground";

interface VariantItemData {
  value: string;
  label: string;
  axisKey: string;
  axisLabel: string;
  axisIndex: number;
  colorHex: string | null;
  kind?: "create";
}

interface VariantGroupData {
  value: string;
  label: string;
  colorIndex: number;
  items: VariantItemData[];
}

const getVariantSearchRank = (label: string, query: string) => {
  if (!query) return 0;

  const normalizedLabel = normalizeAxisKey(label);
  const normalizedQuery = normalizeAxisKey(query);
  if (normalizedLabel === normalizedQuery) return 0;
  if (normalizedLabel.startsWith(normalizedQuery)) return 1;
  if (normalizedLabel.includes(normalizedQuery)) return 2;
  return 3;
};

/** Real color swatch — only shown for values of a color-kind variant. */
function ColorSwatch({ colorHex }: { colorHex: string }) {
  return (
    <span
      className="h-2 w-2 shrink-0 corner-full ring-1 ring-black/15 ring-inset"
      style={{ backgroundColor: colorHex }}
    />
  );
}

/**
 * The values a variant cell offers: catalog/preset values first (shared across
 * products), then ad-hoc values already used by this product's units, and —
 * while typing — a « Créer » entry per variant. One group per variant.
 */
function useVariantGroups(
  registry: VariantRegistryEntry[],
  existingValuesByAxis: Record<string, string[]>,
  query: string,
) {
  return useMemo<VariantGroupData[]>(() => {
    const result: VariantGroupData[] = [];
    const trimmed = query.trim();

    for (const entry of registry) {
      const seen = new Set<string>();
      const groupItems: VariantItemData[] = [];
      for (const value of entry.values) {
        if (seen.has(value.label.toLowerCase())) continue;
        seen.add(value.label.toLowerCase());
        groupItems.push({
          value: `${entry.key}::${value.label}`,
          label: value.label,
          axisKey: entry.key,
          axisLabel: entry.label,
          axisIndex: entry.colorIndex,
          colorHex: value.colorHex,
        });
      }
      for (const value of existingValuesByAxis[entry.key] || []) {
        if (seen.has(value.toLowerCase())) continue;
        seen.add(value.toLowerCase());
        groupItems.push({
          value: `${entry.key}::${value}`,
          label: value,
          axisKey: entry.key,
          axisLabel: entry.label,
          axisIndex: entry.colorIndex,
          colorHex: null,
        });
      }
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        groupItems.push({
          value: `create::${entry.key}`,
          label: trimmed,
          axisKey: entry.key,
          axisLabel: entry.label,
          axisIndex: entry.colorIndex,
          colorHex: null,
          kind: "create",
        });
      }
      if (trimmed) {
        groupItems.sort((left, right) => {
          if (left.kind === "create") return 1;
          if (right.kind === "create") return -1;
          return (
            getVariantSearchRank(left.label, trimmed) - getVariantSearchRank(right.label, trimmed)
          );
        });
      }
      if (groupItems.length > 0) {
        result.push({
          value: entry.key,
          label: entry.label,
          colorIndex: entry.colorIndex,
          items: groupItems,
        });
      }
    }
    return result;
  }, [registry, existingValuesByAxis, query]);
}

/**
 * A unit's variant values in one field, one coloured tag per variant
 * (« 37 », « Rose »): the most compact form once a product has two or three.
 * The list opens on its search field (« Rechercher ou créer… »), the product's
 * variants first; a value replaces the variant's previous one (a unit has one
 * pointure), and below 3 variants the others follow, so picking one of their
 * values adds that variant to the product.
 */
function UnitVariantsField({
  registry,
  attributes,
  existingValuesByAxis,
  disabled,
  hasError,
  placeholder,
  ariaLabel,
  onApply,
  onPersistValue,
  onManage,
  requiredAxes = [],
}: {
  registry: VariantRegistryEntry[];
  attributes: Record<string, string> | undefined;
  existingValuesByAxis: Record<string, string[]>;
  disabled: boolean;
  hasError: boolean;
  placeholder: string;
  ariaLabel: string;
  onApply: (patch: Record<string, string>) => void;
  onPersistValue?: (axisKey: string, label: string) => void;
  onManage: () => void;
  /** The product's variants: each one without a value shows as a dashed tag
   *  with its name, so the line says what it still needs. */
  requiredAxes?: BookingAttributeAxisInput[];
}) {
  const t = useTranslations("dashboard.products.form.unitTracking");
  const tForm = useTranslations("dashboard.products.form");
  const missingAxes = requiredAxes.filter((axis) => !attributes?.[axis.key]?.trim());
  const [query, setQuery] = useState("");
  const anchorRef = useRef<HTMLDivElement>(null);
  const groups = useVariantGroups(registry, existingValuesByAxis, query);

  // Case-insensitive lookup: a unit may hold "m" while the catalog lists "M".
  const itemsByValue = useMemo(
    () =>
      new Map(
        groups
          .flatMap((group) => group.items)
          .filter((item) => !item.kind)
          .map((item) => [`${item.axisKey}::${item.label.toLowerCase()}`, item]),
      ),
    [groups],
  );

  const selectedItems = registry.flatMap((entry): VariantItemData[] => {
    const value = attributes?.[entry.key]?.trim();
    if (!value) return [];
    return [
      itemsByValue.get(`${entry.key}::${value.toLowerCase()}`) ?? {
        value: `${entry.key}::${value}`,
        label: value,
        axisKey: entry.key,
        axisLabel: entry.label,
        axisIndex: entry.colorIndex,
        colorHex: null,
      },
    ];
  });

  const handleChange = (next: VariantItemData[] | null) => {
    const nextItems = next ?? [];
    const regular = nextItems.filter((item) => !item.kind);
    const creates = nextItems.filter((item) => item.kind === "create");
    const patch: Record<string, string> = {};

    for (const entry of registry) {
      const current = attributes?.[entry.key]?.trim() || "";
      const chosen = regular.filter((item) => item.axisKey === entry.key).map((item) => item.label);
      let nextValue = current;
      if (chosen.length === 0) nextValue = "";
      else if (chosen.length === 1) nextValue = chosen[0];
      else nextValue = chosen.find((v) => v !== current) ?? chosen[chosen.length - 1];
      const created = creates.find((item) => item.axisKey === entry.key);
      if (created) {
        nextValue = created.label;
        onPersistValue?.(entry.key, created.label);
      }
      if (nextValue !== current) patch[entry.key] = nextValue;
    }

    if (Object.keys(patch).length > 0) onApply(patch);
    if (creates.length > 0) setQuery("");
  };

  return (
    <div ref={anchorRef} className="min-w-0">
      <Combobox
        items={groups}
        multiple
        value={selectedItems}
        onValueChange={handleChange}
        inputValue={query}
        onInputValueChange={(next) => setQuery(next)}
        onOpenChange={(open) => {
          if (!open) setQuery("");
        }}
        itemToStringLabel={(item: VariantItemData | null) => item?.label ?? ""}
        isItemEqualToValue={(a: VariantItemData | null, b: VariantItemData | null) =>
          a?.value === b?.value
        }
        disabled={disabled}
      >
        {/* Framed as every field, so it reads as editable. */}
        <ComboboxTrigger
          aria-label={
            selectedItems.length
              ? `${ariaLabel} : ${selectedItems.map((item) => item.label).join(", ")}`
              : ariaLabel
          }
          aria-invalid={hasError || undefined}
          className={cn(
            "flex min-h-9 w-full min-w-0 items-center justify-between gap-m",
            "corner-m edge-s px-s py-xs",
            "text-left text-body-l",
            "border-input bg-background outline-none transition-colors",
            "sm:text-body-m",
            "hover:border-ring/48 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/24 data-[popup-open]:border-ring disabled:opacity-64",
            hasError && "border-destructive/60 hover:border-destructive/72",
          )}
        >
          {selectedItems.length || missingAxes.length ? (
            <span className="flex min-w-0 flex-wrap items-center gap-xs">
              {selectedItems.map((item) => (
                <span
                  key={item.value}
                  className={cn(
                    "inline-flex h-6 max-w-full items-center gap-s",
                    "corner-s px-m",
                    "text-body-s font-medium",
                    AXIS_CHIP_CLASS,
                  )}
                >
                  {item.colorHex && <ColorSwatch colorHex={item.colorHex} />}
                  <span className="truncate">{item.label}</span>
                </span>
              ))}
              {missingAxes.map((axis) => (
                <span
                  key={axis.key}
                  className={cn(
                    "inline-flex h-6 max-w-full items-center",
                    "corner-s edge-s border-dashed px-m",
                    "text-body-s",
                    hasError
                      ? "border-destructive/50 text-destructive"
                      : "border-input text-muted-foreground",
                  )}
                >
                  <span className="truncate">{axis.label}</span>
                </span>
              ))}
            </span>
          ) : (
            <span className="text-muted-foreground truncate px-xs">{placeholder}</span>
          )}
          <ChevronsUpDown className="text-muted-foreground me-xs size-3.5 shrink-0" />
        </ComboboxTrigger>
        <ComboboxPopup anchor={anchorRef} className="min-w-60">
          <div className="edge-b-s p-s">
            <ComboboxInput
              showTrigger={false}
              size="sm"
              startAddon={<Search />}
              placeholder={tForm("categorySearchPlaceholder")}
              aria-label={tForm("categorySearchPlaceholder")}
            />
          </div>
          <ComboboxList>
            {(group: VariantGroupData) => (
              <ComboboxGroup key={group.value} items={group.items}>
                <ComboboxGroupLabel>
                  <span
                    className={cn(
                      "inline-flex items-center corner-s px-s py-xxs text-body-s font-medium",
                      AXIS_CHIP_CLASS,
                    )}
                  >
                    {group.label}
                  </span>
                </ComboboxGroupLabel>
                <ComboboxCollection>
                  {(item: VariantItemData) =>
                    item.kind === "create" ? (
                      <ComboboxItem key={item.value} value={item}>
                        <span className="text-primary flex items-center gap-s font-medium">
                          <Plus className="h-3.5 w-3.5" />
                          {t("createVariantValue", { value: item.label, axis: item.axisLabel })}
                        </span>
                      </ComboboxItem>
                    ) : (
                      <ComboboxItem key={item.value} value={item}>
                        <span className="flex w-full min-w-0 items-center gap-m">
                          {item.colorHex && <ColorSwatch colorHex={item.colorHex} />}
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        </span>
                      </ComboboxItem>
                    )
                  }
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
          <div className="edge-t-s p-xs">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground w-full justify-between"
              onClick={onManage}
            >
              <span className="flex items-center gap-s">
                <Settings2 className="size-4" />
                {t("manageVariants")}
              </span>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </ComboboxPopup>
      </Combobox>
    </div>
  );
}

interface VariantUnit {
  id?: string;
  attributes?: Record<string, string>;
}

interface UnitVariantsEditorProps<Unit extends VariantUnit> {
  bookingAttributeAxes: BookingAttributeAxisInput[];
  onBookingAttributeAxesChange: (axes: BookingAttributeAxisInput[]) => void;
  units: Unit[];
  onChange: (units: Unit[]) => void;
  /** What names a unit's line: its number, or « new item 1 » before the first save. */
  unitLabel: (unit: Unit, index: number) => string;
  disabled?: boolean;
  showValidationErrors?: boolean;
  /** Deleting a catalog variant or value needs the member's delete permission. */
  canDelete?: boolean;
}

const MAX_VARIANTS = 3;

/** A product's sizes and colours: one line per unit, with the unit's own values. */
export function UnitVariantsEditor<Unit extends VariantUnit>({
  bookingAttributeAxes,
  onBookingAttributeAxesChange,
  units,
  onChange,
  unitLabel,
  disabled = false,
  showValidationErrors = false,
  canDelete = false,
}: UnitVariantsEditorProps<Unit>) {
  const t = useTranslations("dashboard.products.form.unitTracking");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");

  // Store-level shared variant catalog
  const queryClient = useQueryClient();
  const variantCatalogQuery = useQuery(productsQueries.variants());
  const variantCatalog: VariantCatalogDefinition[] = variantCatalogQuery.data?.items ?? [];
  const invalidateVariants = () => invalidateVariantCatalog(queryClient);
  const ensureDefinitionMutation = useMutation(
    orpc.dashboard.products.ensureVariantDefinition.mutationOptions({
      onSuccess: () => invalidateVariants(),
    }),
  );
  const createValueMutation = useMutation(
    orpc.dashboard.products.createVariantValue.mutationOptions({
      onSuccess: () => invalidateVariants(),
    }),
  );

  const [variantManagerOpen, setVariantManagerOpen] = useState(false);

  // System presets resolved with the current locale's labels
  const resolvedPresets = useMemo(() => resolveVariantPresets((key) => String(t.raw(key))), [t]);
  // Everything selectable in the row combobox: the product's own axes, active
  // definitions, and default presets without a saved preference.
  const variantRegistry = useMemo(
    () => buildVariantRegistry(bookingAttributeAxes, variantCatalog, resolvedPresets),
    [bookingAttributeAxes, resolvedPresets, variantCatalog],
  );

  const registryByKey = useMemo(
    () => new Map(variantRegistry.map((entry) => [entry.key, entry])),
    [variantRegistry],
  );

  const ensureVariantDefinition = async (input: EnsureDefinitionInput) => {
    try {
      return await ensureDefinitionMutation.mutateAsync(input);
    } catch (error) {
      const key = apiErrorKey(error);
      toastManager.add({
        title: key && tErrors.has(key) ? tErrors(key) : tCommon("error"),
        type: "error",
      });
      return null;
    }
  };

  const adoptRegistryEntry = (entry: VariantRegistryEntry) =>
    ensureVariantDefinition({
      key: entry.catalogKey,
      label: entry.label,
      kind: entry.kind,
      values: entry.values.map((value) => ({
        label: value.label,
        colorHex: value.colorHex ?? undefined,
      })),
    });

  const persistVariantValue = async (axisKey: string, label: string) => {
    const entry = registryByKey.get(axisKey);
    if (!entry) return;
    if (entry.values.some((value) => value.label.toLowerCase() === label.toLowerCase())) return;
    let definitionId = entry.definitionId;
    if (!definitionId) {
      definitionId = (await adoptRegistryEntry(entry))?.id;
    }
    if (definitionId) createValueMutation.mutate({ definitionId, label });
  };

  const existingValuesByAxis = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const axis of bookingAttributeAxes) {
      const uniqueValues = new Set<string>();
      for (const unit of units) {
        const val = unit.attributes?.[axis.key]?.trim();
        if (val) uniqueValues.add(val);
      }
      map[axis.key] = Array.from(uniqueValues).sort();
    }
    return map;
  }, [bookingAttributeAxes, units]);

  // The product's variants first and, below the limit, the others: picking one
  // of their values adds that variant to the product.
  const listedEntries = [
    ...bookingAttributeAxes.flatMap((axis) => registryByKey.get(axis.key) ?? []),
    ...(bookingAttributeAxes.length < MAX_VARIANTS
      ? variantRegistry.filter(
          (entry) => !bookingAttributeAxes.some((axis) => axis.key === entry.key),
        )
      : []),
  ];

  /**
   * Applies a variant patch coming from a row combobox. Selecting a value of
   * a variant not yet on the product implicitly adds the axis (adopting the
   * preset into the catalog when needed), capped at 3 axes.
   */
  const applyVariantPatch = (index: number, patch: Record<string, string>) => {
    const nextPatch: Record<string, string> = {};
    let axes = bookingAttributeAxes;

    for (const [key, value] of Object.entries(patch)) {
      const existingAxis = findMatchingVariant(key, axes);
      if (!existingAxis) {
        if (!value) continue;
        if (axes.length >= MAX_VARIANTS) {
          toastManager.add({ title: t("variantsMaxReached"), type: "error" });
          continue;
        }
        const entry = registryByKey.get(key);
        if (!entry) continue;
        if (!entry.definitionId) {
          // Preset: adopt it into the shared catalog (idempotent).
          void adoptRegistryEntry(entry);
        }
        axes = [...axes, { key, label: entry.label, position: axes.length }];
      }
      nextPatch[existingAxis?.key ?? key] = value;
    }

    if (axes !== bookingAttributeAxes) onBookingAttributeAxesChange(axes);
    if (Object.keys(nextPatch).length > 0) {
      onChange(
        units.map((unit, i) =>
          i === index ? { ...unit, attributes: { ...unit.attributes, ...nextPatch } } : unit,
        ),
      );
    }
  };

  const removeBookingAxis = (key: string) => {
    const nextAxes = bookingAttributeAxes
      .filter((axis) => axis.key !== key)
      .map((axis, index) => ({ ...axis, position: index }));
    onBookingAttributeAxesChange(nextAxes);

    if (units.length > 0) {
      const nextUnits = units.map((unit) => {
        const attributes = { ...unit.attributes };
        delete attributes[key];
        return { ...unit, attributes };
      });
      onChange(nextUnits);
    }
  };

  // The catalogue drawer opens inside this form: a variant withdrawn there
  // must leave the draft too, or saving would put it straight back.
  const withdrawVariantFromDraft = (variant: WithdrawnVariant) => {
    const matches = (key: string) => findMatchingVariant(key, [variant]) !== undefined;
    const nextAxes = bookingAttributeAxes.filter((axis) => !matches(axis.key));
    if (nextAxes.length !== bookingAttributeAxes.length) {
      onBookingAttributeAxesChange(nextAxes.map((axis, index) => ({ ...axis, position: index })));
    }
    if (units.some((unit) => Object.keys(unit.attributes ?? {}).some(matches))) {
      onChange(
        units.map((unit) => ({
          ...unit,
          attributes: Object.fromEntries(
            Object.entries(unit.attributes ?? {}).filter(([key]) => !matches(key)),
          ),
        })),
      );
    }
  };

  return (
    <div className="space-y-m">
      {bookingAttributeAxes.length > 0 ? (
        <div className="flex flex-wrap items-center gap-xs">
          {bookingAttributeAxes.map((axis) => (
            <Badge key={axis.key} variant="secondary" className="gap-xxs pe-xxs">
              {axis.label}
              <button
                type="button"
                className="hover:bg-well-hover flex size-5 items-center justify-center corner-s pointer-coarse:size-7"
                onClick={() => removeBookingAxis(axis.key)}
                disabled={disabled}
                aria-label={`${t("withdrawVariantConfirm")} ${axis.label}`}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
      <ul className="divide-y corner-l edge-s bg-background">
        {units.map((unit, index) => {
          const label = unitLabel(unit, index);
          return (
            <li
              key={unit.id ?? `new-${index}`}
              className="grid items-center gap-s p-l sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-l"
            >
              <span className="truncate text-body-m font-medium tabular-nums">{label}</span>
              <UnitVariantsField
                registry={listedEntries}
                attributes={unit.attributes}
                existingValuesByAxis={existingValuesByAxis}
                disabled={disabled}
                hasError={
                  showValidationErrors &&
                  bookingAttributeAxes.some((axis) => !unit.attributes?.[axis.key]?.trim())
                }
                placeholder={t("variantsPick")}
                ariaLabel={`${label}: ${t("variantsTitle")}`}
                requiredAxes={bookingAttributeAxes}
                onApply={(patch) => applyVariantPatch(index, patch)}
                onPersistValue={persistVariantValue}
                onManage={() => setVariantManagerOpen(true)}
              />
            </li>
          );
        })}
      </ul>
      <VariantManagerDrawer
        open={variantManagerOpen}
        onOpenChange={setVariantManagerOpen}
        onWithdrawn={withdrawVariantFromDraft}
        canDelete={canDelete}
      />
    </div>
  );
}
