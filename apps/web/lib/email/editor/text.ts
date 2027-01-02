import type { EmailInline, EmailPlaceholderId, EmailValues } from "@louez/types";
import { EMAIL_PLACEHOLDERS } from "@louez/types";

/** Names the standard texts give some placeholders: the return's date, the store. */
const ALIASES: Record<string, EmailPlaceholderId> = { date: "end", store: "storeName" };

const placeholderOf = (name: string): EmailPlaceholderId | undefined =>
  ALIASES[name] ?? EMAIL_PLACEHOLDERS.find((id) => id === name);

/** A text with `{name}` placeholders and line breaks, as the editor's pieces. */
export const parseEmailText = (text: string): EmailInline[] =>
  text
    .split(/(\{\w+\}|\n)/)
    .filter(Boolean)
    .map((piece): EmailInline => {
      if (piece === "\n") return { type: "hardBreak" };
      const id = piece.startsWith("{") ? placeholderOf(piece.slice(1, -1)) : undefined;
      return id ? { type: "placeholder", attrs: { id } } : { type: "text", text: piece };
    });

/** A line of text with its placeholders filled in; one without a value leaves nothing. */
export const fillEmailText = (text: string, values: EmailValues): string =>
  text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const id = placeholderOf(name);
    return id ? (values[id] ?? "") : match;
  });
