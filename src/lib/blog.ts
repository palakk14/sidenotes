export function readingTime(body: string) {
  const words = body.match(/\S+/gu)?.length ?? 0;
  return Math.max(1, Math.ceil(words / 200)) + " min read";
}

export function excerpt(body: string) {
  const text = body.replace(/\s+/gu, " ").trim();
  const chars = Array.from(text);
  if (chars.length <= 160) return text;
  const start = chars.slice(0, 160).join("");
  const space = start.lastIndexOf(" ");
  return (space > 120 ? start.slice(0, space) : start) + "…";
}
