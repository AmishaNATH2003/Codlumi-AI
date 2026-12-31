export const REACT_PREVIEW_MAX_SOURCE = 16000;
export const REACT_PREVIEW_SCENARIOS = ["success", "http-error"];
const tags = new Set(["div", "section", "article", "main", "header", "footer", "p", "span", "ul", "ol", "li", "h1", "h2", "h3", "h4", "strong", "em", "small", "code", "pre", "br", "hr", "button"]);

export function validateReactPreview(source, scenario) {
  if (typeof source !== "string" || !source.trim() || source.length > REACT_PREVIEW_MAX_SOURCE || source.includes("\0")) {
    throw new Error("Enter a React component of at most 16,000 characters.");
  }
  if (!REACT_PREVIEW_SCENARIOS.includes(scenario)) throw new Error("Unknown mock API scenario.");
}

// No candidate-controlled DOM attributes, CSS, links, HTML, or event handlers.
// Also used at the presentation boundary; a worker result is not trusted.
export function normalizeReactTree(tree) {
  let nodes = 0;
  let truncated = false;
  function visit(value, depth) {
    if (value == null || typeof value === "boolean") return [];
    if (nodes >= 100 || depth > 8) {
      truncated = true;
      return [];
    }
    nodes += 1;
    if (Array.isArray(value)) {
      const result = [];
      for (const item of value.slice(0, 100)) {
        result.push(...visit(item, depth + 1));
        if (nodes >= 100) break;
      }
      if (value.length > 100 || nodes >= 100) truncated = true;
      return result;
    }
    if (typeof value === "string" || typeof value === "number") {
      const text = String(value);
      if (text.length > 300) truncated = true;
      return [text.slice(0, 300)];
    }
    if (typeof value !== "object") return [];
    const rawTag = value.type || value.tag;
    const tag = typeof rawTag === "string" && tags.has(rawTag) ? rawTag : "div";
    const children = tag === "hr" || tag === "br" ? [] : visit(value.children, depth + 1);
    return [{ tag, children }];
  }
  return { nodes: visit(tree, 0), truncated };
}
