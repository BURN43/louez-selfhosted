"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { EmailBlockId } from "@louez/types";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, Type } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@louez/ui";
import { cn } from "@louez/utils";

interface EmailCanvas {
  /** Each block as the e-mail draws it; empty when the store has nothing for it. */
  blocks: Partial<Record<EmailBlockId, ReactNode>>;
  required: readonly EmailBlockId[];
}

/** What the blocks of the message being edited draw. */
export const EmailCanvasContext = createContext<EmailCanvas>({ blocks: {}, required: [] });

/** A fixed part of the e-mail: shown as it arrives, moved and hidden as a whole. */
export const EmailBlockView = ({
  node,
  editor,
  getPos,
  selected,
  updateAttributes,
}: ReactNodeViewProps) => {
  const t = useTranslations("dashboard.settings.customerEmails");
  const { blocks, required } = useContext(EmailCanvasContext);
  const id: EmailBlockId = node.attrs.id;
  const name = t(`blocks.${id}`);
  const content = blocks[id];

  const move = (direction: -1 | 1) => {
    const from = getPos();
    if (from === undefined) return;
    const { doc, tr } = editor.state;
    const index = doc.resolve(from).index(0) + direction;
    if (index < 0 || index >= doc.childCount) return;
    const other = doc.child(index).nodeSize;
    const to = direction < 0 ? from - other : from + other;
    editor.view.dispatch(tr.delete(from, from + node.nodeSize).insert(to, node));
    editor.chain().setNodeSelection(to).scrollIntoView().run();
  };

  const addText = () => {
    const from = getPos();
    if (from === undefined) return;
    const at = from + node.nodeSize;
    editor
      .chain()
      .insertContentAt(at, { type: "paragraph" })
      .setTextSelection(at + 1)
      .focus()
      .run();
  };

  if (node.attrs.hidden) {
    return (
      <NodeViewWrapper
        className="my-2 flex min-h-11 items-center justify-between gap-2 rounded-lg border border-dashed border-[#cfcbc5] ps-3 font-sans text-[13px] text-[#6e6b68]"
        contentEditable={false}
      >
        <span className="min-w-0 truncate">{t("hiddenBlock", { block: name })}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 text-[#100e0b] hover:bg-[#f3f1ed]"
          onClick={() => updateAttributes({ hidden: false })}
        >
          <Eye aria-hidden />
          {t("showBlock")}
        </Button>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      className={cn(
        "group relative -mx-3 rounded-lg px-3 outline-1 outline-transparent transition-[outline-color] hover:outline-[#cfcbc5]",
        selected && "outline-2 outline-[#2b3a55]! focus:outline-[#2b3a55]",
      )}
      contentEditable={false}
    >
      <div
        className={cn(
          "absolute -top-5 right-2 z-10 items-center rounded-lg border border-[#e4e1dd] bg-white font-sans shadow-sm max-md:-top-12",
          selected ? "flex" : "hidden md:group-hover:flex",
        )}
      >
        <span
          data-drag-handle
          className="flex min-h-9 cursor-grab items-center gap-1 ps-2 pe-1 text-[13px] whitespace-nowrap text-[#373532]"
        >
          <GripVertical className="size-3.5 text-[#6e6b68] max-md:hidden" aria-hidden />
          {name}
        </span>
        <BlockAction label={t("moveUp", { block: name })} onClick={() => move(-1)}>
          <ArrowUp aria-hidden />
        </BlockAction>
        <BlockAction label={t("moveDown", { block: name })} onClick={() => move(1)}>
          <ArrowDown aria-hidden />
        </BlockAction>
        <BlockAction label={t("addText")} onClick={addText}>
          <Type aria-hidden />
        </BlockAction>
        {!required.includes(id) && (
          <BlockAction
            label={t("hideBlock", { block: name })}
            onClick={() => updateAttributes({ hidden: true })}
          >
            <EyeOff aria-hidden />
          </BlockAction>
        )}
      </div>
      {content ? (
        // Its links lead nowhere here, and a tap anywhere on it selects it.
        <div className="pointer-events-none select-none" inert>
          {content}
        </div>
      ) : (
        <div className="flex min-h-11 items-center font-sans text-[13px] text-[#6e6b68]">
          {t("emptyBlock", { block: name })}
        </div>
      )}
    </NodeViewWrapper>
  );
};

interface BlockActionProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
}

const BlockAction = ({ label, onClick, children }: BlockActionProps) => (
  <Button
    type="button"
    variant="ghost"
    size="icon-sm"
    className="text-[#373532] hover:bg-[#f3f1ed] max-md:size-11"
    aria-label={label}
    title={label}
    onClick={onClick}
  >
    {children}
  </Button>
);
