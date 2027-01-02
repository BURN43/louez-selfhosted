import { stripHtml } from "@louez/utils";

/** Plain-text helpers for meta descriptions and structured data. */

const ENTITIES: Readonly<Record<string, string>> = {
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&amp;": "&",
};

/**
 * Editor HTML as the text a reader sees: no tags, and "Zelte &amp; Tische" read
 * as "Zelte & Tische". Next and `JsonLd` escape it again where it is written.
 */
export const toPlainText = (html: string | null | undefined): string =>
  stripHtml(html ?? "").replace(
    /&(?:lt|gt|quot|#39|amp);/g,
    (entity) => ENTITIES[entity] ?? entity,
  );

/** Cut a text to `maxLength` characters, ellipsis included. */
export const truncateText = (text: string, maxLength: number): string =>
  text.length <= maxLength ? text : `${text.substring(0, maxLength - 3).trim()}...`;
