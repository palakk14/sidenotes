import type { JSONContent } from "@tiptap/core";
import { Fragment, type ReactNode } from "react";
import { photoLayout, safeLink } from "@/lib/rich-text";

import Image from "next/image";
import type { MediaBlock } from "@/lib/media";

function Figure({ file, attrs }: { file: MediaBlock; attrs?: JSONContent["attrs"] }) {
  const layout = file.mime_type.startsWith("image/") ? photoLayout(attrs) : undefined;
  const src = "/api/media?id=" + encodeURIComponent(file.id);
  return <figure className="entry-media" data-align={layout?.align} data-wrap={layout?.wrap} style={layout && { width: `${layout.width}%` }}>
    {file.mime_type.startsWith("image/") ?
      <Image unoptimized width={1200} height={900} src={src} alt={file.caption || "Entry photo"} /> :
      file.mime_type.startsWith("video/") ? <video controls playsInline preload="metadata" src={src} /> :
      <audio controls preload="metadata" src={src} />}
    {file.caption && <figcaption>{file.caption}</figcaption>}
  </figure>;
}

function render(node: JSONContent, files: MediaBlock[], used: Set<string>): ReactNode {
  const children = node.content?.map((child, i) => <Fragment key={i}>{render(child, files, used)}</Fragment>);
  switch (node.type) {
    case "photoRow": return <div className="photo-row">{children}</div>;
    case "mediaBlock": {
      const file = files.find(item => node.attrs?.id ? item.id === node.attrs.id :
        Number.isInteger(node.attrs?.slot) && item.slot === node.attrs?.slot);
      if (!file) return null;
      used.add(file.id);
      return <Figure file={file} attrs={node.attrs} />;
    }
    case "doc": return children;
    case "paragraph": return <p>{children?.length ? children : <br />}</p>;
    case "heading": return node.attrs?.level === 1 ? <h1>{children}</h1> :
      node.attrs?.level === 2 ? <h2>{children}</h2> : <h3>{children}</h3>;
    case "blockquote": return <blockquote>{children}</blockquote>;
    case "bulletList": return <ul>{children}</ul>;
    case "orderedList": return <ol start={Number(node.attrs?.start) || 1}>{children}</ol>;
    case "listItem": return <li>{children}</li>;
    case "hardBreak": return <br />;
    case "horizontalRule": return <hr />;
    case "codeBlock": return <pre><code>{children}</code></pre>;
    case "table": return <div className="tableWrapper"><table><tbody>{children}</tbody></table></div>;
    case "tableRow": return <tr>{children}</tr>;
    case "tableHeader": return <th>{children}</th>;
    case "tableCell": return <td>{children}</td>;
    case "text": {
      let text: ReactNode = node.text;
      for (const mark of node.marks ?? []) {
        switch (mark.type) {
          case "bold": text = <strong>{text}</strong>; break;
          case "italic": text = <em>{text}</em>; break;
          case "strike": text = <s>{text}</s>; break;
          case "underline": text = <u>{text}</u>; break;
          case "code": text = <code>{text}</code>; break;
          case "link": {
            const href = safeLink(mark.attrs?.href);
            if (href) text = <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
          }
        }
      }
      return text;
    }
    default: return children;
  }
}

export function RichContent({ document, text, files }: { document?: JSONContent; text: string; files: MediaBlock[] }) {
  const used = new Set<string>();
  const content = document?.type === "doc" ? <div className="note-prose">{render(document, files, used)}</div> :
    <p className="entry-text">{text}</p>;
  return <>{content}{files.filter(file => !used.has(file.id)).map(file => <Figure key={file.id} file={file} />)}</>;
}
