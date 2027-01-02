import type { CustomerEmailsPort } from "@louez/api/platform/ports/customer-emails";
import { db, stores } from "@louez/db";
import { normalizeEmailDocument } from "@louez/types";
import { render } from "@react-email/render";
import { eq } from "drizzle-orm";

import { sendEmail } from "@/lib/email/client";
import { loadSampleEmailItems } from "@/lib/email/editor/sample-items";
import { getLocaleFromCountry } from "@/lib/email/i18n";
import { resolveEmailLogo } from "@/lib/email/logo";
import { emailLogoOf } from "@/lib/email/look";
import { customerEmailSubject } from "@/lib/email/templates/customer-email";
import { sampleCustomerEmail } from "@/lib/email/util.customer-notification-preview";

/** The customer e-mails of the editor (packages/api routers/dashboard/customer-emails.ts). */
export const customerEmailsPort: CustomerEmailsPort = {
  sendSample: async ({ template, email }, to, storeId) => {
    const store = await db.query.stores.findFirst({ where: eq(stores.id, storeId) });
    if (!store) return false;
    const logo = await resolveEmailLogo(emailLogoOf(store));
    const element = sampleCustomerEmail(template, {
      store: { ...store, logoUrl: logo.url },
      content: {
        subject: email.subject,
        document: normalizeEmailDocument(template, email.document),
      },
      items: await loadSampleEmailItems(storeId),
      locale: getLocaleFromCountry(store.settings?.country),
    });
    try {
      await sendEmail({
        to,
        subject: customerEmailSubject(element),
        html: await render(element),
        attachments: logo.attachments,
        fromName: store.name,
      });
      return true;
    } catch (error) {
      console.error("The sample e-mail did not go out", error);
      return false;
    }
  },
};
