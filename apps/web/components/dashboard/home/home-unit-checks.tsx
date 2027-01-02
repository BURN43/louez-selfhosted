import { TriangleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

import { listDueUnitChecks } from "@louez/api/services";
import { Alert, AlertAction, AlertDescription, AlertTitle, Button } from "@louez/ui";

interface HomeUnitChecksProps {
  store: { id: string; timezone: string | null | undefined };
}

/** On the home page: how many tests and inspections run out within 30 days, or have. */
export const HomeUnitChecks = async ({ store }: HomeUnitChecksProps) => {
  const checks = await listDueUnitChecks(store);
  if (checks.length === 0) return null;
  const t = await getTranslations("assets.homeNotice");
  const units = new Set(
    checks.map(
      ({ assetNumber, identifier, productName }) => `${assetNumber ?? identifier} ${productName}`,
    ),
  );
  const expired = checks.filter(({ stage }) => stage === "expired").length;

  return (
    <Alert variant={expired > 0 ? "error" : "warning"}>
      <TriangleAlert />
      <AlertTitle>{t("title", { count: checks.length })}</AlertTitle>
      <AlertDescription>
        {[...units].slice(0, 3).join(", ")}
        {expired > 0 ? ` · ${t("expired", { count: expired })}` : null}
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          className="max-sm:h-11"
          render={<Link href="/dashboard/products/units?due=1" />}
        >
          {t("action")}
        </Button>
      </AlertAction>
    </Alert>
  );
};
