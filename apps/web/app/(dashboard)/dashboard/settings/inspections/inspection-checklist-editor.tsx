"use client";

import { useId, useState } from "react";

import { useRouter } from "next/navigation";

import { useMutation } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";

import type { InspectionChecklist } from "@louez/api/services/inspection-checklists";
import type { CustomerFieldTarget } from "@louez/types";
import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Switch,
  toastManager,
} from "@louez/ui";
import { Field, FieldControl, FieldDescription, FieldLabel } from "@louez/ui/components/field";
import { ListItemChevron } from "@louez/ui/components/list";
import { SegmentedControl, SegmentedControlItem } from "@louez/ui/components/segmented-control";
import { PlusIcon } from "@louez/ui/icons";
import type { InspectionChecklistPoint, InspectionChecklistTargets } from "@louez/validations";

import { CustomerFieldTargetPicker } from "@/app/(dashboard)/dashboard/settings/customer-fields/customer-field-target-picker";
import { SettingsSection } from "@/components/dashboard/settings-section";
import { apiErrorText } from "@/lib/orpc/errors";
import { inspectionsMutations } from "@/lib/queries/inspections.queries";

import {
  CHECKLIST_TEMPLATES,
  pointsOfTemplate,
  type ChecklistTemplate,
} from "./util.checklist-templates";

interface InspectionChecklistEditorProps {
  checklists: InspectionChecklist[];
  /** The names of what the lists are for, by id. */
  targetNames: Record<string, string>;
}

const FIELD_TYPES = ["checkbox", "number", "text"] as const;
const SIDES = ["both", "departure", "return"] as const;

const NEW_POINT: InspectionChecklistPoint = {
  id: null,
  name: "",
  fieldType: "checkbox",
  numberUnit: null,
  appliesTo: "both",
  isRequired: false,
};

interface ChecklistDraft {
  name: string;
  appliesToAll: boolean;
  targets: CustomerFieldTarget[];
  /** What it was for when opened; null for a new one. */
  previous: InspectionChecklistTargets | null;
  points: InspectionChecklistPoint[];
}

const isForAll = ({ categoryIds, productIds }: InspectionChecklistTargets) =>
  categoryIds.length + productIds.length === 0;

const draftOf = ({ name, targets, points }: InspectionChecklist): ChecklistDraft => ({
  name,
  appliesToAll: isForAll(targets),
  targets: [
    ...targets.categoryIds.map((id) => ({ type: "category" as const, id })),
    ...targets.productIds.map((id) => ({ type: "product" as const, id })),
  ],
  previous: targets,
  points,
});

/** The store's checklists: one for each kind of item, and one for every item. */
export function InspectionChecklistEditor({
  checklists,
  targetNames,
}: InspectionChecklistEditorProps) {
  const t = useTranslations("dashboard.settings.inspection.checklist");
  const [draft, setDraft] = useState<ChecklistDraft | "template" | null>(null);

  const start = (template: ChecklistTemplate) =>
    setDraft({
      name: template === "blank" ? "" : t(`templates.${template}`),
      appliesToAll: false,
      targets: [],
      previous: null,
      points: pointsOfTemplate(template, (key) => t(key as "points.lights")),
    });

  return (
    <SettingsSection title={t("title")} description={t("description")} className="mb-xl sm:mb-xxl">
      <div className="grid gap-l">
        {checklists.length > 0 ? (
          <ul className="divide-y divide-border">
            {checklists.map((list) => (
              <li key={list.points[0]?.id}>
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center gap-l py-s text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setDraft(draftOf(list))}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-body-m font-medium break-words">
                      {list.name || t("allItems")}
                    </span>
                    <span className="block text-body-s break-words text-muted-foreground">
                      {isForAll(list.targets)
                        ? t("allItems")
                        : [...list.targets.categoryIds, ...list.targets.productIds]
                            .map((id) => targetNames[id])
                            .filter(Boolean)
                            .join(", ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-body-s text-muted-foreground tabular-nums">
                    {t("pointCount", { count: list.points.length })}
                  </span>
                  <ListItemChevron />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-m text-muted-foreground">{t("empty")}</p>
        )}
        <Button
          type="button"
          variant="outline"
          touch
          className="justify-self-start"
          onClick={() => setDraft("template")}
        >
          <PlusIcon data-slot="icon" />
          {t("create")}
        </Button>
      </div>

      {draft === "template" ? (
        <Dialog open onOpenChange={(open) => (open ? undefined : setDraft(null))}>
          <DialogPopup>
            <DialogHeader>
              <DialogTitle>{t("create")}</DialogTitle>
              <DialogDescription>{t("pickTemplate")}</DialogDescription>
            </DialogHeader>
            <DialogPanel>
              <ul className="divide-y divide-border">
                {CHECKLIST_TEMPLATES.map((template) => (
                  <li key={template}>
                    <button
                      type="button"
                      className="flex min-h-14 w-full items-center gap-l py-s text-left text-body-m font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => start(template)}
                    >
                      <span className="min-w-0 flex-1">{t(`templates.${template}`)}</span>
                      <ListItemChevron />
                    </button>
                  </li>
                ))}
              </ul>
            </DialogPanel>
          </DialogPopup>
        </Dialog>
      ) : draft ? (
        <ChecklistDialog initial={draft} checklists={checklists} onClose={() => setDraft(null)} />
      ) : null}
    </SettingsSection>
  );
}

interface ChecklistDialogProps {
  initial: ChecklistDraft;
  checklists: InspectionChecklist[];
  onClose: () => void;
}

/** One checklist: its name, what it is for and its points, in their order. */
function ChecklistDialog({ initial, checklists, onClose }: ChecklistDialogProps) {
  const router = useRouter();
  const t = useTranslations("dashboard.settings.inspection.checklist");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const targetsId = useId();
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const save = useMutation(inspectionsMutations.saveChecklist());
  const change = (patch: Partial<ChecklistDraft>) =>
    setDraft((current) => ({ ...current, ...patch }));
  const { points, previous } = draft;

  const idsOf = (type: CustomerFieldTarget["type"]) =>
    draft.appliesToAll
      ? []
      : draft.targets.filter((target) => target.type === type).map(({ id }) => id);
  const targets = { categoryIds: idsOf("category"), productIds: idsOf("product") };
  const wasFor = (id: string) =>
    previous ? [...previous.categoryIds, ...previous.productIds].includes(id) : false;
  /** Another list already holds one of these targets: there is one each, so this one takes over. */
  const replaces = checklists.some((list) =>
    draft.appliesToAll
      ? isForAll(list.targets) && !(previous && isForAll(previous))
      : [...list.targets.categoryIds, ...list.targets.productIds].some(
          (id) => !wasFor(id) && [...targets.categoryIds, ...targets.productIds].includes(id),
        ),
  );
  const isComplete =
    draft.name.trim() !== "" &&
    points.length > 0 &&
    (draft.appliesToAll || draft.targets.length > 0);

  const store = async (kept: InspectionChecklistPoint[]) => {
    try {
      await save.mutateAsync({ name: draft.name || "-", targets, previous, points: kept });
    } catch (error) {
      toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });
      return;
    }
    onClose();
    router.refresh();
  };
  const move = (index: number, by: -1 | 1) => {
    const point = points[index];
    if (point) change({ points: points.toSpliced(index, 1).toSpliced(index + by, 0, point) });
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{previous ? t("edit") : t("create")}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="grid gap-xl">
          <Field>
            <FieldLabel>{t("listName")}</FieldLabel>
            <FieldControl
              render={
                <Input
                  value={draft.name}
                  maxLength={255}
                  onChange={(event) => change({ name: event.target.value })}
                />
              }
            />
          </Field>
          <Field className="grid gap-m">
            <FieldLabel htmlFor={targetsId}>{t("scope")}</FieldLabel>
            <SegmentedControl
              fullWidth
              aria-label={t("scope")}
              value={draft.appliesToAll ? "all" : "some"}
              onValueChange={(next) => change({ appliesToAll: next === "all" })}
            >
              <SegmentedControlItem value="some">{t("someItems")}</SegmentedControlItem>
              <SegmentedControlItem value="all">{t("allItems")}</SegmentedControlItem>
            </SegmentedControl>
            {draft.appliesToAll ? null : (
              <CustomerFieldTargetPicker
                id={targetsId}
                value={draft.targets}
                onChange={(next) => change({ targets: next })}
              />
            )}
            <FieldDescription>
              {replaces ? t("replaces") : draft.appliesToAll ? t("allHint") : t("scopeHint")}
            </FieldDescription>
          </Field>
          <div className="grid gap-s">
            <p className="text-body-m font-medium">{t("pointCount", { count: points.length })}</p>
            <ul className="divide-y divide-border">
              {points.map((point, index) => (
                <li key={point.id ?? `${index}-${point.name}`} className="flex items-center">
                  <button
                    type="button"
                    className="min-h-14 min-w-0 flex-1 py-s text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setEditing(index)}
                  >
                    <span className="block text-body-m break-words">{point.name}</span>
                    <span className="block text-body-s text-muted-foreground">
                      {[
                        t(`types.${point.fieldType}`),
                        point.numberUnit,
                        point.appliesTo === "both" ? null : t(`sides.${point.appliesTo}`),
                        point.isRequired ? t("required") : null,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0"
                    disabled={index === 0}
                    aria-label={t("moveUp", { name: point.name })}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 shrink-0"
                    disabled={index === points.length - 1}
                    aria-label={t("moveDown", { name: point.name })}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              touch
              className="justify-self-start"
              onClick={() => setEditing(points.length)}
            >
              <PlusIcon data-slot="icon" />
              {t("add")}
            </Button>
          </div>
        </DialogPanel>
        <DialogFooter>
          {previous ? (
            <Button
              type="button"
              variant={isDeleting ? "destructive" : "ghost"}
              touch
              disabled={save.isPending}
              onClick={() => (isDeleting ? void store([]) : setIsDeleting(true))}
            >
              {isDeleting ? t("confirmDelete") : tCommon("delete")}
            </Button>
          ) : null}
          <Button type="button" variant="outline" touch onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            touch
            isPending={save.isPending}
            disabled={!isComplete}
            onClick={() => void store(points)}
          >
            {tCommon("save")}
          </Button>
        </DialogFooter>
        {editing === null ? null : (
          <PointDialog
            key={editing}
            point={points[editing] ?? NEW_POINT}
            isNew={editing === points.length}
            onSave={(point) => {
              change({ points: points.toSpliced(editing, editing < points.length ? 1 : 0, point) });
              setEditing(null);
            }}
            onDelete={() => {
              change({ points: points.toSpliced(editing, 1) });
              setEditing(null);
            }}
            onClose={() => setEditing(null)}
          />
        )}
      </DialogPopup>
    </Dialog>
  );
}

interface PointDialogProps {
  point: InspectionChecklistPoint;
  isNew: boolean;
  onSave: (point: InspectionChecklistPoint) => void;
  onDelete: () => void;
  onClose: () => void;
}

function PointDialog({ point, isNew, onSave, onDelete, onClose }: PointDialogProps) {
  const t = useTranslations("dashboard.settings.inspection.checklist");
  const tCommon = useTranslations("common");
  const [draft, setDraft] = useState(point);
  const change = (patch: Partial<InspectionChecklistPoint>) =>
    setDraft((current) => ({ ...current, ...patch }));

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{isNew ? t("newPoint") : t("editPoint")}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="grid gap-xl">
          <Field>
            <FieldLabel>{t("name")}</FieldLabel>
            <FieldControl
              render={
                <Input
                  value={draft.name}
                  maxLength={255}
                  onChange={(event) => change({ name: event.target.value })}
                />
              }
            />
          </Field>
          <div className="grid gap-m">
            <p id="point-type" className="text-body-m font-medium">
              {t("type")}
            </p>
            <SegmentedControl
              fullWidth
              aria-labelledby="point-type"
              value={draft.fieldType}
              onValueChange={(fieldType) => change({ fieldType })}
            >
              {FIELD_TYPES.map((type) => (
                <SegmentedControlItem key={type} value={type}>
                  {t(`types.${type}`)}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
          {draft.fieldType === "number" ? (
            <Field>
              <FieldLabel>{t("unit")}</FieldLabel>
              <FieldControl
                render={
                  <Input
                    value={draft.numberUnit ?? ""}
                    maxLength={50}
                    placeholder={t("unitPlaceholder")}
                    onChange={(event) => change({ numberUnit: event.target.value || null })}
                  />
                }
              />
            </Field>
          ) : null}
          <div className="grid gap-m">
            <p id="point-side" className="text-body-m font-medium">
              {t("when")}
            </p>
            <SegmentedControl
              fullWidth
              aria-labelledby="point-side"
              value={draft.appliesTo}
              onValueChange={(appliesTo) => change({ appliesTo })}
            >
              {SIDES.map((side) => (
                <SegmentedControlItem key={side} value={side}>
                  {t(`sidesShort.${side}`)}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
          <label className="flex min-h-11 items-center justify-between gap-l text-body-m">
            {t("isRequired")}
            <Switch
              checked={draft.isRequired}
              onCheckedChange={(isRequired) => change({ isRequired })}
            />
          </label>
        </DialogPanel>
        <DialogFooter>
          {isNew ? null : (
            <Button type="button" variant="ghost" touch onClick={onDelete}>
              {tCommon("delete")}
            </Button>
          )}
          <Button type="button" variant="outline" touch onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" touch disabled={!draft.name.trim()} onClick={() => onSave(draft)}>
            {isNew ? t("addPoint") : t("applyPoint")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
