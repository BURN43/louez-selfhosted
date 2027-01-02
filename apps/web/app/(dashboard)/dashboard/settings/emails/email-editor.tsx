"use client";

import { useMemo, useState } from "react";

import {
  emailTemplate,
  safeEmailLink,
  EMAIL_FONTS,
  type EmailDesign,
  type EmailPlaceholderId,
  type EmailTemplateKey,
} from "@louez/types";
import {
  EditorContent,
  isNodeSelection,
  useEditor,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import { Bold, Italic, Link as LinkIcon, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Button,
  Menu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  toastManager,
} from "@louez/ui";
import { cn } from "@louez/utils";

import { LinkForm, type LinkFormValue } from "@/components/ui/rich-text-link-form";
import { emailTheme } from "@/lib/email/templates/components";
import { EmailFooter } from "@/lib/email/templates/base-layout";
import { customerEmailBlocks, type CustomerEmailProps } from "@/lib/email/templates/customer-email";

import { EmailCanvasContext } from "./email-block-view";
import { messageExtensions, subjectExtensions } from "./email-nodes";
import { documentOf, subjectOf, subjectToEditor, type EmailDraft } from "./util.email-draft";

interface EmailEditorProps {
  template: EmailTemplateKey;
  /** What it opens with; give the editor a new `key` to open it on something else. */
  initial: EmailDraft;
  /** The sample e-mail, for what its blocks draw. */
  sample: CustomerEmailProps;
  design: EmailDesign | undefined;
  /** As wide as a phone shows it. */
  narrow: boolean;
  onChange: (draft: EmailDraft) => void;
}

/** One e-mail as it arrives, its text and subject written in place. */
export const EmailEditor = ({
  template,
  initial,
  sample,
  design,
  narrow,
  onChange,
}: EmailEditorProps) => {
  const t = useTranslations("dashboard.settings.customerEmails");
  const { required, placeholders } = emailTemplate(template);
  const [focused, setFocused] = useState<"subject" | "message">("message");

  const changed = (subjectEditor: Editor | null, messageEditor: Editor | null) => {
    if (!subjectEditor || !messageEditor) return;
    onChange({
      subject: subjectOf(subjectEditor.getJSON()),
      document: documentOf(template, messageEditor.getJSON()),
    });
  };

  const subject = useEditor({
    extensions: subjectExtensions,
    content: subjectToEditor(initial.subject),
    immediatelyRender: false,
    onUpdate: ({ editor }) => changed(editor, message),
    onFocus: () => setFocused("subject"),
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": t("subject"),
        class: "py-s text-body-l outline-none md:text-body-m [overflow-wrap:anywhere]",
      },
    },
  });
  const message: Editor | null = useEditor({
    extensions: messageExtensions,
    content: initial.document,
    immediatelyRender: false,
    // Nothing is chosen until the store clicks; a placeholder goes into the first paragraph.
    onCreate: ({ editor }) => editor.commands.setTextSelection(firstParagraphEnd(editor)),
    onUpdate: ({ editor }) => changed(subject, editor),
    onFocus: () => setFocused("message"),
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": t("message"),
        class: "outline-none [overflow-wrap:anywhere] max-md:text-[16px]",
      },
    },
  });

  const canvas = useMemo(
    () => ({ blocks: customerEmailBlocks(sample), required }),
    [sample, required],
  );

  const insert = (id: EmailPlaceholderId) => {
    const editor = focused === "subject" ? subject : message;
    if (!editor) return;
    // On a chosen block it goes below, in a line of its own: a block is never typed over.
    const { selection } = editor.state;
    const chain = editor.chain().focus();
    if (isNodeSelection(selection) && selection.node.type.name === "block") {
      chain.insertContentAt(selection.to, { type: "paragraph" }).setTextSelection(selection.to + 1);
    }
    chain
      .insertContent([
        { type: "placeholder", attrs: { id } },
        { type: "text", text: " " },
      ])
      .run();
  };

  return (
    <div className="corner-m edge-s bg-card">
      <div className="flex items-start gap-m px-l edge-b-s">
        <span className="shrink-0 py-s text-body-m text-muted-foreground max-md:leading-6">
          {t("subject")}
        </span>
        <EditorContent editor={subject} className="min-w-0 flex-1" />
      </div>

      <div
        role="toolbar"
        aria-label={t("toolbar")}
        className="sticky top-0 z-20 flex flex-wrap items-center gap-xs bg-card p-xs edge-b-s"
      >
        {message && <Marks editor={message} />}
        <Menu>
          <MenuTrigger
            render={<Button type="button" variant="ghost" size="sm" className="max-md:min-h-11" />}
          >
            <Plus aria-hidden />
            {t("insertPlaceholder")}
          </MenuTrigger>
          <MenuPopup align="start">
            {placeholders.map((id) => (
              <MenuItem key={id} className="max-md:min-h-11" onClick={() => insert(id)}>
                {t(`placeholders.${id}`)}
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
      </div>

      <div className="overflow-hidden rounded-b-[inherit] bg-[#f3f1ed] md:p-xl">
        <div
          data-email-canvas
          className={cn(
            // As mail apps draw tables: a collapsed border drops their padding.
            "mx-auto bg-white px-5 pt-14 text-left md:px-10 md:pt-9 [&_table]:border-separate [&_table]:border-spacing-0",
            narrow ? "max-w-[390px] md:px-4" : "max-w-[620px]",
          )}
          style={{
            fontFamily: EMAIL_FONTS[design?.font ?? "system"] ?? emailTheme.fontFamily,
            colorScheme: "light",
            color: emailTheme.colors.body,
          }}
        >
          <EmailCanvasContext value={canvas}>
            <EditorContent editor={message} className="pb-11" />
          </EmailCanvasContext>
          <div inert>
            <EmailFooter
              storeName={sample.storeName}
              storeEmail={sample.storeEmail}
              storePhone={sample.storePhone}
              storeAddress={sample.storeAddress}
              lines={design?.footer}
              locale={sample.locale}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const firstParagraphEnd = (editor: Editor) => {
  let end = 0;
  editor.state.doc.forEach((node, offset) => {
    if (end === 0 && node.type.name === "paragraph") end = offset + node.nodeSize - 1;
  });
  return end;
};

/** Bold, italic and links of the message. */
const Marks = ({ editor }: { editor: Editor }) => {
  const t = useTranslations("common.richTextEditor");
  const tEmails = useTranslations("dashboard.settings.customerEmails");
  const [isLinking, setIsLinking] = useState(false);
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      link: current.isActive("link"),
      href: (current.getAttributes("link").href as string | undefined) ?? "",
      empty: current.state.selection.empty,
    }),
  });

  const applyLink = ({ href, text }: LinkFormValue) => {
    const safe = safeEmailLink(href.replace(/^http:/i, "https:"));
    if (!safe) {
      toastManager.add({ title: tEmails("linkRefused"), type: "error" });
      return;
    }
    const chain = editor.chain().focus();
    if (text === undefined) chain.extendMarkRange("link").setLink({ href: safe }).run();
    else {
      chain
        .insertContent({ type: "text", text, marks: [{ type: "link", attrs: { href: safe } }] })
        .unsetMark("link")
        .run();
    }
    setIsLinking(false);
  };

  return (
    <>
      <Button
        type="button"
        variant={active.bold ? "secondary" : "ghost"}
        size="icon-sm"
        className="max-md:size-11"
        aria-label={t("bold")}
        aria-pressed={active.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold aria-hidden />
      </Button>
      <Button
        type="button"
        variant={active.italic ? "secondary" : "ghost"}
        size="icon-sm"
        className="max-md:size-11"
        aria-label={t("italic")}
        aria-pressed={active.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic aria-hidden />
      </Button>
      <Popover open={isLinking} onOpenChange={setIsLinking}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant={active.link ? "secondary" : "ghost"}
              size="icon-sm"
              className="max-md:size-11"
              aria-label={t("addLink")}
            />
          }
        >
          <LinkIcon aria-hidden />
        </PopoverTrigger>
        <PopoverContent className="w-[calc(100vw-2rem)] max-w-80 p-l" align="start">
          {isLinking && (
            <LinkForm
              initialHref={active.link ? active.href : undefined}
              withText={active.empty && !active.link}
              onSubmit={applyLink}
              onRemove={
                active.link
                  ? () => {
                      editor.chain().focus().extendMarkRange("link").unsetLink().run();
                      setIsLinking(false);
                    }
                  : undefined
              }
              onCancel={() => setIsLinking(false)}
            />
          )}
        </PopoverContent>
      </Popover>
    </>
  );
};
