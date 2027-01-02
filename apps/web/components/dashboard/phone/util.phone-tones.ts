/**
 * The phone's next step wears the store's own colour (`--store-accent`, set by
 * the dashboard layout from the store's theme, its ink picked by contrast); a
 * store that never picked a colour gets the theme's near-black.
 */
export const STORE_ACCENT_TONE =
  "bg-(--store-accent) text-(--store-accent-foreground) hover:bg-(--store-accent)/90 in-[.theme-lagon]:bg-(--store-accent) in-[.theme-lagon]:text-(--store-accent-foreground) in-[.theme-lagon]:hover:bg-(--store-accent)/90 in-[.theme-lagon]:active:bg-(--store-accent)";

/** A button on a phone page: squared like the store's own, its outline drawn in ink. */
export const PHONE_BUTTON_SHAPE = "corner-s in-[.theme-lagon]:corner-s";

export const PHONE_OUTLINE_TONE =
  "text-foreground in-[.theme-lagon]:shadow-[inset_0_0_0_1px_var(--foreground)] in-[.theme-lagon]:hover:shadow-[inset_0_0_0_1px_var(--foreground)]";

/** The step to do next, among others in outline. */
export const PHONE_INK_TONE =
  "bg-foreground text-background hover:bg-foreground/90 in-[.theme-lagon]:bg-foreground in-[.theme-lagon]:text-background in-[.theme-lagon]:hover:bg-foreground/90";

/** The height of a main button under the thumb. */
export const PHONE_MAIN_BUTTON =
  "h-13 pointer-coarse:h-13 in-[.theme-lagon]:h-13 in-[.theme-lagon]:text-body-l in-[.theme-lagon]:font-semibold";

/** The height of a button inside a phone page. */
export const PHONE_ROW_BUTTON =
  "h-11 pointer-coarse:h-11 in-[.theme-lagon]:h-11 in-[.theme-lagon]:px-l in-[.theme-lagon]:text-body-l in-[.theme-lagon]:font-semibold";
