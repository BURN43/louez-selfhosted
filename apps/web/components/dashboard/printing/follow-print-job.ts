import type { useTranslations } from "next-intl";

import type { PrintJobState } from "@louez/api/contracts/printing";
import { toastManager } from "@louez/ui";

import { apiErrorMessageKey } from "@/lib/orpc/errors";
import { orpcClient } from "@/lib/orpc/react";

const REFRESH_MS = 1500;
/** What the print client says went wrong; the system's own words may follow after a colon. */
const REASONS = ["printer_missing", "invalid_document", "paper_too_small", "print_failed"] as const;

type Translate = ReturnType<typeof useTranslations<never>>;

const statusText = (job: PrintJobState, t: Translate) => {
  const names = { computer: job.workstation, printer: job.printer };
  if (job.status === "waiting" && !job.isOnline) return t("printing.status.offline", names);
  if (job.status !== "failed") return t(`printing.status.${job.status}`, names);
  const [code, ...detail] = (job.error ?? "").split(": ");
  const reason = REASONS.find((known) => known === code) ?? "print_failed";
  return [
    t("printing.status.failed", { reason: t(`printing.reasons.${reason}`) }),
    detail.join(": "),
  ]
    .filter(Boolean)
    .join(" ");
};

/**
 * Sends a print job and says how far it is, in a notice that stays while the
 * user goes on to another page, until the job has an end.
 */
export const followPrintJob = async (send: () => Promise<{ jobId: string }>, t: Translate) => {
  const notice = toastManager.add({ type: "loading", title: t("printing.sending"), timeout: 0 });
  const fail = (title: string) =>
    toastManager.update(notice, {
      type: "error",
      title,
      timeout: 0,
      actionProps: {
        children: t("printing.again"),
        onClick: () => {
          toastManager.close(notice);
          void followPrintJob(send, t);
        },
      },
    });

  try {
    const { jobId } = await send();
    for (;;) {
      const job = await orpcClient.dashboard.printing.job({ jobId });
      const title = statusText(job, t);
      if (job.status === "printed") {
        toastManager.update(notice, { type: "success", title, timeout: 5000 });
        return;
      }
      if (job.status !== "waiting" && job.status !== "printing") {
        fail(title);
        return;
      }
      toastManager.update(notice, { type: "loading", title, timeout: 0 });
      await new Promise((resolve) => setTimeout(resolve, REFRESH_MS));
    }
  } catch (error) {
    fail(t(apiErrorMessageKey(error, (key) => t.has(key as never)) as never));
  }
};
