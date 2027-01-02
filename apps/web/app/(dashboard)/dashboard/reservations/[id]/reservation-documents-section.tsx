"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  FileSignature,
  Mail,
  MessagesSquare,
  NotebookPen,
  Pencil,
  Phone,
  PiggyBank,
  Printer,
  ReceiptText,
  Share2,
  Shield,
  TriangleAlert,
} from "lucide-react";

import type { SignedDocumentView } from "@louez/api/contracts/signing";
import type { ReservationIncident } from "@louez/api/services/reservation-incidents";
import { Badge, Button, Collapsible, CollapsiblePanel } from "@louez/ui";
import { Kbd } from "@louez/ui/components/kbd";
import { cn } from "@louez/utils";

import { AdvisorConversationSheet } from "@/components/dashboard/advisor-conversation-sheet";
import { ReservationPartnerCard } from "@/components/dashboard/partners/reservation-partner-card";
import { SigningLinkDialog } from "@/components/dashboard/signing-link-dialog";
import { cancelledInvoiceIds } from "@/lib/invoicing/german-document";
import { orpc } from "@/lib/orpc/react";
import type { PaymentLike } from "@/lib/reservations/util.payment-status";

import { DocumentActions } from "./document-actions";
import { InvoiceDocumentRow, type ReservationInvoiceDocument } from "./invoice-documents-card";
import { IncidentReportActions } from "./incident-report-actions";
import { useReservationPage } from "./reservation-page-context";
import { IconAction, ReadingSection } from "./reservation-reading-sections";
import { SentDocumentsList } from "./sent-documents-list";
import { IN_CARD_BUTTON, SplitAction, type SplitActionChoice } from "./split-action";
import type { DocumentEmails } from "./use-document-emails";

interface InspectionSummary {
  id: string;
  status: "draft" | "completed" | "signed";
  hasDamage: boolean;
  /** The photos taken, shown beside its state (prod's inspection card). */
  photoCount?: number;
}

/**
 * One document of the reservation: its icon, what it is, where it stands, one
 * action. Where the list has room, where it stands follows its name on the same
 * line ("Contract · Not signed") and the icon centres on it; narrower, it goes
 * beneath and the icon stays on the name. Every row is a button's height, with
 * an action or without.
 */
const DocRow = ({
  icon,
  label,
  detail,
  action,
  children,
}: {
  icon: ReactNode;
  label: ReactNode;
  detail?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) => (
  <li className="edge-t-s border-border py-m first:edge-t-none first:pt-zero">
    <div className="flex min-h-8 flex-wrap items-center gap-m">
      <span
        aria-hidden
        className="mt-[2px] flex size-4 shrink-0 self-start text-muted-foreground @min-[30rem]/docs:mt-zero @min-[30rem]/docs:self-center [&_svg]:size-4"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 basis-2/5 flex-col @min-[30rem]/docs:block">
        <span className="text-body-m">{label}</span>
        {detail ? (
          <span className="text-body-s text-pretty text-muted-foreground @min-[30rem]/docs:before:content-['_·_']">
            {detail}
          </span>
        ) : null}
      </span>
      {action ? <span className="ms-auto shrink-0">{action}</span> : null}
    </div>
    {children}
  </li>
);

/** How many sent e-mails show before the list is opened. */
const SENT_SHOWN = 2;

const rowButton = (dataAttr: string) => ({
  variant: "outline" as const,
  size: "sm" as const,
  className: cn(IN_CARD_BUTTON, "pointer-coarse:min-h-11"),
  "data-attr": `reservation-detail.${dataAttr}`,
});

/**
 * The reservation's papers, one row each: the contract, the invoices and
 * credit notes (unfolded one per document), the inspections, the preparation
 * sheet, the team's note, and when they exist the insurance contract, the
 * advisor's conversation and the partner it is credited to.
 */
export const ReservationDocumentsSection = ({
  invoices,
  germanInvoicing,
  canGenerateInvoice,
  onSupplementInvoice,
  /** Generate lives once: on a completed booking the counter's transition offers it. */
  generateInCounter,
  isGeneratingInvoice,
  onGenerateInvoice,
  depositStillToReturn,
  incidents,
  departureInspection,
  returnInspection,
  inspectable,
  inspectionMode = "optional",
  onDownloadContract,
  onOpenPreparationSheet,
  onEditNotes,
  documentEmails,
  storeId,
}: {
  invoices: ReservationInvoiceDocument[];
  germanInvoicing: boolean;
  canGenerateInvoice: boolean;
  /** Germany: a later charge beside the booking's invoice; absent while there is none. */
  onSupplementInvoice?: () => void;
  generateInCounter: boolean;
  isGeneratingInvoice: boolean;
  onGenerateInvoice: () => void;
  /** What the customer gets back of it, as the whole page counts it. */
  depositStillToReturn: number;
  /** The problems reported on it, each with its report. */
  incidents: ReservationIncident[];
  departureInspection: InspectionSummary | null;
  returnInspection: InspectionSummary | null;
  /** Inspections are on and the reservation has lines that can be inspected. */
  inspectable: boolean;
  /** The store's setting: required or recommended reads beside the row's name. */
  inspectionMode?: "optional" | "recommended" | "required";
  onDownloadContract: () => void;
  onOpenPreparationSheet: () => void;
  onEditNotes: () => void;
  documentEmails: DocumentEmails;
  storeId?: string;
}) => {
  const t = useTranslations("dashboard.reservations");
  const tInspection = useTranslations("dashboard.settings.inspection");
  const tInvoices = useTranslations("dashboard.invoices");
  const tEmail = useTranslations("dashboard.reservations.documentEmail");
  const tPages = useTranslations("dashboard.aiAssistant.pages");
  const { reservation, readOnly, canWrite, format, shortcuts, figures } = useReservationPage();
  const router = useRouter();
  const cancelledIds = cancelledInvoiceIds(invoices);
  const payments: PaymentLike[] = reservation.payments ?? [];
  const hasDepositStatement =
    germanInvoicing &&
    payments.some(
      (payment) =>
        payment.status === "completed" &&
        (payment.type === "deposit" || payment.type === "deposit_capture"),
    );
  const [invoicesOpen, setInvoicesOpen] = useState(false);
  const [conversationOpen, setConversationOpen] = useState(false);
  // A finished inspection's report, handed to the customer to sign; the dialog
  // keeps its report while it closes.
  const [reportSigning, setReportSigning] = useState<{
    open: boolean;
    documentType: "departure_inspection" | "return_inspection";
  }>({ open: false, documentType: "departure_inspection" });
  const status: string = reservation.status;
  const writes = canWrite && !readOnly;
  const id: string = reservation.id;

  // Landing demos read no session: no conversation to look for.
  const { data: conversation } = useQuery({
    ...orpc.dashboard.aiAdvisor.getByReservation.queryOptions({ input: { reservationId: id } }),
    enabled: !readOnly,
  });

  const [allSentShown, setAllSentShown] = useState(false);
  const { data: emails, openSend } = documentEmails;
  const sendLabel = tEmail(emails?.canSend === false ? "share" : "sendByEmail");
  const sendChoice = (key: string): SplitActionChoice[] => {
    const document = emails?.documents.find((entry) => entry.key === key);
    return document && openSend
      ? [
          {
            id: `email-${document.name}`,
            label: tEmail(emails?.canSend === false ? "shareNamed" : "sendNamed", {
              document: tEmail(`types.${document.name}`),
            }),
            onSelect: () => openSend([key]),
          },
        ]
      : [];
  };

  const signedAt = reservation.signedAt ? new Date(reservation.signedAt) : null;
  const contractOutdated = reservation.contract.status === "outdated";
  // The contract's signed versions, each as it was signed; the one the main
  // button downloads is not repeated.
  const signedDocuments: SignedDocumentView[] = reservation.signedDocuments;
  const contractVersions: SplitActionChoice[] = signedDocuments
    .filter(
      (document) =>
        document.documentType === "contract" &&
        !(
          reservation.contract.status === "signed" &&
          document.version === reservation.contract.signedDocumentVersion
        ),
    )
    .map((document) => ({
      id: `contract-version-${document.version}`,
      label: t("contract.signedVersion", {
        version: document.version,
        date: format.dateTime(new Date(document.signedAt)),
      }),
      onSelect: () =>
        window.open(`/api/reservations/${id}/signed-documents/${document.id}`, "_blank"),
    }));
  const contractChoices: SplitActionChoice[] = [
    {
      id: "documents-download-contract",
      label: t("actions.downloadContract"),
      onSelect: onDownloadContract,
    },
    ...contractVersions,
  ];
  const contractSend = sendChoice(`contract:${id}`).at(0)?.onSelect;
  const depositSend = sendChoice(`deposit_statement:${id}`).at(0)?.onSelect;
  const downloadDepositStatement = () =>
    window.location.assign(`/api/reservations/${id}/deposit-statement`);
  // Signed before Louez kept signed PDFs: the download is not the copy signed.
  const withSignedCopy = (signed: string) =>
    reservation.contract.signedVersionMissing
      ? t("counter.documents.signedVersionMissing", { signed })
      : signed;
  const signatureMethod =
    typeof reservation.signatureMethod === "string" &&
    t.has(`contract.methods.${reservation.signatureMethod}`)
      ? t(`contract.methods.${reservation.signatureMethod}`)
      : null;

  const inspectionWords = (kind: "departure" | "return") => {
    const inspection = kind === "departure" ? departureInspection : returnInspection;
    if (inspection) {
      const state =
        inspection.status === "draft"
          ? t("counter.documents.inspectionStarted")
          : inspection.hasDamage
            ? t("counter.documents.inspectionDamage")
            : t("counter.documents.inspectionDone");
      return inspection.photoCount
        ? `${state}, ${t("counter.documents.inspectionPhotos", { count: inspection.photoCount })}`
        : state;
    }
    if (kind === "return" && status !== "ongoing" && status !== "completed")
      return t("counter.documents.inspectionNotDue");
    return t("counter.documents.inspectionNotDone");
  };
  const inspectionToStart =
    status === "confirmed" && !departureInspection
      ? "departure"
      : status === "ongoing" && !returnInspection
        ? "return"
        : null;
  const inspectionHref = (path: string) => `/dashboard/reservations/${id}/inspection/${path}`;
  // Shown while an inspection can still happen, or once one exists: never "not done"
  // on a booking that is over or called off.
  const showsInspection =
    inspectable &&
    (Boolean(departureInspection || returnInspection) ||
      status === "confirmed" ||
      status === "ongoing");
  const latestVersionOf = (type: SignedDocumentView["documentType"]) =>
    Math.max(
      0,
      ...signedDocuments
        .filter((document) => document.documentType === type)
        .map((document) => document.version),
    );
  // A finished inspection's PDF report, under the row's chevron.
  const reportChoices: SplitActionChoice[] = (
    [
      ["departure", departureInspection, tInspection("wizard.departureInspection")],
      ["return", returnInspection, tInspection("wizard.returnInspection")],
    ] as const
  ).flatMap(([kind, inspection, name]) => [
    ...(inspection && inspection.status !== "draft"
      ? [
          {
            id: `inspection-report-${kind}`,
            label: t("counter.documents.inspectionReport", { inspection: name }),
            onSelect: () => window.open(`/api/inspections/${inspection.id}/report`, "_blank"),
          },
          ...sendChoice(`${kind}_inspection:${inspection.id}`),
        ]
      : []),
    // Its earlier signed versions, each as it was signed; the current one is the report.
    ...signedDocuments
      .filter(
        (document) =>
          document.documentType === `${kind}_inspection` &&
          !(
            inspection?.status === "signed" &&
            document.version === latestVersionOf(`${kind}_inspection`)
          ),
      )
      .map((document) => ({
        id: `inspection-version-${kind}-${document.version}`,
        label: t("counter.documents.signedReport", {
          inspection: name,
          version: document.version,
          date: format.dateTime(new Date(document.signedAt)),
        }),
        onSelect: () =>
          window.open(`/api/reservations/${id}/signed-documents/${document.id}`, "_blank"),
      })),
    ...(inspection?.status === "completed" && writes
      ? [
          {
            id: `inspection-sign-${kind}`,
            label: t("counter.documents.signReport", { inspection: name }),
            onSelect: () => setReportSigning({ open: true, documentType: `${kind}_inspection` }),
          },
        ]
      : []),
  ]);

  const startsInspection = inspectionToStart !== null && writes;
  // The row's main action: a draft to resume (when the member may write), the
  // comparison once both are finished, else the one inspection there is (prod).
  const isRecorded = (inspection: InspectionSummary | null) =>
    Boolean(inspection && inspection.status !== "draft");
  const draftKind =
    writes && returnInspection?.status === "draft"
      ? ("return" as const)
      : writes && departureInspection?.status === "draft"
        ? ("departure" as const)
        : null;
  const inspectionMain =
    draftKind ??
    (isRecorded(departureInspection) && isRecorded(returnInspection)
      ? ("compare" as const)
      : returnInspection
        ? ("return" as const)
        : ("departure" as const));
  const inspectionMainIsDraft = draftKind !== null;
  const inspectionMainLabel = inspectionMainIsDraft
    ? t("counter.action.resume")
    : inspectionMain === "compare"
      ? t("counter.documents.compare")
      : t("counter.action.view");
  // The report of the last finished inspection goes to the customer.
  const lastInspection = isRecorded(returnInspection)
    ? `return_inspection:${returnInspection?.id}`
    : `departure_inspection:${departureInspection?.id}`;
  const inspectionSend = sendChoice(lastInspection).at(0)?.onSelect;
  const recordedInspection = isRecorded(returnInspection) ? "return" : "departure";
  const inspectionPrint = {
    key: lastInspection,
    href: `/api/inspections/${lastInspection.split(":")[1]}/report`,
  };
  // Each inspection there is, to open on its own, when it is not the main action.
  const viewChoices: SplitActionChoice[] = (
    [
      ["departure", departureInspection, tInspection("wizard.departureInspection")],
      ["return", returnInspection, tInspection("wizard.returnInspection")],
    ] as const
  ).flatMap(([kind, inspection, name]) =>
    inspection && !(inspectionMain === kind && !startsInspection)
      ? [
          {
            id: `inspection-view-${kind}`,
            label: name,
            onSelect: () => router.push(inspectionHref(kind)),
          },
        ]
      : [],
  );

  const tulipContractId =
    typeof reservation.tulipContractId === "string" && reservation.tulipContractId.trim()
      ? reservation.tulipContractId.trim()
      : null;

  const internalNotes: string = reservation.internalNotes?.trim() ?? "";

  return (
    <ReadingSection
      id="documents"
      title={t("counter.documents.title")}
      action={
        openSend ? (
          <Button {...rowButton("documents-send")} onClick={() => openSend()}>
            {emails?.canSend === false ? <Share2 data-slot="icon" /> : <Mail data-slot="icon" />}
            {emails?.canSend === false ? sendLabel : tEmail("title")}
          </Button>
        ) : null
      }
    >
      <ul className="@container/docs flex flex-col">
        <DocRow
          icon={<FileSignature />}
          label={t("contract.title")}
          detail={
            contractOutdated
              ? t("contract.outdatedBadge")
              : signedAt
                ? withSignedCopy(
                    signatureMethod
                      ? t("counter.documents.signedWith", {
                          date: format.dateTime(signedAt),
                          method: signatureMethod,
                        })
                      : t("counter.documents.signed", { date: format.dateTime(signedAt) }),
                  )
                : t("contract.unsignedBadge")
          }
          action={
            <DocumentActions
              dataAttr={contractSend ? "documents-send-contract" : "documents-download-contract"}
              name={t("contract.title")}
              onMain={contractSend ?? onDownloadContract}
              print={{ key: `contract:${id}`, href: `/api/reservations/${id}/contract` }}
              more={contractSend ? contractChoices : contractVersions}
              disabled={readOnly}
            >
              {contractSend ? (
                sendLabel
              ) : (
                <>
                  {t("contract.download")}
                  <Kbd className="pointer-coarse:hidden">{shortcuts.contract}</Kbd>
                </>
              )}
            </DocumentActions>
          }
        />

        <DocRow
          icon={<ReceiptText />}
          label={t(
            germanInvoicing ? "counter.documents.germanInvoices" : "counter.documents.invoices",
            { count: invoices.length },
          )}
          detail={
            // The one invoice is right below. A German booking's documents add up
            // (corrections, later charges): the count says it.
            invoices.length === 1 || (germanInvoicing && invoices.length > 1)
              ? undefined
              : invoices.length > 0
                ? invoices
                    .map(
                      (invoice) =>
                        `${invoice.number} · ${format.money(
                          Number(invoice.totalInclTax) *
                            (germanInvoicing && invoice.type === "credit_note" ? -1 : 1),
                        )}`,
                    )
                    .join(" — ")
                : canGenerateInvoice && !germanInvoicing
                  ? t("counter.documents.paidNothingInvoiced", {
                      amount: format.money(figures.rentalPaid),
                    })
                  : t("invoiceDocuments.empty")
          }
          action={
            // Generate and the existing documents side by side: generating never hides them.
            (canGenerateInvoice && !generateInCounter) ||
            onSupplementInvoice ||
            invoices.length > 1 ? (
              <span className="flex flex-wrap justify-end gap-s">
                {canGenerateInvoice && !generateInCounter ? (
                  <Button
                    {...rowButton("invoice-generate")}
                    disabled={!writes}
                    isPending={isGeneratingInvoice}
                    onClick={onGenerateInvoice}
                  >
                    {t("counter.action.generate")}
                  </Button>
                ) : null}
                {onSupplementInvoice ? (
                  <Button
                    {...rowButton("invoice-supplement")}
                    disabled={!writes}
                    onClick={onSupplementInvoice}
                  >
                    {tInvoices("supplement.action")}
                  </Button>
                ) : null}
                {invoices.length > 1 ? (
                  <Button
                    {...rowButton("invoices-toggle")}
                    aria-expanded={invoicesOpen}
                    onClick={() => setInvoicesOpen((open) => !open)}
                  >
                    {t(invoicesOpen ? "counter.documents.hide" : "counter.documents.show")}
                    {invoicesOpen ? (
                      <ChevronUp data-slot="icon" />
                    ) : (
                      <ChevronDown data-slot="icon" />
                    )}
                  </Button>
                ) : null}
              </span>
            ) : null
          }
        >
          {invoices.length > 0 ? (
            <Collapsible
              open={invoicesOpen || invoices.length === 1}
              onOpenChange={setInvoicesOpen}
            >
              {/* The panel clips: the buttons' edges need their hairline of room. */}
              <CollapsiblePanel className="-mx-px px-px">
                <ul className="mt-m ms-[calc(1rem+var(--space-m))] flex flex-col pb-px">
                  {invoices.map((invoice) => (
                    <InvoiceDocumentRow
                      key={invoice.id}
                      reservationId={id}
                      invoice={invoice}
                      readOnly={readOnly}
                      canRecheck={writes}
                      german={germanInvoicing}
                      isCancelled={cancelledIds.has(invoice.id)}
                      onSend={sendChoice(`invoice:${invoice.id}`).at(0)?.onSelect}
                      sendLabel={sendLabel}
                    />
                  ))}
                </ul>
              </CollapsiblePanel>
            </Collapsible>
          ) : null}
        </DocRow>

        {hasDepositStatement ? (
          <DocRow
            icon={<PiggyBank />}
            label={tInvoices("deposit.title")}
            detail={
              depositStillToReturn > 0
                ? tInvoices("deposit.open", { amount: format.money(depositStillToReturn) })
                : tInvoices("deposit.settled")
            }
            action={
              <DocumentActions
                dataAttr={depositSend ? "deposit-send" : "deposit-statement"}
                name={tInvoices("deposit.title")}
                onMain={depositSend ?? downloadDepositStatement}
                print={{
                  key: `deposit_statement:${id}`,
                  href: `/api/reservations/${id}/deposit-statement`,
                }}
                more={
                  depositSend
                    ? [
                        {
                          id: "deposit-statement",
                          label: t("invoiceDocuments.download"),
                          onSelect: downloadDepositStatement,
                        },
                      ]
                    : []
                }
                disabled={readOnly}
              >
                {depositSend ? sendLabel : t("invoiceDocuments.download")}
              </DocumentActions>
            }
          />
        ) : null}

        {incidents.map((incident) => (
          <DocRow
            key={incident.id}
            icon={<TriangleAlert />}
            label={tEmail("types.incident_report")}
            detail={incident.itemName}
            action={
              <IncidentReportActions
                incident={incident}
                documentEmails={documentEmails}
                disabled={readOnly}
              />
            }
          />
        ))}

        {showsInspection ? (
          <DocRow
            icon={<ClipboardCheck />}
            label={
              inspectionMode === "optional" ? (
                t("counter.documents.inspection")
              ) : (
                <span className="inline-flex flex-wrap items-center gap-s">
                  {t("counter.documents.inspection")}
                  <Badge variant="tertiary" size="xs">
                    {inspectionMode === "required"
                      ? tInspection("modeRequired")
                      : tInspection("modeRecommended")}
                  </Badge>
                </span>
              )
            }
            detail={t("counter.documents.inspectionDetail", {
              departure: inspectionWords("departure"),
              return: inspectionWords("return"),
            })}
            action={
              startsInspection && inspectionToStart ? (
                // Start the one due, above the buttons of the one recorded (the
                // departure, during the rental).
                <span className="flex flex-col items-end gap-s">
                  <Button
                    {...rowButton("inspection-start")}
                    onClick={() => router.push(inspectionHref(inspectionToStart))}
                  >
                    {t("counter.action.start")}
                  </Button>
                  {isRecorded(departureInspection) || isRecorded(returnInspection) ? (
                    <DocumentActions
                      dataAttr={inspectionSend ? "inspection-send" : "inspection-view"}
                      name={t("counter.documents.inspection")}
                      onMain={
                        inspectionSend ?? (() => router.push(inspectionHref(recordedInspection)))
                      }
                      print={inspectionPrint}
                      more={[...viewChoices, ...reportChoices]}
                    >
                      {inspectionSend ? sendLabel : t("counter.action.view")}
                    </DocumentActions>
                  ) : null}
                </span>
              ) : inspectionSend && !inspectionMainIsDraft ? (
                <DocumentActions
                  dataAttr="inspection-send"
                  name={t("counter.documents.inspection")}
                  onMain={inspectionSend}
                  print={inspectionPrint}
                  more={[
                    {
                      id: `inspection-${inspectionMain}`,
                      label: inspectionMainLabel,
                      onSelect: () => router.push(inspectionHref(inspectionMain)),
                    },
                    ...viewChoices,
                    ...reportChoices,
                  ]}
                >
                  {sendLabel}
                </DocumentActions>
              ) : departureInspection || returnInspection ? (
                // Resume a draft, compare (both finished) or view; the others and the
                // reports under the chevron.
                <SplitAction
                  dataAttr={
                    inspectionMain === "compare"
                      ? "inspection-compare"
                      : inspectionMainIsDraft
                        ? "inspection-resume"
                        : "inspection-view"
                  }
                  variant="outline"
                  size="sm"
                  onMain={() => router.push(inspectionHref(inspectionMain))}
                  more={readOnly ? [] : [...viewChoices, ...reportChoices]}
                  moreLabel={t("counter.primary.moreFor", { action: inspectionMainLabel })}
                >
                  {inspectionMainLabel}
                </SplitAction>
              ) : null
            }
          />
        ) : null}

        <DocRow
          icon={<Printer />}
          label={t("preparationSheet.title")}
          detail={t("counter.documents.preparationSheetDetail")}
          action={
            <Button
              {...rowButton("documents-print-preparation-sheet")}
              disabled={readOnly}
              onClick={onOpenPreparationSheet}
              render={
                readOnly ? undefined : (
                  <a
                    href={`/dashboard/reservations/${id}/preparation-sheet`}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                )
              }
            >
              {t("preparationSheet.print")}
            </Button>
          }
        />

        <DocRow
          icon={<NotebookPen />}
          label={t("notes.title")}
          detail={
            internalNotes ? (
              <span className="whitespace-pre-wrap">{internalNotes}</span>
            ) : (
              t("notes.description")
            )
          }
          action={
            <IconAction
              label={t("counter.documents.editNotes")}
              dataAttr="notes-edit"
              disabled={!writes}
              onClick={onEditNotes}
            >
              <Pencil />
            </IconAction>
          }
        />

        {tulipContractId ? (
          <DocRow
            icon={<Shield />}
            label={t("tulipContractCardTitle")}
            detail={<span className="font-data break-all">{tulipContractId}</span>}
            action={
              <Button
                {...rowButton("tulip-contract")}
                render={
                  <a
                    href={`https://app.mycolibri.io/fr/contrat/${encodeURIComponent(tulipContractId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                {t("counter.action.view")}
                <ExternalLink data-slot="icon" />
              </Button>
            }
          />
        ) : null}

        {conversation ? (
          <DocRow
            icon={conversation.channel === "phone" ? <Phone /> : <MessagesSquare />}
            label={
              conversation.channel === "phone" ? tPages("voice.title") : tPages("advisor.title")
            }
            detail={conversation.validatedAt ? t("advisor.validated") : undefined}
            action={
              <Button
                {...rowButton("advisor-conversation")}
                onClick={() => setConversationOpen(true)}
              >
                {t("counter.action.read")}
              </Button>
            }
          >
            <AdvisorConversationSheet
              conversationId={conversationOpen ? conversation.id : null}
              onOpenChange={setConversationOpen}
              showReservationLink={false}
            />
          </DocRow>
        ) : null}
        {emails && (emails.isWaiting || emails.sent.length > 0) ? (
          <DocRow
            icon={<Mail />}
            label={tEmail("history")}
            action={
              emails.sent.length > SENT_SHOWN ? (
                <Button
                  {...rowButton("documents-sent-toggle")}
                  aria-expanded={allSentShown}
                  onClick={() => setAllSentShown((shown) => !shown)}
                >
                  {t(allSentShown ? "counter.documents.hide" : "counter.documents.show")}
                  {allSentShown ? <ChevronUp data-slot="icon" /> : <ChevronDown data-slot="icon" />}
                </Button>
              ) : null
            }
          >
            <SentDocumentsList
              className="ms-[calc(1rem+var(--space-m))]"
              waitingFor={emails.isWaiting ? emails.to : undefined}
              sent={emails.sent.slice(0, allSentShown ? undefined : SENT_SHOWN)}
              formatDate={format.dateTime}
              onResend={openSend}
            />
          </DocRow>
        ) : null}
      </ul>
      {writes ? (
        <SigningLinkDialog
          open={reportSigning.open}
          onOpenChange={(open) => setReportSigning((current) => ({ ...current, open }))}
          reservationId={id}
          documentType={reportSigning.documentType}
          onSigned={() => router.refresh()}
        />
      ) : null}
      {/* Credited to a partner: only for a store that has some. */}
      {!readOnly && storeId ? (
        <div
          className={cn(
            "mt-l empty:hidden",
            // The card it carries, laid flat on the section.
            "*:data-[slot=card]:bg-transparent! *:data-[slot=card]:shadow-none! *:data-[slot=card]:corner-zero! *:data-[slot=card]:[--card-padding:0px]",
          )}
        >
          <ReservationPartnerCard storeId={storeId} reservationId={id} />
        </div>
      ) : null}
    </ReadingSection>
  );
};
