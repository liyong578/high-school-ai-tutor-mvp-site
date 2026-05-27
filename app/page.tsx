import Link from "next/link";
import { getBrandConfig } from "@/lib/brand";

const subjects = [
  {
    href: "/physics",
    title: "物理错题陪练",
    icon: "力",
    className: "physics",
    desc: "聚焦研究对象、受力分析、运动过程、能量关系、电场磁场和电路错题。",
    tags: ["研究对象", "受力分析", "方向判断", "能量关系"]
  },
  {
    href: "/chemistry",
    title: "化学错题陪练",
    icon: "化",
    className: "chemistry",
    desc: "聚焦平衡移动、电极判断、离子关系、氧化还原、方程式和实验现象错题。",
    tags: ["平衡移动", "电极判断", "离子关系", "实验现象"]
  }
];

const sellingPoints = ["输入一道错题", "AI 找出错因", "一步步讲清思路", "生成同类题训练", "给出家长一句话报告"];

const modelStatus = [
  { name: "Mock", status: "已支持" },
  { name: "DeepSeek", status: "已支持真实 API" },
  { name: "Kimi / Moonshot", status: "已支持真实 API，缺 Key 自动 Mock" },
  { name: "OpenAI", status: "已支持真实 API" },
  { name: "BestOpenAPI", status: "OpenAI-compatible，需配置 Base URL" },
  { name: "通义千问", status: "预留接口" },
  { name: "豆包", status: "预留接口" },
  { name: "智谱", status: "预留接口" },
  { name: "腾讯混元", status: "预留接口" },
  { name: "Claude", status: "预留接口" },
  { name: "Gemini", status: "预留接口" }
];

export default function HomePage() {
  const brand = getBrandConfig();

  return (
    <main className="shell" style={{ "--brand-color": brand.brandColor } as React.CSSProperties}>
      <Header />
      <div className="container">
        <section className="hero">
          <div>
            <p className="eyebrow">高二物化 · 错题诊断 · 同类训练</p>
            <h1>{brand.appName}</h1>
            <p className="lead">{brand.appSubtitle}</p>
            <p className="lead" style={{ marginTop: 12, fontSize: 16 }}>{brand.appDescription}</p>
            <div className="subject-grid">
              {subjects.map((subject) => (
                <Link className="card subject-card" href={subject.href} key={subject.title}>
                  <div className="subject-title">
                    <span className={`subject-icon ${subject.className}`}>{subject.icon}</span>
                    {subject.title}
                  </div>
                  <p className="lead" style={{ fontSize: 15 }}>{subject.desc}</p>
                  <div className="tag-list">
                    {subject.tags.map((tag) => (
                      <span className="tag" key={tag}>{tag}</span>
                    ))}
                  </div>
                  <span className="button secondary">开始错题诊断</span>
                </Link>
              ))}
            </div>
          </div>
          <aside className="card flow-card">
            <h2>一份错题诊断，会做这些事</h2>
            <div className="flow-list">
              {sellingPoints.map((item, index) => (
                <div className="flow-item" key={item}>
                  <span className="number">{index + 1}</span>
                  <strong>{item}</strong>
                </div>
              ))}
            </div>
            {(brand.contactWechat || brand.contactPhone) ? (
              <div className="hint-box" style={{ marginTop: 18 }}>
                {brand.contactWechat ? <p>微信：{brand.contactWechat}</p> : null}
                {brand.contactPhone ? <p>电话：{brand.contactPhone}</p> : null}
              </div>
            ) : null}
          </aside>
        </section>

        <details className="card model-panel">
          <summary>模型适配状态</summary>
          <p className="lead" style={{ fontSize: 14, marginTop: 12 }}>后端保留多模型 provider，可按 Vercel 环境变量切换。</p>
          <div className="model-grid" style={{ marginTop: 16 }}>
            {modelStatus.map((model) => (
              <div className="model-item" key={model.name}>
                <strong>{model.name}</strong>
                <span>{model.status}</span>
              </div>
            ))}
          </div>
        </details>
      </div>
    </main>
  );
}

function Header() {
  const brand = getBrandConfig();

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand" href="/">
          {brand.logoUrl ? <img alt={brand.appName} src={brand.logoUrl} style={{ borderRadius: 8, height: 32, objectFit: "contain", width: 32 }} /> : <span className="brand-mark">AI</span>}
          <span>{brand.appName}</span>
        </Link>
        <nav className="nav-links">
          <Link href="/analysis?subject=physics">物理错题</Link>
          <Link href="/analysis?subject=chemistry">化学错题</Link>
        </nav>
      </div>
    </header>
  );
}
