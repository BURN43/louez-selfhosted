"use client";

import { useState } from "react";

import { useMutation } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";

import type { Workstation } from "@louez/api/contracts/printing";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@louez/ui";

import { orpc } from "@/lib/orpc/react";

import { usePrintingWrite } from "./use-printing-write";
import { WorkstationNameDialog } from "./workstation-name-dialog";

const BADGES = {
  new: "secondary",
  online: "success",
  offline: "expired",
  blocked: "failed",
} as const;

interface WorkstationCardProps {
  workstation: Workstation;
  onConnect: () => void;
}

export const WorkstationCard = ({ workstation, onConnect }: WorkstationCardProps) => {
  const t = useTranslations("printing");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const [asking, setAsking] = useState<"block" | "remove" | null>(null);
  const { id: workstationId, name, state, connectedAt, lastSeenAt } = workstation;

  const rename = useMutation(
    usePrintingWrite(orpc.dashboard.printing.renameWorkstation.mutationOptions()),
  );
  const block = useMutation(
    usePrintingWrite(orpc.dashboard.printing.blockWorkstation.mutationOptions()),
  );
  const remove = useMutation(
    usePrintingWrite(orpc.dashboard.printing.removeWorkstation.mutationOptions()),
  );
  const act = asking === "remove" ? remove : block;
  const dateOf = (date: Date) => format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });

  const hasKey = state === "online" || state === "offline";

  return (
    <section className="bg-card corner-l edge-s" aria-label={name}>
      <div className="space-y-m p-xl">
        <div className="flex flex-wrap items-center gap-m">
          <h3 className="min-w-0 text-body-l font-medium break-words">{name}</h3>
          <Badge variant={BADGES[state]}>{t(`states.${state}`)}</Badge>
          <WorkstationNameDialog
            trigger="rename"
            name={name}
            onSave={(next) => rename.mutateAsync({ workstationId, name: next })}
          />
        </div>
        {hasKey && connectedAt ? (
          <p className="text-muted-foreground text-body-s">
            {t("connectedSince", { date: dateOf(connectedAt) })}
            {lastSeenAt ? ` · ${t("lastSeen", { date: dateOf(lastSeenAt) })}` : null}
          </p>
        ) : null}
        {hasKey ? (
          <p className="text-body-m break-words">
            {workstation.printers.length > 0
              ? t("installed", { printers: workstation.printers.join(", ") })
              : t("noPrinters")}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-m">
          <Button
            variant={hasKey ? "outline" : "default"}
            className="max-sm:h-11"
            onClick={onConnect}
          >
            {connectedAt ? t("reconnect") : t("connect")}
          </Button>
          <Button
            variant="outline"
            className="max-sm:h-11"
            onClick={() => setAsking(hasKey ? "block" : "remove")}
          >
            {hasKey ? t("block") : t("remove")}
          </Button>
        </div>
      </div>

      <Dialog open={asking !== null} onOpenChange={() => setAsking(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {asking === "remove" ? t("removeTitle", { name }) : t("blockTitle", { name })}
            </DialogTitle>
            <DialogDescription>
              {asking === "remove" ? t("removeText") : t("blockText")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter variant="stacked">
            <Button variant="ghost" size="lg" onClick={() => setAsking(null)}>
              {tCommon("cancel")}
            </Button>
            <Button
              variant="destructive"
              size="xl"
              isPending={act.isPending}
              onClick={() => act.mutate({ workstationId }, { onSettled: () => setAsking(null) })}
            >
              {asking === "remove" ? t("remove") : t("block")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};
