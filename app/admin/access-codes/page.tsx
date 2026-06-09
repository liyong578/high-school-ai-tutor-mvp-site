import type { CSSProperties } from "react";
import BrandHeader from "@/components/BrandHeader";
import { getBrandConfig } from "@/lib/brand";
import AccessCodesClient from "./AccessCodesClient";

export default function AccessCodesPage() {
  const brand = getBrandConfig();
  const hasPassword = Boolean(process.env.ADMIN_PASSWORD || process.env.MODEL_TEST_PASSWORD);

  return (
    <main className="shell" style={{ "--brand-color": brand.brandColor } as CSSProperties}>
      <BrandHeader links={[{ href: "/", label: "首页" }, { href: "/admin/health-check", label: "健康检查" }]} />

      <div className="container">
        <div className="report-header">
          <div>
            <p className="eyebrow">内部工具</p>
            <h1>体验码和手机号次数管理</h1>
            <p className="lead">用于查询某个手机号在指定体验码下的使用情况，并给单个手机号设置可用次数上限。</p>
          </div>
        </div>

        {hasPassword ? (
          <AccessCodesClient />
        ) : (
          <section className="card panel">
            <h2>需要先配置管理员密码</h2>
            <p className="mistake">请在 Vercel 环境变量中配置 ADMIN_PASSWORD 或 MODEL_TEST_PASSWORD 后再访问此页面。</p>
          </section>
        )}
      </div>
    </main>
  );
}
