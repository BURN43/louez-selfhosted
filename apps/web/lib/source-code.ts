import { z } from "zod";

/** The upstream project: the source of an instance that runs Louez unmodified. */
export const UPSTREAM_SOURCE_URL = "https://github.com/Synapsr/Louez";

/**
 * Where the source of the running version is published, `LOUEZ_SOURCE_URL`. AGPL-3.0
 * section 13: whoever modifies Louez must offer that source to everyone who uses it
 * over a network.
 * - unset (the default): the upstream repository, right only for an unmodified instance.
 * - set: an http(s) URL its users can open, such as the public repository of the fork.
 */
export const louezSourceUrlSchema = z
  .url({ protocol: /^https?$/, error: "LOUEZ_SOURCE_URL must be an http(s) URL" })
  .optional();

/**
 * Read from process.env at call time, like LOUEZ_MODE, so the prebuilt Docker image
 * honors the runtime value. The env schema rejects an invalid value at start-up, but
 * SKIP_ENV_VALIDATION hands the raw string through: it never becomes a link.
 */
export function getSourceUrl(): string {
  const parsed = louezSourceUrlSchema.safeParse(process.env.LOUEZ_SOURCE_URL || undefined);
  return parsed.data ?? UPSTREAM_SOURCE_URL;
}
