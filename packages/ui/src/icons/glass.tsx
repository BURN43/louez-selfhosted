// The two-tone icons of the illustrations (empty states, offer tiles): Phosphor,
// duotone. They ignore `currentColor`: their ink and their pane are the
// `--glass-*` tokens of styles/globals.css, which follow the theme.
import { BellIcon as Bell } from "@phosphor-icons/react/dist/ssr/Bell";
import { BroadcastIcon as Broadcast } from "@phosphor-icons/react/dist/ssr/Broadcast";
import { CalendarDotsIcon as CalendarDots } from "@phosphor-icons/react/dist/ssr/CalendarDots";
import { PackageIcon as Package } from "@phosphor-icons/react/dist/ssr/Package";
import { SparkleIcon as Sparkle } from "@phosphor-icons/react/dist/ssr/Sparkle";

import { duotoneIcon } from "./icon.phosphor";

export const NotificationsGlassIcon = /* @__PURE__ */ duotoneIcon(Bell);
export const ProductGlassIcon = /* @__PURE__ */ duotoneIcon(Package);
export const ReservationsGlassIcon = /* @__PURE__ */ duotoneIcon(CalendarDots);
export const VisibilityGlassIcon = /* @__PURE__ */ duotoneIcon(Broadcast);
export const WhatsNewGlassIcon = /* @__PURE__ */ duotoneIcon(Sparkle);

export type { IconProps as GlassIconProps } from "./icon.phosphor";
