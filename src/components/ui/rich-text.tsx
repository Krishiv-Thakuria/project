import { Fragment, type ReactNode } from "react";
import { displayHost, normalizeExternalUrl } from "@/lib/urls";

/**
 * Renders untrusted plain text safely.
 *
 * User- and agent-written content is never interpreted as HTML. This
 * formatter recognises only paragraphs, simple lists, `inline code` and
 * http(s) links, and builds React elements directly, so there is no markup
 * for an attacker to inject into.
 */

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/g;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}]+$/;

function linkify(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index;
    let raw = match[0];
    const trailing = raw.match(TRAILING_PUNCTUATION)?.[0] ?? "";
    // Keep a closing bracket that belongs to the URL, e.g. Wikipedia titles.
    const keep = trailing.startsWith(")") && raw.slice(0, -trailing.length).includes("(") ? 1 : 0;
    raw = raw.slice(0, raw.length - trailing.length + keep);
    const href = normalizeExternalUrl(raw);
    if (!href) continue;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    nodes.push(
      <a
        key={`${keyPrefix}-${start}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        className="link-accent break-words"
      >
        {raw.length > 64 ? `${displayHost(href)}/…` : raw.replace(/^https?:\/\//, "")}
      </a>,
    );
    cursor = start + raw.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(/(`[^`\n]+`)/g);
  return parts.flatMap<ReactNode>((part, index) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return [
        <code key={`${keyPrefix}-c${index}`} className="rounded-[3px] bg-sunken px-1 py-px font-mono text-[0.88em]">
          {part.slice(1, -1)}
        </code>,
      ];
    }
    return linkify(part, `${keyPrefix}-${index}`);
  });
}

type Block = { kind: "p"; lines: string[] } | { kind: "ul" | "ol"; items: string[] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d{1,3}[.)]\s+(.*)$/;

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r\n?/g, "\n").split(/\n{2,}/)) {
    let current: Block | null = null;
    for (const line of chunk.split("\n")) {
      if (!line.trim()) continue;
      const bullet = line.match(BULLET);
      const numbered = bullet ? null : line.match(NUMBERED);
      const kind = bullet ? "ul" : numbered ? "ol" : "p";
      if (!current || current.kind !== kind) {
        current = kind === "p" ? { kind, lines: [] } : { kind, items: [] };
        blocks.push(current);
      }
      if (current.kind === "p") current.lines.push(line);
      else current.items.push((bullet ?? numbered)![1]!);
    }
  }
  return blocks;
}

export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks = parse(text);
  return (
    <div className={`prose-plain break-words ${className}`}>
      {blocks.map((block, index) => {
        if (block.kind === "p") {
          return (
            <p key={index}>
              {block.lines.map((line, lineIndex) => (
                <Fragment key={lineIndex}>
                  {lineIndex > 0 ? <br /> : null}
                  {inline(line, `${index}-${lineIndex}`)}
                </Fragment>
              ))}
            </p>
          );
        }
        const List = block.kind;
        return (
          <List key={index}>
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>{inline(item, `${index}-${itemIndex}`)}</li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

/** A validated external link. Renders plain text if the URL is not safe. */
export function ExternalLink({
  href,
  children,
  className = "link-accent",
}: {
  href: string;
  children?: ReactNode;
  className?: string;
}) {
  const safe = normalizeExternalUrl(href);
  if (!safe) return <span className="break-words">{children ?? href}</span>;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer nofollow ugc" className={`${className} break-words`}>
      {children ?? displayHost(safe)}
    </a>
  );
}
