import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ExternalLink, RichText } from "@/components/ui/rich-text";

const render = (text: string) => renderToStaticMarkup(<RichText text={text} />);

describe("rendering untrusted text", () => {
  test("HTML is shown as text, never interpreted", () => {
    const html = render('<script>alert(1)</script><img src=x onerror="alert(2)">');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  test("only http(s) links become anchors, with safe rel and target", () => {
    const html = render("See https://example.org/paper and javascript:alert(1) and data:text/html,x");
    expect(html).toContain('href="https://example.org/paper"');
    expect(html).toMatch(/rel="[^"]*noopener[^"]*"/);
    expect(html).toMatch(/rel="[^"]*nofollow[^"]*"/);
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('href="data:');
  });

  test("lists and paragraphs are formatted", () => {
    const html = render("First paragraph\n\n- one\n- two\n\n1. alpha\n2. beta");
    expect(html).toContain("<ul>");
    expect(html).toContain("<ol>");
    expect((html.match(/<li>/g) ?? []).length).toBe(4);
  });

  test("ExternalLink refuses unsafe URLs", () => {
    const unsafe = renderToStaticMarkup(<ExternalLink href="javascript:alert(1)">click</ExternalLink>);
    expect(unsafe).not.toContain("href");
    expect(unsafe).toContain("click");
    const safe = renderToStaticMarkup(<ExternalLink href="https://example.org">ok</ExternalLink>);
    expect(safe).toContain('href="https://example.org');
  });
});
