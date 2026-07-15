import type { CSSProperties } from "react";
import BrandHeader from "@/components/BrandHeader";
import ReportVoiceControls from "@/components/ReportVoiceControls";
import { getBrandConfig } from "@/lib/brand";
import ReportClient from "./ReportClient";
import styles from "./report-page.module.css";

export default function ReportPage() {
  const brand = getBrandConfig();

  return (
    <main className={`shell ${styles.reportShell}`} style={{ "--brand-color": brand.brandColor } as CSSProperties}>
      <BrandHeader brandAddon={<ReportVoiceControls />} links={[{ href: "/analysis?subject=physics", label: "再诊断一题" }]} />
      <ReportClient />
    </main>
  );
}
