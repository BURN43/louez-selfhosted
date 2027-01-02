"use client";

import { type ReactNode, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, MailIcon, MessageCircleIcon, PhoneIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  SERVICE_REQUEST_NOTE_MAX,
  SERVICE_REQUEST_STATUSES,
  type ServiceRequest,
} from "@louez/api/contracts/service-requests";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  Button,
  Textarea,
} from "@louez/ui";
import { Field, FieldControl, FieldLabel } from "@louez/ui/components/field";
import {
  PageHeader,
  PageHeaderBack,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@louez/ui/components/page-header";
import { SegmentedControl, SegmentedControlItem } from "@louez/ui/components/segmented-control";

import { orpc } from "@/lib/orpc/react";

import { useServicesWrite } from "../../use-services-write";
import { useRequestDates } from "../use-request-dates";
import { toInternationalNumber } from "./util.whatsapp-number";

const LIST_HREF = "/dashboard/services/requests";

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-xs sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-l">
    <dt className="text-body-m text-muted-foreground">{label}</dt>
    <dd className="min-w-0 text-body-m [overflow-wrap:anywhere]">{children}</dd>
  </div>
);

interface RequestViewProps {
  initial: ServiceRequest;
  timezone: string;
  country?: string;
}

/** One request: what is wanted, with its photos, and the ways to answer. */
export const RequestView = ({ initial, timezone, country }: RequestViewProps) => {
  const t = useTranslations("dashboard.serviceRequests");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { receivedAt, wishedFor } = useRequestDates(timezone);
  const { data: request = initial } = useQuery(
    orpc.dashboard.serviceRequests.get.queryOptions({
      input: { id: initial.id },
      initialData: initial,
    }),
  );
  const [note, setNote] = useState(initial.note ?? "");
  const [isDeleting, setIsDeleting] = useState(false);
  const setStatus = useMutation(
    useServicesWrite(orpc.dashboard.serviceRequests.setStatus.mutationOptions()),
  );
  const saveNote = useMutation(
    useServicesWrite(orpc.dashboard.serviceRequests.setNote.mutationOptions()),
  );
  // Its page is left first: reading a deleted request again would only fail.
  const { onSuccess: _, ...removal } = useServicesWrite(
    orpc.dashboard.serviceRequests.delete.mutationOptions(),
  );
  const remove = useMutation({ ...removal, onSuccess: () => router.replace(LIST_HREF) });

  const whatsapp = request.phone ? toInternationalNumber(request.phone, country) : null;
  const subject = `${t("request")} ${request.number}`;
  const place = [request.street, `${request.postalCode} ${request.city}`]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="mx-auto max-w-4xl space-y-xl">
      <PageHeaderBack render={<Link href={LIST_HREF} />} className="min-h-11">
        <ArrowLeftIcon className="size-4" />
        {t("title")}
      </PageHeaderBack>
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{request.name}</PageHeaderTitle>
          <PageHeaderDescription>
            {[
              request.number,
              receivedAt(request),
              ...(request.services.length > 0 ? [] : [t("contactMessage")]),
            ].join(" · ")}
          </PageHeaderDescription>
        </PageHeaderContent>
      </PageHeader>

      <div className="flex flex-wrap gap-m *:max-sm:h-12 *:max-sm:flex-1">
        {request.phone ? (
          <Button render={<a href={`tel:${request.phone}`} />}>
            <PhoneIcon data-slot="icon" />
            {t("call")}
          </Button>
        ) : null}
        {whatsapp ? (
          <Button
            variant="outline"
            render={
              <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" />
            }
          >
            <MessageCircleIcon data-slot="icon" />
            WhatsApp
          </Button>
        ) : null}
        {request.email ? (
          <Button
            variant={request.phone ? "outline" : "default"}
            render={<a href={`mailto:${request.email}?subject=${encodeURIComponent(subject)}`} />}
          >
            <MailIcon data-slot="icon" />
            {t("email")}
          </Button>
        ) : null}
      </div>

      <SegmentedControl
        aria-label={t("status")}
        value={request.status}
        disabled={setStatus.isPending}
        onValueChange={(status) => setStatus.mutate({ id: request.id, status })}
        className="max-sm:grid max-sm:w-full"
      >
        {SERVICE_REQUEST_STATUSES.map((status) => (
          <SegmentedControlItem key={status} value={status} className="max-sm:min-h-11">
            {t(`statuses.${status}`)}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>

      <section className="space-y-xl corner-l edge-s bg-card p-xl">
        <p className="text-body-l whitespace-pre-line [overflow-wrap:anywhere]">
          {request.message}
        </p>
        {request.photoCount > 0 ? (
          <ul className="grid grid-cols-3 gap-m sm:grid-cols-4">
            {Array.from({ length: request.photoCount }, (_photo, index) => {
              const src = `/api/service-requests/${request.id}/photos/${index}`;
              return (
                <li key={src}>
                  <a
                    href={src}
                    target="_blank"
                    rel="noopener"
                    className="block aspect-square overflow-hidden corner-m edge-s"
                  >
                    <img
                      src={src}
                      alt={t("photo", { index: index + 1 })}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </a>
                </li>
              );
            })}
          </ul>
        ) : null}
        <dl className="space-y-m edge-t-s pt-xl">
          {request.services.length > 0 ? (
            <>
              <Fact label={t("services")}>{request.services.join(", ")}</Fact>
              <Fact label={t("when")}>{wishedFor(request)}</Fact>
              <Fact label={t("place")}>{place}</Fact>
            </>
          ) : null}
          {request.phone ? <Fact label={t("phone")}>{request.phone}</Fact> : null}
          {request.email ? <Fact label={t("email")}>{request.email}</Fact> : null}
        </dl>
      </section>

      <form
        className="space-y-m corner-l edge-s bg-card p-xl"
        onSubmit={(event) => {
          event.preventDefault();
          saveNote.mutate({ id: request.id, note });
        }}
      >
        <Field>
          <FieldLabel>{t("note")}</FieldLabel>
          <FieldControl
            render={
              <Textarea
                rows={4}
                value={note}
                maxLength={SERVICE_REQUEST_NOTE_MAX}
                placeholder={t("notePlaceholder")}
                onChange={(event) => setNote(event.target.value)}
              />
            }
          />
        </Field>
        <Button
          type="submit"
          variant="outline"
          className="max-sm:h-11"
          isPending={saveNote.isPending}
          disabled={note.trim() === (request.note ?? "")}
        >
          {tCommon("save")}
        </Button>
      </form>

      <Button
        variant="ghost"
        className="text-destructive max-sm:h-11"
        onClick={() => setIsDeleting(true)}
      >
        <Trash2Icon data-slot="icon" />
        {t("delete")}
      </Button>
      <AlertDialog open={isDeleting} onOpenChange={setIsDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogIcon tone="destructive">
              <Trash2Icon />
            </AlertDialogIcon>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter variant="stacked">
            <AlertDialogClose render={<Button type="button" variant="ghost" size="lg" />}>
              {tCommon("cancel")}
            </AlertDialogClose>
            <Button
              type="button"
              variant="destructive"
              size="xl"
              isPending={remove.isPending}
              onClick={() => remove.mutate({ id: request.id })}
            >
              {tCommon("delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
