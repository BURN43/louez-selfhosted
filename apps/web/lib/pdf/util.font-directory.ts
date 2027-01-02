import { existsSync } from "node:fs";
import { join } from "node:path";

// `process.cwd()` is `apps/web` under `next dev` and the scripts, the monorepo root in the
// standalone build, whose image copies `public` as is: both roots are tried.
const FONT_DIRECTORIES = [
  join(process.cwd(), "public", "fonts", "pdf"),
  join(process.cwd(), "apps", "web", "public", "fonts", "pdf"),
];

/** Where the fonts the server draws with live: the PDFs' and the app icon's. */
export const fontDirectory =
  FONT_DIRECTORIES.find((directory) => existsSync(join(directory, "Inter-Regular.ttf"))) ??
  FONT_DIRECTORIES[0];
