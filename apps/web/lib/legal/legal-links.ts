import { privacyPolicyHref } from "./privacy-policy";

/** Louez Cloud's terms of service, `app/(legal)/terms`: absent where billing is off. */
export const DASHBOARD_TERMS_PATH = "/terms";

export type LegalLinkId = "privacy" | "terms" | "source";

export interface LegalLink {
  id: LegalLinkId;
  href: string;
}

/**
 * The legal pages a signed-in person reaches from the account menus (the
 * sidebar's, the app's Menu tab): the privacy policy, louez.io's on Louez
 * Cloud in the person's language and the instance's own page on a standalone
 * one, then Louez Cloud's terms of service, which bind only its customers: an
 * instance that does not bill its stores has none (as the sign-in page's
 * legal notice). Last, on every instance, the source of the running version.
 */
export function legalLinks({
  standalone,
  billingEnabled,
  locale,
  sourceUrl,
}: {
  standalone: boolean;
  billingEnabled: boolean;
  locale: string;
  sourceUrl: string;
}): LegalLink[] {
  const privacy: LegalLink = { id: "privacy", href: privacyPolicyHref({ standalone, locale }) };
  const source: LegalLink = { id: "source", href: sourceUrl };
  return billingEnabled
    ? [privacy, { id: "terms", href: DASHBOARD_TERMS_PATH }, source]
    : [privacy, source];
}
