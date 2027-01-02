import { join } from "node:path";
import type { Locale } from "@/i18n/config";
import { fontDirectory } from "@/lib/pdf/util.font-directory";
import { Font } from "@react-pdf/renderer";

/**
 * Inter 4.1 (SIL Open Font License, see public/fonts/pdf/OFL.txt), embedded in every PDF.
 * Helvetica, react-pdf's built-in font, has no glyph for letters such as ą, ę, ł or ś: Polish
 * documents, and names such as « Łukasz » anywhere, printed broken.
 */
export const PDF_FONT_FAMILY = "Inter";

Font.register({
  family: PDF_FONT_FAMILY,
  fonts: [
    { src: join(fontDirectory, "Inter-Regular.ttf"), fontWeight: 400 },
    { src: join(fontDirectory, "Inter-Bold.ttf"), fontWeight: 700 },
  ],
});

/** The storefront's typeface; a letter it lacks (Cyrillic, Greek) is drawn in Inter. */
export const PDF_BRAND_FONT_FAMILY = ["Archivo", PDF_FONT_FAMILY];

Font.register({
  family: "Archivo",
  fonts: [
    { src: join(fontDirectory, "Archivo-Regular.ttf"), fontWeight: 400 },
    { src: join(fontDirectory, "Archivo-Bold.ttf"), fontWeight: 700 },
  ],
});

// Full CJK coverage includes merchant data and customer names, not just UI labels.
for (const locale of ["zh", "ja", "ko"] as const) {
  Font.register({
    family: `LouezCJK-${locale}`,
    src: join(fontDirectory, `NotoSansCJK-${locale}.woff`),
  });
}

export const getPdfFonts = (locale: Locale) => {
  const family =
    locale === "zh" || locale === "ja" || locale === "ko" ? `LouezCJK-${locale}` : PDF_FONT_FAMILY;
  return { regular: family, bold: family };
};
