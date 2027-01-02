"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import type { ReservationDocuments } from "@louez/api/contracts/reservation-documents";
import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, toastManager } from "@louez/ui";

type Document = ReservationDocuments["documents"][number];

export const useDocumentLabel = () => {
  const t = useTranslations("dashboard.reservations.documentEmail.types");
  return ({ name, number }: Pick<Document, "name" | "number">) =>
    [t(name), number].filter(Boolean).join(" ");
};

const save = (file: File) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/**
 * For a store with no mailbox yet: the PDFs through the phone's own share
 * sheet (WhatsApp, its mail app), or downloaded where there is none.
 */
export const ShareDocuments = ({ documents }: { documents: Document[] }) => {
  const t = useTranslations("dashboard.reservations.documentEmail");
  const label = useDocumentLabel();
  const [files, setFiles] = useState<File[] | null>(null);
  const [isBroken, setIsBroken] = useState(false);
  const wanted = JSON.stringify(
    documents.map((document) => ({ href: document.href, name: `${label(document)}.pdf` })),
  );

  // Read ahead: a browser opens its share sheet only right after the tap.
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setFiles(null);
      setIsBroken(false);
      try {
        const loaded = await Promise.all(
          (JSON.parse(wanted) as Array<{ href: string; name: string }>).map(
            async ({ href, name }) => {
              const response = await fetch(href, { signal: controller.signal });
              if (!response.ok) throw new Error(`${response.status}`);
              return new File([await response.blob()], name, { type: "application/pdf" });
            },
          ),
        );
        setFiles(loaded);
      } catch {
        if (!controller.signal.aborted) setIsBroken(true);
      }
    };
    void load();
    return () => controller.abort();
  }, [wanted]);

  const handleShare = async () => {
    if (!files) return;
    if (!navigator.canShare?.({ files })) {
      files.forEach(save);
      return;
    }
    try {
      await navigator.share({ files });
    } catch (error) {
      // Closed without choosing an app.
      if (error instanceof DOMException && error.name === "AbortError") return;
      files.forEach(save);
      toastManager.add({ title: t("downloadedInstead"), type: "info" });
    }
  };

  return (
    <div className="flex flex-col gap-m">
      <Button
        className="min-h-11 w-full"
        disabled={isBroken || documents.length === 0}
        isPending={!files && !isBroken && documents.length > 0}
        onClick={() => void handleShare()}
      >
        <Share2 aria-hidden />
        {t("share")}
      </Button>
      {isBroken ? (
        <p role="alert" className="text-body-s text-destructive">
          {t("pdfFailed")}
        </p>
      ) : null}
      <Link
        href="/dashboard/settings/email-delivery"
        className="inline-flex min-h-11 items-center self-center text-body-s text-muted-foreground underline underline-offset-4"
      >
        {t("setUp")}
      </Link>
    </div>
  );
};
