import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { getBrandConfig } from "@/lib/brand";

type HeaderLink = {
  href: string;
  label: string;
};

type BrandHeaderProps = {
  links?: HeaderLink[];
  brandAddon?: ReactNode;
};

const brandClusterStyle: CSSProperties = {
  alignItems: "center",
  display: "inline-flex",
  gap: 6,
  minWidth: 0
};

const brandAddonStyle: CSSProperties = {
  alignItems: "center",
  display: "inline-flex",
  flex: "0 0 auto",
  marginLeft: 2
};

export default function BrandHeader({ links = [], brandAddon }: BrandHeaderProps) {
  const brand = getBrandConfig();
  const shellStyle = { "--brand-color": brand.brandColor } as CSSProperties;

  return (
    <header className="topbar" style={shellStyle}>
      <div className="topbar-inner">
        <div className="brand-cluster" style={brandClusterStyle}>
          <Link className="brand" href="/">
            {brand.logoUrl ? (
              <img alt={brand.appName} className="brand-logo" src={brand.logoUrl} />
            ) : (
              <span className="brand-mark">AI</span>
            )}
            <span>{brand.appName}</span>
          </Link>
          {brandAddon ? <div className="brand-addon" style={brandAddonStyle}>{brandAddon}</div> : null}
        </div>
        {links.length ? (
          <nav className="nav-links">
            {links.map((link) => (
              <Link href={link.href} key={link.href}>{link.label}</Link>
            ))}
          </nav>
        ) : null}
      </div>
    </header>
  );
}
