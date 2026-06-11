"use client";

import Link from "next/link";

type BrandLogoProps = {
  compact?: boolean;
};

export default function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <Link
      className={compact ? "lh-logo compact" : "lh-logo"}
      href="/"
      style={compact ? {
        background: "linear-gradient(135deg, rgba(239, 246, 255, 0.96) 0%, rgba(236, 253, 245, 0.88) 100%)",
        border: "1px solid rgba(191, 219, 254, 0.9)",
        borderRadius: "14px",
        boxShadow: "0 10px 24px rgba(37, 99, 235, 0.12)",
        gap: "10px",
        minWidth: "132px",
        padding: "6px 12px 6px 6px"
      } : undefined}
    >
      <span
        className="lh-logo-icon"
        aria-hidden="true"
        style={compact ? { height: "40px", width: "40px" } : undefined}
      >
        <span className="lh-logo-lines" />
        <span className="lh-logo-check" />
      </span>
      <span
        className="lh-logo-text"
        style={compact ? {
          alignItems: "center",
          display: "inline-flex",
          gap: "8px"
        } : undefined}
      >
        <strong
          style={compact ? {
            color: "#08245c",
            fontSize: "28px",
            letterSpacing: "0.5px",
            lineHeight: 1
          } : undefined}
        >练会</strong>
        {compact ? (
          <span
            aria-hidden="true"
            style={{
              background: "linear-gradient(90deg, #10B981 0%, #34D399 100%)",
              borderRadius: "999px",
              display: "inline-block",
              height: "5px",
              transform: "rotate(-16deg)",
              width: "18px"
            }}
          />
        ) : null}
        {!compact ? <small>AI错因陪练智能体</small> : null}
      </span>
    </Link>
  );
}
