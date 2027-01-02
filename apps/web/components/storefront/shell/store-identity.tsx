import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import { isRunByOwner } from "@louez/api/contracts/company-fields";
import {
  companyAddressLine,
  companyNameLine,
  type CompanyIdentity,
} from "@louez/api/services/company-identity";
import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@louez/ui/components/description-list";

interface StoreIdentityProps {
  store: { name: string; address: string | null; email: string | null; phone: string | null };
  /** The company, as a store in Germany filled it in. */
  identity: CompanyIdentity | null;
  /** What a page adds below. */
  children?: ReactNode;
}

/** Who runs the store and how to reach them: the legal notice and the privacy page open with it. */
export const StoreIdentity = ({ store, identity, children }: StoreIdentityProps) => {
  const t = useTranslations("storefront.legal");
  const address = (identity && companyAddressLine(identity)) ?? store.address;

  return (
    <DescriptionList layout="stacked">
      <DescriptionItem>
        <DescriptionTerm>{t("legalNotice.companyName")}</DescriptionTerm>
        <DescriptionDetails>{identity ? companyNameLine(identity) : store.name}</DescriptionDetails>
      </DescriptionItem>
      {identity?.ownerName ? (
        <DescriptionItem>
          <DescriptionTerm>
            {isRunByOwner(identity.legalForm)
              ? t("legalNotice.owner")
              : t("legalNotice.representedBy")}
          </DescriptionTerm>
          <DescriptionDetails>{identity.ownerName}</DescriptionDetails>
        </DescriptionItem>
      ) : null}
      {address ? (
        <DescriptionItem>
          <DescriptionTerm>{t("legalNotice.headquarters")}</DescriptionTerm>
          <DescriptionDetails className="whitespace-pre-line">{address}</DescriptionDetails>
        </DescriptionItem>
      ) : null}
      {store.email ? (
        <DescriptionItem>
          <DescriptionTerm>{t("legalNotice.email")}</DescriptionTerm>
          <DescriptionDetails>
            <a
              href={`mailto:${store.email}`}
              className="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              {store.email}
            </a>
          </DescriptionDetails>
        </DescriptionItem>
      ) : null}
      {store.phone ? (
        <DescriptionItem>
          <DescriptionTerm>{t("legalNotice.phone")}</DescriptionTerm>
          <DescriptionDetails>
            <a
              href={`tel:${store.phone}`}
              className="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              {store.phone}
            </a>
          </DescriptionDetails>
        </DescriptionItem>
      ) : null}
      {children}
    </DescriptionList>
  );
};
