"use client";

import { useState } from "react";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { Skeleton } from "@louez/ui";
import { MonitorIcon } from "@louez/ui/icons";

import { DashboardEmptyState } from "@/components/dashboard/shared/dashboard-empty-state";
import { orpc } from "@/lib/orpc/react";

import { ConnectWorkstationDialog } from "./connect-workstation-dialog";
import { PrintRouteList } from "./print-route-list";
import { usePrintingWrite } from "./use-printing-write";
import { WorkstationCard } from "./workstation-card";
import { WorkstationNameDialog } from "./workstation-name-dialog";

const REFRESH_MS = 10_000;
/** While a computer is awaited. */
const AWAITING_MS = 2000;

/** The computers that print for the store, and which printer takes which document. */
export const PrintersSettings = ({ downloadUrl }: { downloadUrl: string }) => {
  const t = useTranslations("printing");
  /** The workstation being connected, and when it last was: a later moment means it worked. */
  const [connecting, setConnecting] = useState<{ id: string; before: number | null } | null>(null);
  const { data: workstations } = useQuery({
    ...orpc.dashboard.printing.workstations.queryOptions(),
    refetchInterval: connecting ? AWAITING_MS : REFRESH_MS,
  });
  const create = useMutation(
    usePrintingWrite(orpc.dashboard.printing.createWorkstation.mutationOptions()),
  );

  if (!workstations) return <Skeleton className="h-40 w-full corner-m" />;
  const awaited = workstations.find(({ id }) => id === connecting?.id);
  const isConnected =
    !!awaited?.connectedAt && awaited.connectedAt.getTime() !== connecting?.before;

  return (
    <div className="space-y-xl">
      {workstations.length === 0 ? (
        <DashboardEmptyState
          icon={MonitorIcon}
          description={t("empty")}
          className="corner-l edge-s"
        />
      ) : null}
      {workstations.map((workstation) => (
        <WorkstationCard
          key={workstation.id}
          workstation={workstation}
          onConnect={() =>
            setConnecting({
              id: workstation.id,
              before: workstation.connectedAt?.getTime() ?? null,
            })
          }
        />
      ))}
      <WorkstationNameDialog
        trigger="add"
        onSave={async (name) => {
          const { workstationId } = await create.mutateAsync({ name });
          setConnecting({ id: workstationId, before: null });
        }}
      />
      {workstations.some(({ connectedAt }) => connectedAt) ? <PrintRouteList /> : null}
      {connecting ? (
        <ConnectWorkstationDialog
          key={connecting.id}
          workstationId={connecting.id}
          name={awaited?.name ?? ""}
          isConnected={isConnected}
          downloadUrl={downloadUrl}
          onClose={() => setConnecting(null)}
        />
      ) : null}
    </div>
  );
};
