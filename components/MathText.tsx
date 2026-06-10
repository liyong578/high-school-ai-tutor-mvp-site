"use client";

import { Fragment, type ReactNode } from "react";
import { BlockMath, InlineMath } from "react-katex";

type MathTextProps = {
  text?: string | null;
  inline?: boolean;
};

type Segment = {
  type: "text" | "inlineMath" | "blockMath";
  content: string;
};

const mathPattern = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

export default function MathText({ text, inline = false }: MathTextProps) {
  const value = text || "";
  const segments = parseMathSegments(value);
  const rendered = segments.map((segment, index) => renderSegment(segment, index));

  if (inline) return <>{rendered}</>;

  return <span className="lh-math-text">{rendered}</span>;
}

function parseMathSegments(value: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;

  for (const match of value.matchAll(mathPattern)) {
    const raw = match[0];
    const index = match.index || 0;

    if (index > cursor) {
      segments.push({ type: "text", content: value.slice(cursor, index) });
    }

    if (raw.startsWith("$$") && raw.endsWith("$$")) {
      segments.push({ type: "blockMath", content: raw.slice(2, -2).trim() });
    } else {
      segments.push({ type: "inlineMath", content: raw.slice(1, -1).trim() });
    }

    cursor = index + raw.length;
  }

  if (cursor < value.length) {
    segments.push({ type: "text", content: value.slice(cursor) });
  }

  return segments.length > 0 ? segments : [{ type: "text", content: value }];
}

function renderSegment(segment: Segment, index: number): ReactNode {
  if (segment.type === "inlineMath") {
    return <InlineMath key={index} math={segment.content} renderError={() => <span>{segment.content}</span>} />;
  }

  if (segment.type === "blockMath") {
    return <BlockMath key={index} math={segment.content} renderError={() => <span>{segment.content}</span>} />;
  }

  return segment.content.split("\n").map((part, partIndex, parts) => (
    <Fragment key={`${index}-${partIndex}`}>
      {part}
      {partIndex < parts.length - 1 ? <br /> : null}
    </Fragment>
  ));
}
