import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button, Input } from "@louez/ui";
import {
  PageHeader,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@louez/ui/components/page-header";
import { toStoreDate } from "@louez/utils";

import { LIST_CONTROL } from "@/components/dashboard/shared/list-toolbar";
import { getCurrentStore } from "@/lib/store-context";

import { getUnitList } from "./queries";
import { UnitList } from "./unit-list";

// Reads the session and the active store: request-bound, like every dashboard page.
export const instant = false;

interface UnitsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const first = (value: string | string[] | undefined): string =>
  ((Array.isArray(value) ? value[0] : value) ?? "").trim().slice(0, 100);

export const generateMetadata = async () => ({
  title: (await getTranslations("assets"))("unitsTitle"),
});

/** Every unit of the store: found by number, plate or shelf, and its label to print. */
const UnitsPage = async ({ searchParams }: UnitsPageProps) => {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");

  const params = await searchParams;
  const search = first(params.q);
  const productId = first(params.product);
  const due = first(params.due) === "1";
  const timezone = store.settings?.timezone;
  const [t, tForm, units] = await Promise.all([
    getTranslations("assets"),
    getTranslations("dashboard.products.form"),
    getUnitList({ id: store.id, timezone }, { search, productId, due }),
  ]);
  const filtered = Boolean(search || productId || due);

  return (
    <div className="space-y-xl">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{t("unitsTitle")}</PageHeaderTitle>
          <PageHeaderDescription>{t("unitsDescription")}</PageHeaderDescription>
        </PageHeaderContent>
      </PageHeader>
      <form className="flex flex-wrap items-center gap-m" role="search">
        {productId ? <input type="hidden" name="product" value={productId} /> : null}
        {due ? <input type="hidden" name="due" value="1" /> : null}
        <Input
          key={search}
          type="search"
          name="q"
          defaultValue={search}
          aria-label={t("search")}
          placeholder={t("search")}
          className="min-w-0 flex-1 max-sm:basis-[calc(100%-4.5rem)] sm:max-w-sm"
        />
        <Button type="submit" variant="outline" size="icon" className="size-11 sm:size-9">
          <Search className="size-4" />
          <span className="sr-only">{t("search")}</span>
        </Button>
        {filtered ? (
          <Button
            variant="ghost"
            className={LIST_CONTROL}
            render={<Link href="/dashboard/products/units" />}
          >
            {t("showAll")}
          </Button>
        ) : (
          <Button
            variant="outline"
            className={LIST_CONTROL}
            render={<Link href="/dashboard/products/units?due=1" />}
          >
            {t("showDue")}
          </Button>
        )}
      </form>
      {units.length > 0 ? (
        <UnitList units={units} today={toStoreDate(new Date(), timezone)} />
      ) : (
        <div className="mx-auto flex max-w-md flex-col items-center gap-l py-xxl text-center">
          <p className="text-body-l text-pretty">
            {search || due
              ? t("noMatch")
              : t("noUnits", { tab: tForm("stock"), label: t("stock.numbersLabel") })}
          </p>
          {search || due ? null : (
            <Button
              size="lg"
              render={
                <Link
                  href={
                    productId ? `/dashboard/products/${productId}?tab=stock` : "/dashboard/products"
                  }
                />
              }
            >
              {t("noUnitsAction")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default UnitsPage;
