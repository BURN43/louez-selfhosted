import type { InspectionChecklistPoint } from "@louez/validations";

/** A point of a template: its text's name, what is asked, and where it is not asked both ways. */
type TemplatePoint = [
  name: string,
  asks?: "checkbox" | "h" | "km" | "percent" | "pieces",
  appliesTo?: InspectionChecklistPoint["appliesTo"],
];

/** What each kind of item is usually checked for: a start, every point can be changed. */
const TEMPLATES = {
  trailer: [
    ["lights"],
    ["tires"],
    ["coupling"],
    ["jockeyWheel"],
    ["tarp"],
    ["spareWheel"],
    ["registration"],
    ["lock"],
    ["licence", "checkbox", "departure"],
  ],
  excavator: [
    ["hours", "h"],
    ["fuelLevel", "percent"],
    ["leaks"],
    ["tracks"],
    ["attachments", "pieces"],
    ["keys", "pieces"],
    ["manual"],
    ["instruction", "checkbox", "departure"],
  ],
  plate: [
    ["fuel"],
    ["oil"],
    ["starts"],
    ["plateIntact"],
    ["mat"],
    ["instruction", "checkbox", "departure"],
  ],
  cutter: [
    ["blade"],
    ["guard"],
    ["water"],
    ["fuel"],
    ["starts"],
    ["tools"],
    ["instruction", "checkbox", "departure"],
  ],
  vehicle: [
    ["odometer", "km"],
    ["fuelLevel", "percent"],
    ["lights"],
    ["tires"],
    ["bodywork"],
    ["registration"],
    ["keys", "pieces"],
    ["safetyKit"],
    ["licence", "checkbox", "departure"],
  ],
  blank: [],
} satisfies Record<string, TemplatePoint[]>;

export type ChecklistTemplate = keyof typeof TEMPLATES;
export const CHECKLIST_TEMPLATES = Object.keys(TEMPLATES) as ChecklistTemplate[];

/** The points a template starts with, in the store's language. */
export const pointsOfTemplate = (
  template: ChecklistTemplate,
  text: (key: string) => string,
): InspectionChecklistPoint[] =>
  (TEMPLATES[template] as TemplatePoint[]).map(([name, asks = "checkbox", appliesTo = "both"]) => ({
    id: null,
    name: text(`points.${name}`),
    fieldType: asks === "checkbox" ? "checkbox" : "number",
    numberUnit:
      asks === "checkbox"
        ? null
        : asks === "percent"
          ? "%"
          : asks === "pieces"
            ? text("points.pieces")
            : asks,
    appliesTo,
    isRequired: false,
  }));
