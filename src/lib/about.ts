export const types = ["Heading", "Bio", "Photo", "Education", "Interests", "Currently", "Link"] as const;
export type Block = { type: typeof types[number]; text: string; hidden: boolean; href?: string; photo?: string };
export const original: Block[] = [
  { type: "Heading", text: "Hi, I’m Palak.", hidden: false },
  { type: "Bio", text: "Welcome to Side Notes, my little corner for photographs, half-filled notebooks and songs I keep playing on repeat.", hidden: false },
  { type: "Currently", text: "Right now I’m building Side Notes, collecting old movie tickets and watching ’90s rom-coms.", hidden: false },
  { type: "Link", text: "Read my latest entries ↓", href: "#recent-entries", hidden: false },
];

export function profileLink(value = "") {
  if (/^#[a-z0-9-]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    if (["https:", "http:", "mailto:"].includes(url.protocol)) return url.href;
  } catch { return; }
}
