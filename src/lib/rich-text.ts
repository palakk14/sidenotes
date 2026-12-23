import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import type { JSONContent } from "@tiptap/core";

export function safeLink(value: unknown) {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (["https:", "http:", "mailto:"].includes(url.protocol)) return url.href;
  } catch { return; }
}

export const extensions = [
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
