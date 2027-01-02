/**
 * A customer e-mail as the store edits it: text the store writes, placeholders
 * the send fills in, and fixed blocks (the booking, the button…) Louez draws.
 * Kept as JSON, never as HTML: what goes out is always rendered by Louez.
 */
export type EmailMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "link"; attrs: { href: string } };

export type EmailInline =
  | { type: "text"; text: string; marks?: EmailMark[] }
  | { type: "placeholder"; attrs: { id: EmailPlaceholderId } }
  | { type: "hardBreak" };

export type EmailNode =
  | { type: "heading" | "paragraph"; content?: EmailInline[] }
  | { type: "block"; attrs: { id: EmailBlockId; hidden: boolean } };

export interface EmailDocument {
  type: "doc";
  content: EmailNode[];
}

export const EMAIL_PLACEHOLDERS = [
  "name",
  "number",
  "storeName",
  "start",
  "end",
  "total",
  "deposit",
  "amount",
] as const;
export type EmailPlaceholderId = (typeof EMAIL_PLACEHOLDERS)[number];
/** What each placeholder reads in one e-mail. */
export type EmailValues = Partial<Record<EmailPlaceholderId, string>>;

export const EMAIL_BLOCKS = [
  "logo",
  "status",
  "booking",
  "returned",
  "amount",
  "documents",
  "button",
  "contract",
  "legal",
  "shop",
  "contact",
] as const;
export type EmailBlockId = (typeof EMAIL_BLOCKS)[number];

interface EmailTemplate {
  /** Its fixed blocks, each exactly once in its document. */
  blocks: readonly EmailBlockId[];
  /** Those the store can move but not hide: without them the e-mail has no use. */
  required: readonly EmailBlockId[];
  placeholders: readonly EmailPlaceholderId[];
  /** Who sends it: Louez, with a switch of its own, or the store from the booking. */
  sent: "automatically" | "byHand";
}

const WHO = ["name", "number", "storeName"] as const;
const PERIOD = [...WHO, "start", "end"] as const;
const AMOUNTS = [...PERIOD, "total", "deposit"] as const;

/** Every e-mail the store can edit, in the order its list shows them. */
export const EMAIL_TEMPLATES = {
  customer_request_received: {
    blocks: ["logo", "status", "booking", "contact"],
    required: [],
    placeholders: PERIOD,
    sent: "automatically",
  },
  customer_request_accepted: {
    blocks: ["logo", "status", "booking", "button", "legal", "contact"],
    required: ["button", "legal"],
    placeholders: AMOUNTS,
    sent: "automatically",
  },
  customer_request_rejected: {
    blocks: ["logo", "status", "contact"],
    required: [],
    placeholders: WHO,
    sent: "automatically",
  },
  customer_reservation_confirmed: {
    blocks: ["logo", "status", "booking", "button", "contract", "contact"],
    required: ["button", "contract"],
    placeholders: AMOUNTS,
    sent: "automatically",
  },
  customer_reminder_pickup: {
    blocks: ["logo", "status", "booking", "button", "contract", "contact"],
    required: ["button", "contract"],
    placeholders: [...WHO, "start"],
    sent: "automatically",
  },
  customer_reminder_return: {
    blocks: ["logo", "status", "booking", "contact"],
    required: [],
    placeholders: [...WHO, "end"],
    sent: "automatically",
  },
  customer_partial_return: {
    blocks: ["logo", "status", "returned", "contact"],
    required: ["returned"],
    placeholders: [...WHO, "end"],
    sent: "automatically",
  },
  customer_reservation_completed: {
    blocks: ["logo", "status", "booking", "shop", "contact"],
    required: [],
    placeholders: PERIOD,
    sent: "automatically",
  },
  customer_reservation_cancelled: {
    blocks: ["logo", "status", "booking", "shop", "contact"],
    required: [],
    placeholders: PERIOD,
    sent: "automatically",
  },
  customer_quote_sent: {
    blocks: ["logo", "status", "booking", "button", "contact"],
    required: ["booking", "button"],
    placeholders: AMOUNTS,
    sent: "byHand",
  },
  customer_payment_requested: {
    blocks: ["logo", "status", "amount", "button", "contact"],
    required: ["amount", "button"],
    placeholders: [...WHO, "amount"],
    sent: "byHand",
  },
  customer_deposit_authorization_requested: {
    blocks: ["logo", "status", "amount", "button", "contact"],
    required: ["amount", "button"],
    placeholders: [...WHO, "amount"],
    sent: "byHand",
  },
  documents: {
    blocks: ["logo", "status", "documents", "button", "contact"],
    required: ["documents"],
    placeholders: WHO,
    sent: "byHand",
  },
} as const satisfies Record<string, EmailTemplate>;

export type EmailTemplateKey = keyof typeof EMAIL_TEMPLATES;
export const EMAIL_TEMPLATE_KEYS = Object.keys(EMAIL_TEMPLATES) as EmailTemplateKey[];

/** Where the e-mail settings kept the store's words for an e-mail before templates existed. */
export const CUSTOMER_EMAIL_OLDER_CONTENT: Partial<
  Record<
    EmailTemplateKey,
    | "requestReceivedContent"
    | "requestAcceptedContent"
    | "rejectionContent"
    | "confirmationContent"
    | "pickupReminderContent"
    | "returnReminderContent"
  >
> = {
  customer_request_received: "requestReceivedContent",
  customer_request_accepted: "requestAcceptedContent",
  customer_request_rejected: "rejectionContent",
  customer_reservation_confirmed: "confirmationContent",
  customer_reminder_pickup: "pickupReminderContent",
  customer_reminder_return: "returnReminderContent",
};

export const emailTemplate = (key: EmailTemplateKey): EmailTemplate => EMAIL_TEMPLATES[key];

/** The link as an e-mail may carry it, or null: https only. */
export const safeEmailLink = (href: string): string | null => {
  try {
    const url = new URL(href.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

/**
 * The document with every rule of its e-mail kept, whatever was sent in: each
 * block of the e-mail once and no other, those it needs always shown, only
 * its own placeholders, only https links.
 */
export const normalizeEmailDocument = (
  key: EmailTemplateKey,
  document: EmailDocument,
): EmailDocument => {
  const { blocks, required, placeholders } = emailTemplate(key);
  const missing = new Set<EmailBlockId>(blocks);
  const content: EmailNode[] = [];
  for (const node of document.content) {
    if (node.type === "block") {
      const { id, hidden } = node.attrs;
      if (!missing.delete(id)) continue;
      content.push({ type: "block", attrs: { id, hidden: hidden && !required.includes(id) } });
      continue;
    }
    const inline = (node.content ?? []).flatMap((part): EmailInline[] => {
      if (part.type === "placeholder") return placeholders.includes(part.attrs.id) ? [part] : [];
      if (part.type === "hardBreak") return [part];
      const marks = (part.marks ?? []).flatMap((mark): EmailMark[] => {
        if (mark.type !== "link") return [mark];
        const href = safeEmailLink(mark.attrs.href);
        return href ? [{ type: "link", attrs: { href } }] : [];
      });
      return [{ type: "text", text: part.text, ...(marks.length > 0 && { marks }) }];
    });
    content.push({ type: node.type, ...(inline.length > 0 && { content: inline }) });
  }
  for (const id of blocks) {
    if (missing.has(id))
      content.push({ type: "block", attrs: { id, hidden: !required.includes(id) } });
  }
  return { type: "doc", content };
};

/** The store's own version of an e-mail. */
export interface StoreEmail {
  /** The language it is written in: customers of another one get the standard text in theirs. */
  locale: string;
  /** With its placeholders in braces: `{number}`. */
  subject: string;
  document: EmailDocument;
}

/** Typefaces every mail app has: nothing is loaded, so nothing falls back. */
export const EMAIL_FONTS = {
  system: null,
  arial: "Arial, Helvetica, sans-serif",
  verdana: "Verdana, Geneva, sans-serif",
  georgia: 'Georgia, "Times New Roman", serif',
} as const;
export type EmailFont = keyof typeof EMAIL_FONTS;

/** The look every customer e-mail shares. Absent parts follow the store. */
export interface EmailDesign {
  logoUrl?: string | null;
  /** Of the buttons, `#rrggbb`. */
  color?: string | null;
  font?: EmailFont;
  /** Under the store's address: register number, tax number, opening hours. */
  footer?: string | null;
}
