import { isSelfHosted } from "@/lib/hosting";
import { getInstanceName } from "@/lib/instance-branding";
import { getInstanceStore } from "@/lib/instance-store.server";
import { appIconUrl } from "@/lib/util.app-icon";

/** What a self-hosted dashboard wears in place of Louez's mark. */
export interface InstanceBrand {
  name: string;
  /** The store's symbol (its favicon), else its logo; null when it has neither. */
  logoUrl: string | null;
  /** The image for a square slot: the symbol, else the icon drawn from the logo. */
  markUrl: string | null;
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
  if (!name) return null;
  const logoUrl = store?.logoUrl ? appIconUrl(store.logoUrl, "192") : null;
  return {
    name,
    logoUrl: store?.faviconUrl || store?.logoUrl || null,
    markUrl: store?.faviconUrl || logoUrl,
  };
}

/** The address of the app's icon drawn from the brand's logo, or null without one. */
export function brandIconUrl(brand: InstanceBrand | null, variant: string): string | null {
  return brand?.logoUrl ? appIconUrl(brand.logoUrl, variant) : null;
}
