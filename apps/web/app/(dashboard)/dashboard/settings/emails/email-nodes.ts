import { Plugin } from "@tiptap/pm/state";
import { Node, ReactNodeViewRenderer, mergeAttributes, type Extensions } from "@tiptap/react";
import Link from "@tiptap/extension-link";
import StarterKit from "@tiptap/starter-kit";
import type { CSSProperties } from "react";

import { styles } from "@/lib/email/templates/components";

import { EmailBlockView } from "./email-block-view";
import { PlaceholderView } from "./placeholder-view";

const css = (style: CSSProperties): string =>
  Object.entries(style)
    .map(([key, value]) => `${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${value}`)
    .join(";");

const idOf = (key: string) => (element: HTMLElement) => ({ id: element.dataset[key] });

/** A piece of the booking, filled in when the e-mail goes out. */
const PlaceholderNode = Node.create({
  name: "placeholder",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ id: { default: null } }),
  parseHTML: () => [{ tag: "span[data-email-placeholder]", getAttrs: idOf("emailPlaceholder") }],
  renderHTML: ({ node }) => ["span", { "data-email-placeholder": node.attrs.id }],
  addNodeView: () => ReactNodeViewRenderer(PlaceholderView, { as: "span" }),
});

/**
 * A part Louez draws. The store moves it and hides it; an edit that would
 * delete it puts it back where it was, and a pasted copy goes.
 */
const BlockNode = Node.create({
  name: "block",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, hidden: { default: false, rendered: false } }),
  parseHTML: () => [{ tag: "div[data-email-block]", getAttrs: idOf("emailBlock") }],
  renderHTML: ({ HTMLAttributes, node }) => [
    "div",
    mergeAttributes(HTMLAttributes, { "data-email-block": node.attrs.id }),
  ],
  addNodeView: () => ReactNodeViewRenderer(EmailBlockView),
  addProseMirrorPlugins: () => [
    new Plugin({
      appendTransaction: (transactions, before, after) => {
        if (!transactions.some((transaction) => transaction.docChanged)) return null;
        const tr = after.tr;
        const present = new Set<string>();
        const copies: Array<{ from: number; to: number }> = [];
        after.doc.forEach((node, offset) => {
          if (node.type.name !== "block") return;
          if (present.has(node.attrs.id)) copies.push({ from: offset, to: offset + node.nodeSize });
          present.add(node.attrs.id);
        });
        for (const { from, to } of copies.reverse()) tr.delete(from, to);
        before.doc.forEach((node, offset) => {
          if (node.type.name !== "block" || present.has(node.attrs.id)) return;
          const mapped = transactions.reduce((at, { mapping }) => mapping.map(at), offset);
          const $at = tr.doc.resolve(Math.min(tr.mapping.map(mapped), tr.doc.content.size));
          tr.insert($at.depth === 0 ? $at.pos : $at.after(1), node);
        });
        return tr.docChanged ? tr : null;
      },
    }),
  ],
});

const marks = {
  strike: false,
  code: false,
  underline: false,
  codeBlock: false,
  blockquote: false,
  bulletList: false,
  orderedList: false,
  listItem: false,
  listKeymap: false,
  horizontalRule: false,
  link: false,
  // It adds an empty line on opening: a change nobody made.
  trailingNode: false,
} as const;

/** The message: text, placeholders and blocks, and nothing an e-mail could not show. */
export const messageExtensions: Extensions = [
  // Spelled out: in the usual "block+", "block" would mean the node of that name alone.
  Node.create({ name: "doc", topNode: true, content: "(paragraph | heading | block)+" }),
  StarterKit.configure({
    ...marks,
    document: false,
    heading: { levels: [1], HTMLAttributes: { style: css(styles.title) } },
    paragraph: { HTMLAttributes: { style: css(styles.paragraph), class: "max-md:text-[16px]!" } },
  }),
  Link.configure({
    openOnClick: false,
    autolink: true,
    defaultProtocol: "https",
    HTMLAttributes: { style: "text-decoration:underline" },
  }),
  PlaceholderNode,
  BlockNode,
];

/** The subject: one line of text and placeholders. */
export const subjectExtensions: Extensions = [
  StarterKit.configure({
    ...marks,
    document: false,
    heading: false,
    bold: false,
    italic: false,
    hardBreak: false,
  }),
  Node.create({ name: "doc", topNode: true, content: "paragraph" }),
  PlaceholderNode,
];
