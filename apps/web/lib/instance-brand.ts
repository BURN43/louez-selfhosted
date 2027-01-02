import { createHash } from "node:crypto";

import { isSelfHosted } from "@/lib/hosting";
import { getInstanceName } from "@/lib/instance-branding";
import { getInstanceStore } from "@/lib/instance-store.server";

/** What a self-hosted dashboard wears in place of Louez's mark. */
export interface InstanceBrand {
  name: string;
  /** The store's symbol (its favicon), else its logo; null when it has neither. */
  logoUrl: string | null;
}

/**
 * The operator's own brand: the instance's name, else its store's, with that store's
 * symbol. Null where Louez's mark stays: on Louez Cloud, and on an instance that has
 * neither a name nor a store yet.
 */
export async function getInstanceBrand(): Promise<InstanceBrand | null> {
  if (!isSelfHosted()) return null;
  const store = await getInstanceStore();
  const name = getInstanceName() ?? store?.name;
  return name ? { name, logoUrl: store?.faviconUrl || store?.logoUrl || null } : null;
}

/**
 * The address of the app's icon drawn from the brand's logo (app/api/app-icon), or null
 * without one. The logo's hash makes a new logo a new address: an installed app never
 * fetches an unchanged one again.
 */
export function brandIconUrl(brand: InstanceBrand | null, variant: string): string | null {
  if (!brand?.logoUrl) return null;
  const version = createHash("sha256").update(brand.logoUrl).digest("hex").slice(0, 8);
  return `/api/app-icon/${variant}?v=${version}`;
}
