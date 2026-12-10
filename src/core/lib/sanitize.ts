const TAGS = new Set(["P", "BR", "H1", "H2", "H3", "STRONG", "B", "EM", "I", "U", "S", "UL", "OL", "LI", "A", "IMG", "SPAN", "DIV", "FONT", "BLOCKQUOTE", "HR"]);
const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)|[a-zA-Z]+)$/;

/** پاک‌سازی HTML یادداشت‌ها: فقط تگ‌ها و ویژگی‌های امن مجاز هستند */
export function sanitizeHtml(html: string): string {
  if (typeof DOMParser === "undefined") return html.replace(/<[^>]*>/g, "");
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      if (!TAGS.has(child.tagName)) {
        if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED"].includes(child.tagName)) { child.remove(); continue; }
        walk(child);
        child.replaceWith(...Array.from(child.childNodes));
        continue;
      }
      for (const a of Array.from(child.attributes)) {
        const n = a.name.toLowerCase();
        const v = a.value;
        let ok = false;
        if (n === "href" && child.tagName === "A") ok = /^(https?:|mailto:)/i.test(v.trim());
        else if (n === "src" && child.tagName === "IMG") ok = /^(data:image\/(png|jpe?g|gif|webp);base64,|https?:)/i.test(v.trim());
        else if (n === "data-check") ok = v === "true" || v === "false" || v === "";
        else if (n === "color" && child.tagName === "FONT") ok = COLOR_RE.test(v);
        else if (n === "style") {
          const m = v.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
          if (m && COLOR_RE.test(m[1].trim())) { child.setAttribute("style", `color:${m[1].trim()}`); continue; }
        } else if (n === "alt") ok = true;
        if (!ok) child.removeAttribute(a.name);
      }
      if (child.tagName === "A") { child.setAttribute("target", "_blank"); child.setAttribute("rel", "noopener noreferrer"); }
      walk(child);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

export const stripHtml = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
