import type { CategoryIcon } from "@louez/validations";

/** The drawings that suit work done for a customer. */
export const SERVICE_ICONS = [
  "house",
  "building",
  "wall",
  "floor",
  "clipboard",
  "paint-roller",
  "hammer",
  "drill",
  "saw",
  "saw-cutter",
  "screwdriver",
  "wrench",
  "toolbox",
  "ladder",
  "lightning",
  "plug",
  "lightbulb",
  "heater",
  "drop",
  "broom",
  "plant",
  "tree",
  "shovel",
  "axe",
  "snowflake",
  "excavator",
  "truck",
  "van",
  "package",
  "helmet",
] as const satisfies readonly CategoryIcon[];

interface ServiceTemplate {
  /** Its texts: `dashboard.services.templates.<key>`. */
  key: string;
  icon: CategoryIcon;
  /**
   * In Germany this work mostly needs an entry in the register of craftsmen
   * (Handwerksordnung, Anlage A: 10 painters, 25 electricians; 1, 10, 24 and 25
   * in a renovation). It then starts switched off, with a note.
   *
   * Drywall is not such work (law of 31 May 2000, BGBl. I p. 774), plastering
   * is (9). Laying laminate, vinyl or carpet is open to all (Anlage B 2, 3),
   * parquet (46), screed (44) and tiles (42) are not: the templates leave them out.
   */
  needsRegister?: boolean;
}

/** Ready-made services, to open in the editor and change. */
export const SERVICE_TEMPLATES = [
  { key: "caretaker", icon: "building" },
  { key: "garden", icon: "plant" },
  { key: "winter", icon: "snowflake" },
  { key: "cleaning", icon: "broom" },
  { key: "painting", icon: "paint-roller", needsRegister: true },
  { key: "drywall", icon: "wall" },
  { key: "flooring", icon: "floor" },
  { key: "electrical", icon: "lightning", needsRegister: true },
  { key: "renovation", icon: "house", needsRegister: true },
  { key: "coreRenovation", icon: "hammer", needsRegister: true },
  { key: "repairs", icon: "wrench" },
  { key: "survey", icon: "clipboard" },
] as const satisfies readonly ServiceTemplate[];

export type ServiceTemplateKey = (typeof SERVICE_TEMPLATES)[number]["key"];
