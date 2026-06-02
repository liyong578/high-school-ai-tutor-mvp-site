import type { CSSProperties } from "react";
import BrandHeader from "@/components/BrandHeader";
import { getBrandConfig } from "@/lib/brand";
import HealthCheckClient from "./HealthCheckClient";

export default function HealthCheckPage() {
  const brand = getBrandConfig();
  const hasPassword = Boolean(process.env.MODEL_TEST_PASSWORD);

  return (
    <main className="shell" style={{ "--brand-color": brand.brandColor } as CSSProperties}>
      <BrandHeader links={[{ href: "/", label: "首页" }, { href: "/admin/model-test", label: "模型评测" }]} />

      <div className="container">
        <div className="report-header">
          <div>
            <p className="eyebrow">内部工具</p>
            <h1>练会系统健康检查</h1>
            <p className="lead">用于排查 Vercel 后端到 BestOpenAPI / 怪兽API 的环境变量、接口地址、文字模型和视觉模型连通性。</p>
          </div>
        </div>

        {hasPassword ? (
          <HealthCheckClient />
        ) : (
          <section className="card panel">
            <h2>需要先配置环境变量</h2>
            <p className="mistake">请在 Vercel 环境变量中配置 MODEL_TEST_PASSWORD 后再访问此页面。</p>
          </section>
        )}
      </div>
    </main>
  );
}
