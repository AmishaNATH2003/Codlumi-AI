// A small Markdown block parser. Render the returned strings as text, never HTML.
export function parseCoachReply(text) {
  const blocks = [];
  let paragraph = [];
  let code = null;
  let list = null;

  function flushParagraph() {
    if (paragraph.length) blocks.push({ type: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  }

  function flushList() {
    if (list) blocks.push(list);
    list = null;
  }

  for (const line of String(text || "").split(/\r?\n/)) {
    if (/^\s*\x60{3}/.test(line)) {
      if (code !== null) {
        blocks.push({ type: "code", text: code.join("\n") });
        code = null;
      } else {
        flushParagraph();
        flushList();
        code = [];
      }
      continue;
    }
    if (code !== null) {
      code.push(line);
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(/^\s*#{1,6}\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", text: heading[1].trim() });
      continue;
    }
    const item = line.match(/^\s*([-*+]|\d+\.)\s+(.+)$/);
    if (item) {
      flushParagraph();
      const ordered = /^\d/.test(item[1]);
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { type: "list", ordered, items: [] };
      }
      list.items.push(item[2].trim());
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) {
      list.items[list.items.length - 1] += " " + line.trim();
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }

  flushParagraph();
  flushList();
  if (code !== null) blocks.push({ type: "code", text: code.join("\n") });
  return blocks;
}
