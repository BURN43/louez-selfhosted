import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import { Badge } from "@louez/ui";

export interface ShownDefect {
  id: string;
  description: string;
  isUnsafe: boolean;
  photoUrl: string | null;
}

/** An item's defects, a line each, with what can be done about it. */
export const DefectList = ({
  defects,
  action,
}: {
  defects: ShownDefect[];
  action?: (defect: ShownDefect) => ReactNode;
}) => {
  const t = useTranslations("dashboard.settings.inspection.defects");
  return (
    <ul className="divide-y divide-border">
      {defects.map((defect) => (
        <li key={defect.id} className="flex min-h-11 items-center gap-l py-s">
          {defect.photoUrl ? (
            <a
              href={defect.photoUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={t("openPhoto", { name: defect.description })}
              className="size-11 shrink-0 overflow-hidden corner-xs edge-s bg-muted"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={defect.photoUrl} alt="" className="size-full object-cover" />
            </a>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-body-m break-words">{defect.description}</p>
            {defect.isUnsafe ? (
              <Badge variant="failed" className="h-auto max-w-full whitespace-normal">
                {t("unsafe")}
              </Badge>
            ) : null}
          </div>
          {action?.(defect)}
        </li>
      ))}
    </ul>
  );
};
