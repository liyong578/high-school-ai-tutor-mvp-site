"use client";

const tools = ["公式定理库", "知识点微课", "典型例题", "提问解惑"];

export default function ToolboxCard() {
  return (
    <section className="lh-card lh-toolbox-card">
      <div className="lh-section-head">
        <h2>学习工具箱</h2>
        <p>把错因、概念和训练连起来</p>
      </div>
      <div className="lh-toolbox-grid">
        {tools.map((tool) => (
          <div className="lh-tool-item" key={tool}>
            <span>{tool.slice(0, 1)}</span>
            <strong>{tool}</strong>
          </div>
        ))}
      </div>
      <style jsx global>{`
        .lh-toolbox-card {
          padding: 16px !important;
        }
        .lh-toolbox-card .lh-section-head {
          margin-bottom: 10px;
        }
        .lh-toolbox-card .lh-section-head h2 {
          font-size: 20px;
          margin-bottom: 4px;
        }
        .lh-toolbox-card .lh-section-head p {
          line-height: 1.4;
        }
        .lh-toolbox-card .lh-toolbox-grid {
          gap: 8px;
        }
        .lh-toolbox-card .lh-tool-item {
          gap: 10px;
          min-height: 44px;
          padding: 10px 12px;
        }
        .lh-toolbox-card .lh-tool-item span {
          border-radius: 7px;
          height: 28px;
          width: 28px;
        }
        @media (max-width: 760px) {
          .lh-toolbox-card {
            padding: 14px !important;
          }
          .lh-toolbox-card .lh-section-head {
            margin-bottom: 8px;
          }
          .lh-toolbox-card .lh-toolbox-grid {
            gap: 8px;
          }
          .lh-toolbox-card .lh-tool-item {
            min-height: 42px;
            padding: 9px 10px;
          }
        }
      `}</style>
    </section>
  );
}
