import { withEvlog } from "@/lib/evlog";
import { createInvoiceArchive } from "@/lib/export/invoices";
import { invoiceArchiveParamsSchema } from "@/lib/export/types";
import { currentUserHasPermission, getCurrentStore } from "@/lib/store-context";

/** The PDFs of the invoices a period's days hold, as one ZIP. */
const handleGet = async (request: Request) => {
  const store = await getCurrentStore();
  if (!store) return new Response("Unauthorized", { status: 401 });
  if (!(await currentUserHasPermission("manage_settings"))) {
    return new Response("Forbidden", { status: 403 });
  }

  const params = invoiceArchiveParamsSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!params.success) return new Response("Bad Request", { status: 400 });

  const archive = await createInvoiceArchive(store.id, params.data);
  if (!archive) return new Response("No invoices", { status: 404 });
  const { startDate, endDate } = params.data;
  const name = store.slug.replace(/[^a-zA-Z0-9_-]/g, "-");
  return new Response(archive, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${name}-invoices-${startDate}-to-${endDate}.zip"`,
    },
  });
};

export const GET = withEvlog(handleGet);
