import {
  normalizeEmailDocument,
  type EmailCustomContent,
  type EmailDocument,
  type EmailInline,
  type EmailTemplateKey,
} from "@louez/types";
import type { JSONContent } from "@tiptap/react";

import { standardEmailDocument, standardEmailSubject } from "@/lib/email/editor/standard-emails";
import { parseEmailText } from "@/lib/email/editor/text";
import type { EmailLocale } from "@/lib/email/i18n";

/** An e-mail while it is edited. */
export interface EmailDraft {
  subject: string;
  document: EmailDocument;
}

/** What goes out today: the store's own version, else the standard e-mail. */
export const currentEmail = (
  key: EmailTemplateKey,
  locale: EmailLocale,
  content: EmailCustomContent | undefined,
): EmailDraft => ({
  subject: content?.subject || standardEmailSubject(key, locale),
  document: normalizeEmailDocument(
    key,
    content?.document ?? standardEmailDocument(key, locale, content),
  ),
});

/** What the message editor holds, as it is saved: {@link normalizeEmailDocument} drops the rest. */
export const documentOf = (key: EmailTemplateKey, json: JSONContent): EmailDocument =>
  normalizeEmailDocument(key, { type: "doc", content: (json.content ?? []) as never });

/** The subject line as the editor's single paragraph, its placeholders as pieces. */
export const subjectToEditor = (subject: string): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content: parseEmailText(subject) }],
});

export const subjectOf = (json: JSONContent): string =>
  ((json.content?.[0]?.content ?? []) as EmailInline[])
    .map((part) =>
      part.type === "text" ? part.text : part.type === "placeholder" ? `{${part.attrs.id}}` : " ",
    )
    .join("")
    .trim();
