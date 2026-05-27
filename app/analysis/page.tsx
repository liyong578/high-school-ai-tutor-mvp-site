import type { CSSProperties } from "react";
import AnalysisClient from "./AnalysisClient";
import BrandHeader from "@/components/BrandHeader";
import { getBrandConfig } from "@/lib/brand";

export default function AnalysisPage() {
  const brand = getBrandConfig();

  return (
    <main className="shell" style={{ "--brand-color": brand.brandColor } as CSSProperties}>
      <BrandHeader links={[{ href: "/", label: "首页" }, { href: "/report", label: "错题诊断报告" }]} />
      <AnalysisClient />
    </main>
  );
}
