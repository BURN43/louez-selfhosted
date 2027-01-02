import { Fragment } from "react";

import { Link } from "@react-email/components";

import { getCurrencyFormatter, getEmailTranslations, type EmailLocale } from "../i18n";
import {
  Callout,
  CtaButton,
  EmailText,
  ItemsTable,
  ReservationPeriod,
  emailTheme,
  getReservationEmailPlaces,
  getReservationEmailTotals,
  type EmailItem,
  type ReservationEmailAmounts,
  type ReservationEmailPlacesSource,
} from "./components";

// The blocks several customer e-mails share (see `customerEmail`).

interface BookingBlockProps extends ReservationEmailAmounts, ReservationEmailPlacesSource {
  storeName: string;
  storeAddress?: string | null;
  storeTimezone?: string | null;
  storeCountry?: string | null;
  startDate: Date;
  endDate: Date;
  items: EmailItem[];
  locale: EmailLocale;
  currency: string;
}

/** When, where, what and for how much. */
export const BookingBlock = ({
  storeName,
  storeAddress,
  storeTimezone,
  storeCountry,
  startDate,
  endDate,
  items,
  locale,
  currency,
  ...reservation
}: BookingBlockProps) => {
  const tc = getEmailTranslations(locale).common;
  return (
    <>
      <ReservationPeriod
        startDate={startDate}
        endDate={endDate}
        locale={locale}
        storeTimezone={storeTimezone}
        storeCountry={storeCountry}
        places={getReservationEmailPlaces(reservation, {
          name: storeName,
          address: storeAddress ?? null,
        })}
      />
      <ItemsTable
        items={items}
        totals={getReservationEmailTotals(reservation, tc, locale)}
        formatCurrency={getCurrencyFormatter(locale, currency)}
        quantityLabel={tc.quantity}
      />
    </>
  );
};

interface ContractBlockProps {
  href: string;
  text: string;
  label: string;
}

/** The contract to sign online, apart from the main button. */
export const ContractBlock = ({ href, text, label }: ContractBlockProps) => (
  <Callout>
    <EmailText style={{ margin: "0" }}>{text}</EmailText>
    <CtaButton href={href} label={label} variant="outline" compact />
  </Callout>
);

/** A quiet link to the store's site. */
export const ShopBlock = ({ href, label }: { href: string; label: string }) => (
  <EmailText>
    <Link href={href} style={quietLink}>
      {label}
    </Link>
  </EmailText>
);

/** Products one below the other, each with how many. */
export const NamedItems = ({
  items,
}: {
  items: Array<{ name: string; quantity: number; units?: string[] }>;
}) =>
  items.map(({ name, quantity, units }, index) => (
    <Fragment key={index}>
      {index > 0 && <br />}
      {name}
      {quantity > 1 ? ` × ${quantity}` : ""}
      {units && units.length > 0 ? ` (${units.join(", ")})` : ""}
    </Fragment>
  ));

export const quietLink = { color: emailTheme.colors.muted, textDecoration: "underline" };
