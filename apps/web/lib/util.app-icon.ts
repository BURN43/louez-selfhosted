import { createHash } from "node:crypto";

/** Bumped when the tile is drawn differently, as an installed app keeps what an address gave it. */
const TILE_VERSION = 2;

/**
 * The address of the square icon drawn from a self-hosted store's symbol or logo
 * (app/api/app-icon). The image's hash makes a new one a new address: an installed app
 * never fetches an unchanged address again.
 */
export function appIconUrl(imageUrl: string, variant: string): string {
  const version = createHash("sha256").update(`${TILE_VERSION}:${imageUrl}`).digest("hex");
  return `/api/app-icon/${variant}?v=${version.slice(0, 8)}`;
}
