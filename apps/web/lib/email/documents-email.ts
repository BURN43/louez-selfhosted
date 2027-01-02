import { render } from "@react-email/render";

import type {
  CustomerNotificationSettings,
  EmailSettings,
  SentReservationDocument,
} from "@louez/types";

import { storeEmailContent } from "@/lib/notifications/util.customer-email-content";

import type { EmailLocale } from "./i18n";
import { resolveEmailLogo } from "./logo";
import { emailColorOf, emailDesignOf, emailLogoOf } from "./look";
import { customerEmailSubject } from "./templates/customer-email";
import { ReservationDocumentsEmail } from "./templates/reservation-documents";

interface DocumentsEmail {
  store: {
    name: string;
    logoUrl: string | null;
    darkLogoUrl: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    theme: { mode?: "light" | "dark"; primaryColor?: string } | null;
    emailSettings: EmailSettings | null;
    customerNotificationSettings: CustomerNotificationSettings | null;
  };
  customer: { firstName: string };
  reservation: { number: string };
  reservationUrl: string;
  documents: SentReservationDocument[];
  /** What the member typed; blank for none. */
  message: string;
  locale: EmailLocale;
}

/** The e-mail a reservation's documents travel with. The PDFs are attached by the caller. */
export async function composeDocumentsEmail({
  store,
  customer,
  reservation,
  reservationUrl,
  documents,
  message,
  locale,
}: DocumentsEmail) {
  const logo = await resolveEmailLogo(emailLogoOf(store));
  const email = ReservationDocumentsEmail({
    storeName: store.name,
    logoUrl: logo.url,
    primaryColor: emailColorOf(store),
    design: emailDesignOf(store),
    storeEmail: store.email,
    storePhone: store.phone,
    storeAddress: store.address,
    customerFirstName: customer.firstName,
    reservationNumber: reservation.number,
    reservationUrl,
    documents,
    message,
    customContent: storeEmailContent(
      store.customerNotificationSettings?.templates?.documents,
      locale,
    ),
    locale,
  });
  return {
    subject: customerEmailSubject(email),
    html: await render(email),
    attachments: logo.attachments,
  };
}
