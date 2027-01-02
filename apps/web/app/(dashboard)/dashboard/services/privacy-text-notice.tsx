"use client";

import Link from "next/link";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { Button, toastManager } from "@louez/ui";

import { CopyButton } from "@/components/ui/copy-button";
import { apiErrorKey } from "@/lib/orpc/errors";
import { accountMutations } from "@/lib/queries/account.queries";

/**
 * Said once to a store with its own privacy text, which the shop never adds
 * to: what to write there about the requests, ready to copy.
 */
export const PrivacyTextNotice = ({ passage }: { passage: string }) => {
  const t = useTranslations("dashboard.services.privacyText");
  const tErrors = useTranslations("errors");
  const dismissal = useMutation({
    ...accountMutations.dismissNotice(),
    onError: (error) => {
      const key = apiErrorKey(error);
      toastManager.add({
        title: key && tErrors.has(key) ? tErrors(key) : tErrors("generic"),
        type: "error",
      });
    },
  });
  if (dismissal.isSuccess) return null;

  return (
    <section className="space-y-l corner-l edge-s bg-card p-xl">
      <div className="space-y-xs">
        <h2 className="text-body-m font-heavy">{t("title")}</h2>
        <p className="text-body-m text-muted-foreground">{t("text")}</p>
      </div>
      <p className="max-h-60 overflow-y-auto corner-m bg-muted p-l text-body-m whitespace-pre-line">
        {passage}
      </p>
      <div className="flex gap-m max-sm:flex-col">
        <CopyButton
          value={passage}
          label={t("copy")}
          size="default"
          variant="outline"
          className="max-sm:h-11"
        />
        <Button
          variant="outline"
          className="max-sm:h-11"
          render={<Link href="/online-store/legal" />}
        >
          {t("open")}
        </Button>
        <Button
          variant="ghost"
          className="max-sm:h-11"
          isPending={dismissal.isPending}
          onClick={() => dismissal.mutate({ noticeId: "services-privacy-text" })}
        >
          {t("dismiss")}
        </Button>
      </div>
    </section>
  );
};
