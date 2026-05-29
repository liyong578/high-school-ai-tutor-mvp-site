"use client";

import Link from "next/link";

type BrandLogoProps = {
  compact?: boolean;
};

export default function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <Link className={compact ? "lh-logo compact" : "lh-logo"} href="/">
      <span className="lh-logo-icon" aria-hidden="true">
        <span className="lh-logo-lines" />
        <span className="lh-logo-check" />
      </span>
      <span className="lh-logo-text">
        <strong>练会</strong>
        {!compact ? <small>AI错因陪练系统</small> : null}
      </span>
    </Link>
  );
}
