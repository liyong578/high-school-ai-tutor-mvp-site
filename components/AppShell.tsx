"use client";

import type { ReactNode } from "react";
import AppSidebar from "@/components/AppSidebar";
import BrandLogo from "@/components/BrandLogo";
import ReportChoiceConsistencyGuard from "@/components/ReportChoiceConsistencyGuard";
import ReportVoiceControls from "@/components/ReportVoiceControls";

type AppShellProps = {
  title?: string;
  children: ReactNode;
};

export default function AppShell({ title = "练会物化", children }: AppShellProps) {
  return (
    <div className="lh-app-shell">
      <style jsx global>{`
        @media (min-width: 1101px) {
          .lh-app-shell {
            grid-template-columns: 214px 1fr;
          }

          .lh-sidebar {
            gap: 18px;
            padding: 24px 12px;
          }

          .lh-side-link {
            gap: 10px;
            padding: 12px 10px;
          }

          .lh-side-card,
          .lh-student-card {
            padding: 12px;
          }
        }
      `}</style>
      <AppSidebar />
      <div className="lh-app-main">
        <header className="lh-header">
          <div className="lh-mobile-logo"><BrandLogo compact /></div>
          <h1>{title}</h1>
          <div className="lh-header-actions">
            <span>使用指南</span>
            <span className="lh-notice">消息</span>
            <span>同学你好</span>
          </div>
        </header>
        <main className="lh-content">
          <ReportChoiceConsistencyGuard />
          <ReportVoiceControls />
          {children}
        </main>
      </div>
    </div>
  );
}
