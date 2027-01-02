import { connection, NextResponse } from "next/server";

import sharp from "sharp";

import { isSelfHosted } from "@/lib/hosting";
import { getInstanceStore } from "@/lib/instance-store.server";
import { readStoreLogoForPdf } from "@/lib/pdf/image-utils";

/** Side in px and the share of it the logo fills: a maskable icon keeps clear of the mask. */
const VARIANTS: Record<string, { size: number; share: number; fallback: string }> = {
  "180": { size: 180, share: 0.8, fallback: "/apple-touch-icon.png" },
  "192": { size: 192, share: 0.8, fallback: "/icons/icon-192.png" },
  "512": { size: 512, share: 0.8, fallback: "/icons/icon-512.png" },
  "maskable-192": { size: 192, share: 0.6, fallback: "/icons/maskable-192.png" },
  "maskable-512": { size: 512, share: 0.6, fallback: "/icons/maskable-512.png" },
};

/**
 * The installed app's icon of a self-hosted instance: its store's symbol or logo on a
 * white tile, read from this instance's storage. Anything else (Louez Cloud, no logo,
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

  try {
    const inner = Math.round(variant.size * variant.share);
    const mark = await sharp(Buffer.from(logo.slice(logo.indexOf(",") + 1), "base64"))
      .resize(inner, inner, { fit: "inside" })
      .png()
      .toBuffer();
    const icon = await sharp({
      create: { width: variant.size, height: variant.size, channels: 3, background: "#ffffff" },
    })
      .composite([{ input: mark, gravity: "center" }])
      .png()
      .toBuffer();
    return new NextResponse(new Uint8Array(icon), {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return fallback();
  }
}
