import type { EmailDesign } from "@louez/types";
import { getLogoForLightBackground } from "@louez/utils";

import { DEFAULT_PRIMARY_COLOR } from "./templates/components/theme";

interface StoreLook {
  logoUrl?: string | null;
  darkLogoUrl?: string | null;
  theme?: { mode?: "light" | "dark"; primaryColor?: string } | null;
  emailSettings?: { design?: EmailDesign } | null;
}

/** The look the store chose for its e-mails, when it chose one. */
export const emailDesignOf = (store: StoreLook) => store.emailSettings?.design;

/** The colour of the buttons: the e-mails' own, else the store's. */
export const emailColorOf = (store: StoreLook) =>
  emailDesignOf(store)?.color || store.theme?.primaryColor || DEFAULT_PRIMARY_COLOR;

/** The logo over the message: the e-mails' own, else the store's. */
export const emailLogoOf = (store: StoreLook) =>
  emailDesignOf(store)?.logoUrl || getLogoForLightBackground(store);
