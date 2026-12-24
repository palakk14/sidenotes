"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { createPortal } from "react-dom";
import { Library } from "./media-picker";
import { useState } from "react";
import { extensions, photoLayout, plainDocument, safeLink } from "@/lib/rich-text";

export function RichEditor({ initial, text, plain, expanded, toggle, onEdit, status, blog }: {
  blog: boolean;
  onEdit: () => void; status: string;
  initial?: JSONContent; text: string; plain: boolean; expanded: boolean; toggle: () => void;
}) {
  const [picker, showPicker] = useState<"insert" | "beside" | null>(null);
  const [link, setLink] = useState<string>();
  const [invalid, setInvalid] = useState(false);
  const editor = useEditor({
    onUpdate: onEdit,
    extensions, immediatelyRender: false, shouldRerenderOnTransaction: true,
    content: initial ?? plainDocument(text),
    editorProps: { attributes: { class: "note-prose", role: "textbox", "aria-label": "Content", "aria-multiline": "true" } },
  });
  if (!editor) return <div>Loading editor…</div>;
  const media = editor.isActive("mediaBlock") ? editor.getAttributes("mediaBlock") : null;
  const photo = media?.mime?.startsWith("image/") ? photoLayout(media) : null;
  const { $from, from, to } = editor.state.selection;
  const row = $from.parent.type.name === "photoRow" ? $from.parent : null;
  const next = editor.state.selection.$to.nodeAfter;
  const canPair = !row && next?.type.name === "mediaBlock" && next.attrs.mime.startsWith("image/");
  function arrange(mode: "pair" | "split" | "swap", extra?: JSONContent) {
    if (!editor || !photo) return;
    const start = row ? $from.before() : from;
    const end = row ? $from.after() : to + (!extra && next ? next.nodeSize : 0);
    const nodes = row ? row.children.slice() : [editor.state.doc.nodeAt(from)!,
      extra ? editor.schema.nodeFromJSON(extra) : next!];
    if (mode === "swap") nodes.reverse();
    const children = nodes.map(n => n.type.create({
      ...n.attrs, width: mode === "swap" ? n.attrs.width : mode === "pair" ? 50 : 100,
      align: "center", wrap: false,
    }));
    const split = mode === "split";
    const tr = editor.state.tr.replaceWith(start, end, split ? children : editor.schema.nodes.photoRow.create(null, children));
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, start + (split ? 0 : 1))));
    editor.commands.focus();
  }
  function toggleCover() {
    if (!editor || !photo) return;
    const tr = editor.state.tr;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name !== "mediaBlock") return;
      const selected = pos === from && !media?.cover;
      if (node.attrs.cover !== selected) tr.setNodeAttribute(pos, "cover", selected);
    });
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, from)));
    editor.commands.focus();
  }
  function resize(width: number) {
    if (!editor) return;
    if (!row || row.childCount !== 2) return editor.commands.updateAttributes("mediaBlock", { width });
    const other = $from.index() === 0 ? to : from - 1;
    const tr = editor.state.tr.setNodeAttribute(from, "width", width).setNodeAttribute(other, "width", 100 - width);
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, from)));
  }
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
  return <div className="writing-area" onKeyDownCapture={event => {
    if (expanded && !picker && link === undefined && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      toggle();
    }
  }}>
    <input type="hidden" name={plain ? "text" : "document"} value={plain ? editor.getText({ blockSeparator: "\n" }) : JSON.stringify(editor.getJSON())} />
    <div className="writing-header">
      <span>Content</span>
      <span className="save-state" role="status">{status}</span>
      <button type="button" aria-expanded={expanded} onMouseDown={event => event.preventDefault()}
        onClick={() => { toggle(); editor.commands.focus(); }}>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d={expanded ? "M2 7h5V2M13 2v5h5M18 13h-5v5M7 18v-5H2" : "M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5"} />
        </svg>
        {expanded ? "Back to entry" : "Expand"}
      </button>
    </div>
    {plain ? <small>Scrapbook saves plain text only.</small> : <>
    <div className="writing-tools" role="group" aria-label="Text formatting">
      {tool("Insert media", "+ Media", () => showPicker("insert"))}
      {editor.isActive("mediaBlock") && tool("Remove block", "Remove block", () => editor.chain().focus().deleteSelection().run())}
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
    {photo && <div className="writing-tools photo-tools" role="group" aria-label="Photo layout">
      <label>Width
        <input type="range" aria-label="Photo width" min={10} max={row ? 90 : photo.wrap ? 70 : 100} value={photo.width}
          aria-valuetext={photo.width + "%"} onChange={event =>
            resize(event.target.valueAsNumber)} />
        <output>{photo.width}%</output>
      </label>
      {blog && tool("Use as cover", media?.cover ? "✓ Cover" : "Use as cover", toggleCover, !!media?.cover)}
      {row ? <>
        {row.childCount === 2 && tool("Swap photos", "Swap", () => arrange("swap"))}
        {tool("Separate photos", "Separate", () => arrange("split"))}
      </> : <>
      {["left", "center", "right"].map(align => tool("Align " + align, align,
        () => editor.commands.updateAttributes("mediaBlock", { align, wrap: align !== "center" && photo.wrap }), photo.align === align))}
      {tool("Wrap text", "Wrap text", () => editor.commands.updateAttributes("mediaBlock", {
        wrap: !photo.wrap, align: photo.align === "center" ? "left" : photo.align,
        width: !photo.wrap && photo.width > 70 ? 45 : photo.width,
      }), photo.wrap)}
      {canPair && tool("Pair with next photo", "Pair with next", () => arrange("pair"))}
      {tool("Add photo beside", "Add beside", () => showPicker("beside"))}
      </>}
    </div>}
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
    <EditorContent className="writing-body" editor={editor} />
    {picker && createPortal(<Library singlePhoto={picker === "beside"} ids={[]} dismiss={() => showPicker(null)} apply={(ids, files) => {
      showPicker(null);
      const blocks = ids.flatMap(id => {
        const file = files.find(item => item.id === id);
        return file ? [{ type: "mediaBlock", attrs: { id, mime: file.mime_type } }] : [];
      });
      if (!blocks.length) return;
      if (picker === "beside") return arrange("pair", blocks[0]);
      const pair = blocks.length === 2 && blocks.every(block => block.attrs.mime.startsWith("image/"));
      const content = pair ? [{ type: "photoRow", content: blocks.map(block => ({
        ...block, attrs: { ...block.attrs, width: 50 },
      })) }] : blocks;
      if (row) editor.chain().focus().insertContentAt($from.after(), content).run();
      else editor.chain().focus().insertContent(content).run();
    }} />, document.body)}
  </div>;
}
