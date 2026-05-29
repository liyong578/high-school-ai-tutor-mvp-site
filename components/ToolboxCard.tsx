"use client";

const tools = ["公式定理库", "知识点微课", "典型例题", "错因本", "提问解惑"];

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
    </section>
  );
}
