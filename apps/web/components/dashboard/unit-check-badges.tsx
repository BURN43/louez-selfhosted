import { useFormatter, useTranslations } from "next-intl";

import { Badge } from "@louez/ui";
import { unitChecksOf, unitCheckStage } from "@louez/utils";

interface UnitCheckBadgesProps {
  unit: Parameters<typeof unitChecksOf>[0];
  /** Today on the store's calendar, `YYYY-MM-DD`. */
  today: string;
}

/** A unit's tests and inspections that run out within 30 days, or have; nothing while all is well. */
export const UnitCheckBadges = ({ unit, today }: UnitCheckBadgesProps) => {
  const t = useTranslations("assets");
  const format = useFormatter();

  return unitChecksOf(unit).map(({ kind, until }) => {
    const stage = unitCheckStage(until, today);
    if (!stage) return null;
    const date = format.dateTime(new Date(until), { dateStyle: "medium", timeZone: "UTC" });
    return (
      <Badge key={kind} variant={stage === "due_30" ? "warning" : "failed"}>
        {t(stage === "expired" ? "checkExpired" : "checkUntil", {
          check: t(`checks.${kind}`),
          date,
        })}
      </Badge>
    );
  });
};
