import { z } from "zod";

import { renderGermanDepositStatement } from "@/lib/invoicing/german-service";
import { isGermanStore } from "@/lib/invoicing/german-store";
import { getCurrentStore } from "@/lib/store-context";

const paramsSchema = z.object({ id: z.string().length(21) });

/** The German deposit statement of a booking, as its payments stand now. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return new Response("Invalid reservation", { status: 400 });

  const store = await getCurrentStore();
  if (!store) return new Response("Unauthorized", { status: 401 });
  const statement = (await isGermanStore(store.id, store.settings))
    ? await renderGermanDepositStatement(store.id, parsed.data.id)
    : null;
  if (!statement) return new Response("No deposit to account for", { status: 404 });

  const fileName = statement.fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
  return new Response(new Uint8Array(statement.pdf), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `${new URL(request.url).searchParams.has("inline") ? "inline" : "attachment"}; filename="${fileName}"`,
      "Content-Type": "application/pdf",
    },
  });
}
