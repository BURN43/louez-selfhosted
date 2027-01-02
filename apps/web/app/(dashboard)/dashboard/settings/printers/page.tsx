import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { getSourceUrl } from "@/lib/source-code";
import { getCurrentStore } from "@/lib/store-context";

import { PrintersSettings } from "./printers-settings";

// Reads the session and the active store: request-bound, like every dashboard page.
export const instant = false;

const PrintersPage = async () => {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");
  const t = await getTranslations("printing");

  return (
    <SettingsPageShell title={t("title")} description={t("description")}>
      {/* Where .github/workflows/print-client.yml publishes the program. */}
      <PrintersSettings downloadUrl={`${getSourceUrl()}/releases/download/print-client`} />
    </SettingsPageShell>
  );
};

export default PrintersPage;
