import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button, Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@louez/ui";

import { getUnit } from "@/app/(dashboard)/dashboard/products/units/queries";
import { getCurrentStore } from "@/lib/store-context";
import { createLoginUrl } from "@/lib/utils/util.url";

import { env } from "@/env";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getTranslations("assets"))("publicTitle"),
  robots: { index: false, follow: false },
});

/**
 * The address in a label's QR code. The store's team lands on the unit; anyone
 * else reads the same words whether the unit exists or not, and nothing of it.
 */
const UnitLinkPage = async ({ params }: { params: Promise<{ unitId: string }> }) => {
  const [store, { unitId }] = await Promise.all([getCurrentStore(), params]);
  if (store && (await getUnit(store.id, unitId))) {
    redirect(`/dashboard/products/units/${unitId}`);
  }

  const t = await getTranslations("assets");
  return (
    <Card>
      <CardHeader className="space-y-m p-xxl sm:p-xxl">
        <CardTitle className="text-body-xl">{t("publicTitle")}</CardTitle>
        <CardDescription>{t("publicText")}</CardDescription>
      </CardHeader>
      <CardFooter className="p-xxl pt-zero sm:p-xxl sm:pt-zero">
        <Button
          variant="outline"
          className="h-11 w-full"
          render={
            <Link
              href={createLoginUrl(`/u/${encodeURIComponent(unitId)}`, env.NEXT_PUBLIC_APP_URL)}
            />
          }
        >
          {t("publicLogin")}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default UnitLinkPage;
