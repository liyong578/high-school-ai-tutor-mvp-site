"use client";

import { Fragment, type ReactNode } from "react";
import { BlockMath, InlineMath } from "react-katex";
import styles from "./FormulaRenderer.module.css";

type FormulaRendererProps = {
  text?: string | null;
  inline?: boolean;
};

type InlineSegment = {
  type: "text" | "inlineMath" | "bold";
  content: string;
};

type Block =
  | { type: "paragraph"; content: string }
  | { type: "heading"; level: 3 | 4; content: string }
  | { type: "list"; items: string[] }
  | { type: "blockMath"; content: string };

const blockMathPattern = /^\s*\$\$([\s\S]+?)\$\$\s*$/;
const inlinePattern = /(\$[^$\n]+?\$|\*\*[^*]+?\*\*)/g;

export default function FormulaRenderer({ text, inline = false }: FormulaRendererProps) {
  const value = text || "";

  if (inline) return <>{renderInline(value, "inline-root")}</>;

  return <span className={styles.mathText}>{parseMarkdownBlocks(value).map(renderBlock)}</span>;
}

function parseMarkdownBlocks(value: string): Block[] {
  const normalized = value.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [{ type: "paragraph", content: "" }];

  const lines = normalized.split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let blockMathLines: string[] = [];
  let inBlockMath = false;

  function flushParagraph() {
    if (paragraph.length) {
      blocks.push({ type: "paragraph", content: paragraph.join("\n") });
      paragraph = [];
    }
  }

  function flushList() {
    if (listItems.length) {
      blocks.push({ type: "list", items: listItems });
      listItems = [];
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (inBlockMath) {
      blockMathLines.push(line);
      if (trimmed.endsWith("$$")) {
        const raw = blockMathLines.join("\n");
        blocks.push({ type: "blockMath", content: raw.replace(/^\s*\$\$/, "").replace(/\$\$\s*$/, "").trim() });
        blockMathLines = [];
        inBlockMath = false;
      }
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    if (trimmed.startsWith("$$") && !trimmed.endsWith("$$")) {
      flushParagraph();
      flushList();
      inBlockMath = true;
      blockMathLines = [line];
      continue;
    }

    const blockMathMatch = trimmed.match(blockMathPattern);
    if (blockMathMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: "blockMath", content: blockMathMatch[1].trim() });
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", level: headingMatch[1].length <= 2 ? 3 : 4, content: headingMatch[2] });
      continue;
    }

    const listMatch = trimmed.match(/^[-*]\s+(.+)$/) || trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (listMatch) {
      flushParagraph();
      listItems.push(listMatch[1]);
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  if (inBlockMath && blockMathLines.length) {
    paragraph.push(blockMathLines.join("\n"));
  }

  flushParagraph();
  flushList();

  return blocks.length ? blocks : [{ type: "paragraph", content: normalized }];
}

function renderBlock(block: Block, index: number): ReactNode {
  if (block.type === "blockMath") {
    return (
      <span className={styles.mathBlock} key={index}>
        <SafeBlockMath math={block.content} raw={`$$${block.content}$$`} />
      </span>
    );
  }

  if (block.type === "heading") {
    const headingClass = `${styles.heading} ${block.level === 4 ? styles.level4 : styles.level3}`;
    return <strong className={headingClass} key={index}>{renderInline(block.content, `heading-${index}`)}</strong>;
  }

  if (block.type === "list") {
    return (
      <ul className={styles.list} key={index}>
        {block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item, `li-${index}-${itemIndex}`)}</li>)}
      </ul>
    );
  }

  return <span className={styles.paragraph} key={index}>{renderInline(block.content, `p-${index}`)}</span>;
}

function renderInline(value: string, keyPrefix: string): ReactNode[] {
  const segments = parseInlineSegments(value);
  return segments.flatMap((segment, index) => {
    if (segment.type === "inlineMath") {
      const raw = `$${segment.content}$`;
      return [<SafeInlineMath key={`${keyPrefix}-${index}`} math={segment.content} raw={raw} />];
    }

    if (segment.type === "bold") {
      return [<strong key={`${keyPrefix}-${index}`}>{renderInline(segment.content, `${keyPrefix}-${index}-bold`)}</strong>];
    }

    return segment.content.split("\n").map((part, partIndex, parts) => (
      <Fragment key={`${keyPrefix}-${index}-${partIndex}`}>
        {part}
        {partIndex < parts.length - 1 ? <br /> : null}
      </Fragment>
    ));
  });
}

function parseInlineSegments(value: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let cursor = 0;

  for (const match of Array.from(value.matchAll(inlinePattern))) {
    const raw = match[0];
    const index = match.index || 0;

    if (index > cursor) segments.push({ type: "text", content: value.slice(cursor, index) });

    if (raw.startsWith("$") && raw.endsWith("$")) {
      segments.push({ type: "inlineMath", content: raw.slice(1, -1).trim() });
    } else {
      segments.push({ type: "bold", content: raw.slice(2, -2) });
    }

    cursor = index + raw.length;
  }

  if (cursor < value.length) segments.push({ type: "text", content: value.slice(cursor) });
  return segments.length ? segments : [{ type: "text", content: value }];
}

function SafeInlineMath({ math, raw }: { math: string; raw: string }) {
  return <InlineMath math={math} renderError={() => <span>{raw}</span>} />;
}

function SafeBlockMath({ math, raw }: { math: string; raw: string }) {
  return <BlockMath math={math} renderError={() => <span>{raw}</span>} />;
}
