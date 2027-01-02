import type { EmailCustomContent } from "@louez/types";

import type { EmailLocale } from "../i18n";
import { customerEmail, type EmailStoreProps } from "./customer-email";

interface RequestRejectedEmailProps extends EmailStoreProps {
  customerFirstName: string;
  reservationNumber: string;
  reason?: string | null;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
}

export function RequestRejectedEmail({
  customerFirstName,
  reservationNumber,
  reason,
  customContent,
  locale = "fr",
  ...store
}: RequestRejectedEmailProps) {
  return customerEmail({
    ...store,
    template: "customer_request_rejected",
    locale,
    customContent,
    status: "rejected",
    values: { name: customerFirstName, number: reservationNumber, storeName: store.storeName },
    blocks: {},
    note: reason,
  });
}

export default RequestRejectedEmail;
