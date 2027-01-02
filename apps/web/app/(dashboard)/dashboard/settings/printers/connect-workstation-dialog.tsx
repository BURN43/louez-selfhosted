"use client";

import { useEffect, useRef } from "react";

import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogTitle,
  Skeleton,
} from "@louez/ui";

import { orpc } from "@/lib/orpc/react";

import { usePrintingWrite } from "./use-printing-write";

/** What .github/workflows/print-client.yml publishes. */
const PROGRAM = "Louez-Druck.exe";

interface ConnectWorkstationDialogProps {
  workstationId: string;
  name: string;
  isConnected: boolean;
  downloadUrl: string;
  onClose: () => void;
}

/** The program to load, the two things it asks for, then the news that it worked. */
export const ConnectWorkstationDialog = ({
  workstationId,
  name,
  isConnected,
  downloadUrl,
  onClose,
}: ConnectWorkstationDialogProps) => {
  const t = useTranslations("printing");
  const format = useFormatter();
  const { mutate, data, isPending } = useMutation(
    usePrintingWrite(orpc.dashboard.printing.createPairingCode.mutationOptions()),
  );
  // Each code replaces the last: one only, even when React mounts twice.
  const hasAsked = useRef(false);
  useEffect(() => {
    if (hasAsked.current) return;
    hasAsked.current = true;
    mutate({ workstationId });
  }, [mutate, workstationId]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isConnected ? t("connected", { name }) : t("connectTitle", { name })}
          </DialogTitle>
          <DialogDescription>
            {isConnected ? t("connectedText") : t("connectText")}
          </DialogDescription>
        </DialogHeader>
        {isConnected ? null : (
          <DialogPanel>
            <ol className="list-decimal space-y-xl ps-xl text-body-m">
              <li className="space-y-m">
                <p>{t("stepDownload")}</p>
                <Button
                  variant="outline"
                  className="max-sm:h-11"
                  // eslint-disable-next-line jsx-a11y/anchor-has-content -- the button's children
                  render={<a href={`${downloadUrl}/${PROGRAM}`} />}
                >
                  <Download className="size-4" />
                  {PROGRAM}
                </Button>
              </li>
              <li>{t("stepOpen")}</li>
              <li className="space-y-m">
                <p>{t("stepEnter")}</p>
                <dl className="space-y-m corner-m bg-muted p-l">
                  <div>
                    <dt className="text-muted-foreground text-body-s">{t("address")}</dt>
                    <dd className="font-medium break-all select-all">{window.location.origin}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground text-body-s">{t("code")}</dt>
                    <dd className="text-body-xl font-medium tabular-nums select-all">
                      {data && !isPending ? data.code : <Skeleton className="h-7 w-40" />}
                    </dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-m">
                  <p className="text-muted-foreground text-body-s">
                    {data
                      ? t("validUntil", {
                          time: format.dateTime(data.expiresAt, { timeStyle: "short" }),
                        })
                      : null}
                  </p>
                  <Button
                    variant="ghost"
                    className="max-sm:h-11"
                    disabled={isPending}
                    onClick={() => mutate({ workstationId })}
                  >
                    {t("newCode")}
                  </Button>
                </div>
              </li>
            </ol>
          </DialogPanel>
        )}
        {isConnected ? (
          <DialogFooter variant="stacked">
            <Button size="xl" onClick={onClose}>
              {t("choosePrinters")}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};
