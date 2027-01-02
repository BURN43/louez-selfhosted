import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Alert, AlertAction, AlertDescription, AlertTitle, Button } from "@louez/ui";
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@louez/ui/components/page-header";

import { HomeEmptyState } from "@/components/dashboard/home/home-empty-state";
import { Pagination } from "@/components/ui/pagination";
import { getGermanNumbering } from "@/lib/invoicing/german-numbering";
import { isGermanStore } from "@/lib/invoicing/german-store";
import { getCurrentStore, hasPermission } from "@/lib/store-context";

import { InvoiceNumberingDialog } from "./invoice-numbering-dialog";
import { InvoicesTable } from "./invoices-table";
import { getInvoicesPage, getSellerProblems, INVOICES_PAGE_SIZE } from "./queries";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/** The invoices a German store issued, what they still miss, and their numbers. */
const InvoicesPage = async ({ searchParams }: { searchParams: Promise<{ page?: string }> }) => {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");
  // Elsewhere an invoice comes with its payment, and is read in its booking.
  if (!(await isGermanStore(store.id, store.settings))) redirect("/dashboard/reservations");

  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "1", 10) || 1);
  const [t, list, problems, numbering] = await Promise.all([
    getTranslations("dashboard.invoices"),
    getInvoicesPage(store.id, page),
    getSellerProblems(store.id),
    getGermanNumbering(store.id),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-xxl">
      <PageHeader>
        <PageHeaderContent className="max-sm:basis-full">
          <PageHeaderTitle>{t("title")}</PageHeaderTitle>
          <PageHeaderDescription>{t("description")}</PageHeaderDescription>
        </PageHeaderContent>
        <PageHeaderActions>
          {hasPermission(store.role, "manage_settings") ? (
            <Button variant="outline" render={<Link href="/dashboard/settings/export" />}>
              {t("export")}
            </Button>
          ) : null}
          {hasPermission(store.role, "write") ? (
            <InvoiceNumberingDialog key={JSON.stringify(numbering)} numbering={numbering} />
          ) : null}
        </PageHeaderActions>
      </PageHeader>

      {problems.length > 0 ? (
        <Alert variant="warning">
          <AlertTitle>{t("missing.title")}</AlertTitle>
          <AlertDescription>
            <ul className="list-disc ps-l">
              {problems.map((problem) => (
                <li key={problem}>{t(`problems.${problem}`)}</li>
              ))}
            </ul>
          </AlertDescription>
          <AlertAction>
            <Button variant="outline" render={<Link href="/dashboard/settings/company" />}>
              {t("missing.openCompany")}
            </Button>
          </AlertAction>
        </Alert>
      ) : null}

      {list.totalCount === 0 ? (
        <HomeEmptyState
          illustration="invoices"
          title={t("empty.title")}
          description={t("empty.description")}
          action={
            <Button variant="outline" render={<Link href="/dashboard/reservations" />}>
              {t("empty.action")}
            </Button>
          }
        />
      ) : (
        <>
          <InvoicesTable invoices={list.invoices} />
          {list.pageCount > 1 ? (
            <Pagination
              page={list.page}
              pageSize={INVOICES_PAGE_SIZE}
              totalCount={list.totalCount}
              pageHref={{ pathname: "/dashboard/invoices" }}
            />
          ) : null}
        </>
      )}
    </div>
  );
};

export default InvoicesPage;
