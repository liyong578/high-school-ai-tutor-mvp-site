"use client";

import type { ReactNode } from "react";
import AppSidebar from "@/components/AppSidebar";
import BrandLogo from "@/components/BrandLogo";

type AppShellProps = {
  title?: string;
  children: ReactNode;
};

export default function AppShell({ title = "练会物化", children }: AppShellProps) {
  return (
    <div className="lh-app-shell">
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
        <main className="lh-content">{children}</main>
      </div>
    </div>
  );
}
