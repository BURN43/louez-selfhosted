import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db, documents, invoices } from "@louez/db";

import { buildPdfResponse } from "@/lib/invoicing/util.pdf-response";
import { getCurrentStore } from "@/lib/store-context";

const invoiceRouteParamsSchema = z.object({
  id: z.string().length(21),
  invoiceId: z.string().length(21),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; invoiceId: string }> },
) {
  const parsed = invoiceRouteParamsSchema.safeParse(await params);
  if (!parsed.success) return new Response("Invalid invoice route", { status: 400 });

  const store = await getCurrentStore();
  if (!store) return new Response("Unauthorized", { status: 401 });

  const [invoice] = await db
    .select({
      fileName: documents.fileName,
      fileUrl: documents.fileUrl,
      snapshot: invoices.en16931Snapshot,
    })
    .from(invoices)
    .innerJoin(documents, eq(documents.id, invoices.documentId))
    .where(
      and(
        eq(invoices.id, parsed.data.invoiceId),
        eq(invoices.reservationId, parsed.data.id),
        eq(invoices.storeId, store.id),
      ),
    )
    .limit(1);
  if (!invoice) return new Response("Invoice not found", { status: 404 });

  const { searchParams } = new URL(request.url);
  // The electronic invoice alone; a German PDF carries the same XML inside.
  if (searchParams.get("format") === "xml") {
    const { xml } = invoice.snapshot;
    if (typeof xml !== "string") return new Response("Invoice XML not found", { status: 404 });
    const fileName = invoice.fileName.replace(/\.pdf$/, ".xml").replace(/[^a-zA-Z0-9._-]/g, "-");
    return new Response(xml, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Type": "application/xml; charset=utf-8",
      },
    });
  }
  return buildPdfResponse(invoice.fileUrl, invoice.fileName, searchParams.has("inline"));
}
