import Link from "next/link";
import ModelTestClient from "./ModelTestClient";

export default function ModelTestPage() {
  const hasPassword = Boolean(process.env.MODEL_TEST_PASSWORD);

  return (
    <main className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" href="/">
            <span className="brand-mark">AI</span>
            <span>高二物化错题陪练</span>
          </Link>
          <nav className="nav-links">
            <Link href="/">首页</Link>
            <Link href="/analysis">错题诊断</Link>
          </nav>
        </div>
      </header>

      <div className="container">
        <div className="report-header">
          <div>
            <p className="eyebrow">内部工具</p>
            <h1>模型讲解质量评测</h1>
            <p className="lead">用于内部对比不同模型在同一道物理/化学错题上的讲解质量，不面向学生使用。</p>
          </div>
        </div>

        {hasPassword ? (
          <ModelTestClient />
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
