"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { useState } from "react";
import { extensions, plainDocument, safeLink } from "@/lib/rich-text";

export function RichEditor({ initial, text, plain }: { initial?: JSONContent; text: string; plain: boolean }) {
  const [link, setLink] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const editor = useEditor({
    extensions, immediatelyRender: false, shouldRerenderOnTransaction: true,
    content: initial ?? plainDocument(text),
    editorProps: { attributes: { class: "note-prose", role: "textbox", "aria-label": "Content", "aria-multiline": "true" } },
  });
  if (!editor) return <div>Loading editor…</div>;
  function tool(label: string, icon: string, action: () => void, active?: boolean) {
    return <button key={label} type="button" title={label} aria-label={label} aria-pressed={active}
      onMouseDown={event => event.preventDefault()} onClick={action}>{icon}</button>;
  }
  function applyLink() {
    if (!editor) return;
    const href = safeLink(link?.trim());
    if (!href) return setInvalid(true);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !editor.isActive("link")) {
      chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain.setLink({ href }).run();
    setLink(undefined);
  }
  return <div className="writing-area">
    <input type="hidden" name={plain ? "text" : "document"} value={plain ? editor.getText({ blockSeparator: "\n" }) : JSON.stringify(editor.getJSON())} />
    {plain ? <small>Scrapbook saves plain text only.</small> : <>
    <div className="writing-tools" role="group" aria-label="Text formatting">
      {tool("Bold", "B", () => editor.chain().focus().toggleBold().run(), editor.isActive("bold"))}
      {tool("Italic", "I", () => editor.chain().focus().toggleItalic().run(), editor.isActive("italic"))}
      {tool("Underline", "U", () => editor.chain().focus().toggleUnderline().run(), editor.isActive("underline"))}
      {([1, 2, 3] as const).map(level => tool("Heading " + level, "H" + level,
        () => editor.chain().focus().toggleHeading({ level }).run(), editor.isActive("heading", { level })))}
      {tool("Bullet list", "• List", () => editor.chain().focus().toggleBulletList().run(), editor.isActive("bulletList"))}
      {tool("Numbered list", "1. List", () => editor.chain().focus().toggleOrderedList().run(), editor.isActive("orderedList"))}
      {tool("Quote", "❝", () => editor.chain().focus().toggleBlockquote().run(), editor.isActive("blockquote"))}
      {tool("Link", "Link", () => { setInvalid(false); setLink(editor.getAttributes("link").href ?? ""); }, editor.isActive("link"))}
      {tool("Divider", "―", () => editor.chain().focus().setHorizontalRule().run())}
      {tool("Code block", "</>", () => editor.chain().focus().toggleCodeBlock().run(), editor.isActive("codeBlock"))}
      {editor.isActive("table") ? <>
        {tool("Add row", "+ Row", () => editor.chain().focus().addRowAfter().run())}
        {tool("Add column", "+ Column", () => editor.chain().focus().addColumnAfter().run())}
        {tool("Delete table", "Delete table", () => editor.chain().focus().deleteTable().run())}
      </> : tool("Insert table", "Table", () => editor.chain().focus().insertTable({ rows: 3, cols: 2 }).run())}
    </div>
    {link !== undefined && <div className="writing-tools">
      <input autoFocus aria-label="Link address" placeholder="https://…" value={link} onChange={e => setLink(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter") { e.preventDefault(); applyLink(); }
          if (e.key === "Escape") { e.preventDefault(); setLink(undefined); editor.commands.focus(); }
        }} />
      <button type="button" onClick={applyLink}>Apply</button>
      <button type="button" onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); setLink(undefined); }}>Unlink</button>
      <button type="button" onClick={() => setLink(undefined)}>Cancel</button>
      {invalid && <span role="alert">Use an https://, http:// or mailto: address.</span>}
    </div>}
    </>}
    <EditorContent editor={editor} />
  </div>;
}
