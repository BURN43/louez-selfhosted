import { isStandaloneMode } from "@/lib/deployment";

/**
 * Whether a member who manages the settings also runs the instance, and so may
 * set how it sends e-mail: the one store of a standalone instance; on a
 * multi-store one, its platform admins only.
 */
export const isEmailDeliveryEditable = (isPlatformAdmin: boolean) =>
  isStandaloneMode() || isPlatformAdmin;
