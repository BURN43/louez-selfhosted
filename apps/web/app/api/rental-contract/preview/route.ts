import { rentalContractTemplateSchema } from "@louez/validations";

import { renderRentalContractPreview } from "@/lib/pdf/rental-contract-preview";
import { getCurrentStore, hasPermission } from "@/lib/store-context";

/** The contract with the terms as the settings page holds them now, on sample data. Stores nothing. */
export async function POST(request: Request) {
  const store = await getCurrentStore();
  if (!store || !hasPermission(store.role, "manage_settings")) {
    return new Response("Unauthorized", { status: 401 });
  }
  const sent = (await request.formData()).get("template");
  let json: unknown = null;
  try {
    json = JSON.parse(typeof sent === "string" ? sent : "");
  } catch {
    return new Response("Invalid template", { status: 400 });
  }
  const parsed = rentalContractTemplateSchema.safeParse(json);
  if (!parsed.success) return new Response("Invalid template", { status: 400 });
  const pdf = await renderRentalContractPreview(store, parsed.data);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="mietvertrag-vorschau.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
