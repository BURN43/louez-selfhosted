import { NextResponse } from "next/server";

import { getLocale, getTranslations } from "next-intl/server";

import { isStandaloneMode } from "@/lib/deployment";
import { brandIconUrl, getInstanceBrand } from "@/lib/instance-brand";
import { getAppName } from "@/lib/instance-branding";

// Localized per request so the installed app's metadata (description, lang)
// matches each visitor's language rather than a single fixed locale. The locale
// is resolved by the shared next-intl config (NEXT_LOCALE cookie, then
// Accept-Language) — see apps/web/i18n/request.ts.
// White for the install splash and standalone chrome, the icon's own tile, so
// the warm-ink mark sits on the same white at launch (the live in-app
// theme-color is handled responsively by the dashboard layout's viewport).
const BRAND_COLOR = "#ffffff";

// Bumped whenever the mark changes. An installed PWA snapshots its icon at
// install time and will not re-fetch an unchanged URL, so without this the new
// symbol only reaches fresh installs.
const ICON_VERSION = "3";

// Named after the instance (LOUEZ_INSTANCE_NAME), never after a store: the manifest
// is the same for every visitor and reads no session.
export async function GET() {
  // Reads the request, so what follows is never baked into the build.
  const locale = await getLocale();
  const appName = getAppName();
  // A self-hosted instance installs under its store's symbol.
  const brand = await getInstanceBrand();
  const iconUrl = (file: string, variant: string) =>
    brandIconUrl(brand, variant) ?? `/icons/${file}.png?v=${ICON_VERSION}`;
  const t = await getTranslations({
    locale,
    namespace: "dashboard.installPrompt",
  });

  const manifest = {
    name: appName,
    short_name: appName,
    description: t("subtitle"),
    id: "/",
    // Only the dashboard links this manifest. On a one-store instance "/" is the
    // shop, so the installed app opens the dashboard; `id` stays, it is the same app.
    start_url: isStandaloneMode() ? "/dashboard" : "/",
    scope: "/",
    display: "standalone",
    background_color: BRAND_COLOR,
    theme_color: BRAND_COLOR,
    lang: locale,
    dir: "ltr",
    categories: ["business", "productivity"],
    icons: [
      {
        src: iconUrl("icon-192", "192"),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: iconUrl("icon-512", "512"),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: iconUrl("maskable-192", "maskable-192"),
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: iconUrl("maskable-512", "maskable-512"),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
