import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { Node, type JSONContent } from "@tiptap/core";

export function safeLink(value: unknown) {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (["https:", "http:", "mailto:"].includes(url.protocol)) return url.href;
  } catch { return; }
}

export function photoLayout(attrs?: JSONContent["attrs"]) {
  const width = typeof attrs?.width === "number" && Number.isFinite(attrs.width)
    ? Math.max(10, Math.min(100, Math.round(attrs.width))) : 100;
  const align = attrs?.align === "left" || attrs?.align === "right" ? attrs.align : "center";
  const wrap = attrs?.wrap === true && align !== "center";
  return { width: wrap ? Math.min(width, 70) : width, align, wrap };
}

const photoRow = Node.create({
  name: "photoRow", group: "block", content: "mediaBlock+", isolating: true,
  renderHTML: () => ["div", { class: "photo-row" }, 0],
});

const mediaBlock = Node.create({
  name: "mediaBlock", group: "block", atom: true, draggable: true,
  addAttributes: () => ({ id: { default: null }, mime: { default: "" }, width: { default: 100 }, align: { default: "center" }, wrap: { default: false }, cover: { default: false } }),
  renderHTML({ node }) {
    const { id, mime } = node.attrs;
    const src = "/api/media?id=" + encodeURIComponent(id);
    if (mime.startsWith("image/")) {
      const { width, align, wrap } = photoLayout(node.attrs);
      return ["figure", { style: `width: ${width}%`, "data-align": align, "data-wrap": String(wrap), "data-cover": String(node.attrs.cover === true) },
        ["img", { src: src + "&thumbnail", alt: "Select photo to resize or align" }]];
    }
    return ["figure", [mime.startsWith("video/") ? "video" : "audio", { src, controls: "", preload: "none" }]];
  },
});

export function mediaIds(doc?: JSONContent): string[] {
  if (doc?.type === "mediaBlock") return [doc.attrs?.id];
  return doc?.content?.flatMap(mediaIds) ?? [];
}

export function publicDocument(node: JSONContent, ids: string[]): JSONContent {
  if (node.type === "mediaBlock") return { type: "mediaBlock", attrs: { slot: ids.indexOf(node.attrs?.id), cover: node.attrs?.cover === true, ...photoLayout(node.attrs) } };
  return node.content ? { ...node, content: node.content.map(child => publicDocument(child, ids)) } : node;
}

export const extensions = [
  mediaBlock, photoRow,
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, defaultProtocol: "https", isAllowedUri: url => !!safeLink(url) },
  }),
  TableKit,
];

export function plainDocument(text: string): JSONContent {
  return { type: "doc", content: text.split(/\r?\n/).map(line =>
    line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" }) };
}
