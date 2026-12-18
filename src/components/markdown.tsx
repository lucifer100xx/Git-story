"use client";

import * as React from "react";

/**
 * Renders untrusted Markdown (release notes) safely:
 * marked converts it to HTML, DOMPurify strips scripts, event handlers,
 * iframes, forms and non-http(s) URLs, and every link opens in a new tab
 * without referrer or opener. Rendering happens only in the browser, where
 * DOMPurify has a real DOM to work with.
 */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const [html, setHtml] = React.useState<string | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [{ marked }, { default: DOMPurify }] = await Promise.all([import("marked"), import("dompurify")]);
      const raw = await marked.parse(source.slice(0, 60_000), { gfm: true, breaks: false, async: true });
      DOMPurify.addHook("afterSanitizeAttributes", (node) => {
        if (node.tagName === "A") {
          const href = node.getAttribute("href") ?? "";
          if (href.startsWith("/")) node.setAttribute("href", `https://github.com${href}`);
          node.setAttribute("target", "_blank");
          node.setAttribute("rel", "noopener noreferrer nofollow");
        }
        if (node.tagName === "IMG") {
          const src = node.getAttribute("src") ?? "";
          if (!/^https:\/\//.test(src)) node.removeAttribute("src");
          node.setAttribute("loading", "lazy");
          node.setAttribute("referrerpolicy", "no-referrer");
        }
      });
      const clean = DOMPurify.sanitize(raw, {
        ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|\/(?!\/)|#)/i,
        FORBID_TAGS: ["style", "iframe", "form", "input", "button", "textarea", "select", "object", "embed", "svg", "math"],
        FORBID_ATTR: ["style", "class", "id"],
      });
      DOMPurify.removeAllHooks();
      if (!cancelled) setHtml(clean);
    })();
    return () => {
      cancelled = true;
    };
  }, [source]);
  if (html === null) return <p className="text-sm text-muted-foreground">Loading notes…</p>;
  // Sanitized above with DOMPurify.
  return <div className={`prose-notes ${className ?? ""}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
