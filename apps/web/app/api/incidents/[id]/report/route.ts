import { NextResponse } from "next/server";
import { getLocale } from "next-intl/server";

import { log } from "@/lib/evlog";
import { isLocale } from "@/lib/i18n/format-locale";
import { renderIncidentReportPdf } from "@/lib/pdf/generate-incident";
import { getCurrentStore } from "@/lib/store-context";

/** The report of a problem with a rented item, as it stands, for a member of the store. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getCurrentStore();
  if (!store) return new NextResponse("Unauthorized", { status: 401 });

  const locale = await getLocale();
  try {
    const report = await renderIncidentReportPdf(store.id, id, isLocale(locale) ? locale : "en");
    if (!report) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(new Uint8Array(report.buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${report.fileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    log.error(
      "reservation",
      `incident report failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return new NextResponse("Failed to generate the report", { status: 500 });
  }
}
