import type { JSONContent } from "@tiptap/core";
import { Fragment, type ReactNode } from "react";
import { safeLink } from "@/lib/rich-text";

function render(node: JSONContent): ReactNode {
  const children = node.content?.map((child, i) => <Fragment key={i}>{render(child)}</Fragment>);
  switch (node.type) {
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

export function RichContent({ document, text }: { document?: JSONContent; text: string }) {
  return document?.type === "doc" ? <div className="note-prose">{render(document)}</div> :
    <p className="entry-text">{text}</p>;
}
