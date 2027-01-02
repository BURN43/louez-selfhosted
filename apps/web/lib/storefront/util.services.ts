import type { CategoryTile } from "@/lib/utils/util.category-tiles";
import { resolveCategoryIcon } from "@/lib/utils/util.category-icon";

export const SERVICES_HREF = "/leistungen";

export const getServiceHref = (slug: string) => `${SERVICES_HREF}/${encodeURIComponent(slug)}`;

/** The request form, with a service already chosen. */
export const getServiceRequestHref = (slug?: string) =>
  `${SERVICES_HREF}/anfrage${slug ? `?leistung=${encodeURIComponent(slug)}` : ""}`;

/** As many as the home page shows of the categories. */
const MAX_TILES = 7;

export const buildServiceTiles = (
  services: readonly {
    id: string;
    name: string;
    slug: string;
    icon: string | null;
    images: string[];
  }[],
): CategoryTile[] =>
  services.slice(0, MAX_TILES).map((service) => ({
    id: service.id,
    name: service.name,
    imageUrl: null,
    icon: resolveCategoryIcon(service),
    href: getServiceHref(service.slug),
  }));
