import { connection, NextResponse } from "next/server";
import { join } from "node:path";

import sharp from "sharp";

import { isSelfHosted } from "@/lib/hosting";
import { getInstanceStore } from "@/lib/instance-store.server";
import { readStoreLogoForPdf } from "@/lib/pdf/image-utils";
import { fontDirectory } from "@/lib/pdf/util.font-directory";
import { parseHexColor, prefersLightForeground } from "@/lib/theme/util.store-theme";

/** Side in px and the share of it the logo fills: a maskable icon keeps clear of the mask. */
const VARIANTS: Record<string, { size: number; share: number; fallback: string }> = {
  "180": { size: 180, share: 0.8, fallback: "/apple-touch-icon.png" },
  "192": { size: 192, share: 0.8, fallback: "/icons/icon-192.png" },
  "512": { size: 512, share: 0.8, fallback: "/icons/icon-512.png" },
  "maskable-192": { size: 192, share: 0.6, fallback: "/icons/maskable-192.png" },
  "maskable-512": { size: 512, share: 0.6, fallback: "/icons/maskable-512.png" },
};

/** From this width to height on, a logo shrunk into a square can no longer be read. */
const WIDE_LOGO_RATIO = 1.5;

/** The scripts Inter draws. */
const DRAWABLE_INITIAL = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Nd}]/u;

/** The store's initial on its own colour: the icon of a store that only has a wide logo. */
async function drawInitial(
  initial: string,
  color: string | undefined,
  { size, share }: { size: number; share: number },
) {
  const fill = color && parseHexColor(color) ? color : "#111111";
  const ink = prefersLightForeground(fill) ? "#ffffff" : "#111111";
  const glyph = await sharp({
    text: {
      text: `<span foreground="${ink}">${initial}</span>`,
      font: "Inter Bold",
      fontfile: join(fontDirectory, "Inter-Bold.ttf"),
      height: Math.round(size * share * 0.7),
      width: Math.round(size * share),
      rgba: true,
    },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width: size, height: size, channels: 3, background: fill } })
    .composite([{ input: glyph, gravity: "center" }])
    .png()
    .toBuffer();
}

/**
 * The installed app's icon of a self-hosted instance: its store's symbol or logo on a
 * white tile, read from this instance's storage. A wide logo gives way to the store's initial. Anything else (Louez Cloud, no logo,
 * one that cannot be read) answers with the app's own icon.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ variant: string }> }) {
  await connection();
  const { variant: name } = await params;
  const variant = Object.hasOwn(VARIANTS, name) ? VARIANTS[name] : undefined;
  if (!variant) return new NextResponse(null, { status: 404 });

  const store = isSelfHosted() ? await getInstanceStore() : null;
  const logoUrl = store?.faviconUrl || store?.logoUrl;
  const logo = store && logoUrl ? await readStoreLogoForPdf({ id: store.id, logoUrl }) : null;
  const fallback = () =>
    new NextResponse(null, { status: 307, headers: { location: variant.fallback } });
  if (!logo) return fallback();

  const respond = (icon: Buffer) =>
    new NextResponse(new Uint8Array(icon), {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
    });

  try {
    const source = Buffer.from(logo.slice(logo.indexOf(",") + 1), "base64");
    const { width, height } = await sharp(source).metadata();
    const initial = DRAWABLE_INITIAL.exec(store?.name.trim() ?? "")?.[0].toLocaleUpperCase();
    if (!store?.faviconUrl && initial && width >= height * WIDE_LOGO_RATIO) {
      return respond(await drawInitial(initial, store?.theme?.primaryColor, variant));
    }

    const inner = Math.round(variant.size * variant.share);
    const mark = await sharp(source).resize(inner, inner, { fit: "inside" }).png().toBuffer();
    const icon = await sharp({
      create: { width: variant.size, height: variant.size, channels: 3, background: "#ffffff" },
    })
      .composite([{ input: mark, gravity: "center" }])
      .png()
      .toBuffer();
    return respond(icon);
  } catch {
    return fallback();
  }
}
