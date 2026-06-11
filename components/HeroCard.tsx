"use client";

export default function HeroCard() {
  function scrollToUploadArea() {
    const target = document.getElementById("diagnosis-upload-area") || document.querySelector(".lh-upload-card, .lh-upload-home-card");
    target?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <section className="lh-hero-card">
      <div className="lh-hero-copy">
        <p
          className="lh-kicker"
          style={{
            alignItems: "center",
            background: "linear-gradient(90deg, #047857 0%, #10B981 48%, #2563EB 100%)",
            backgroundClip: "text",
            WebkitBackgroundClip: "text",
            color: "transparent",
            display: "inline-flex",
            fontSize: "clamp(18px, 4.4vw, 26px)",
            fontWeight: 950,
            gap: "8px",
            letterSpacing: "0.2px",
            lineHeight: 1.15,
            marginBottom: "12px",
            textShadow: "0 10px 28px rgba(16, 185, 129, 0.16)",
            whiteSpace: "nowrap"
          }}
        >
          <span
            aria-hidden="true"
            style={{
              background: "linear-gradient(180deg, #10B981 0%, #34D399 52%, #2563EB 100%)",
              borderRadius: "999px",
              boxShadow: "0 8px 18px rgba(16, 185, 129, 0.28)",
              display: "inline-block",
              flex: "0 0 auto",
              height: "30px",
              width: "9px"
            }}
          />
          练会物化 · AI错因陪练智能体
        </p>
        <h2 style={{ fontSize: "28px", lineHeight: 1.28 }}>
          不是搜答案，
          <br />
          而是陪你把错题真正练会
        </h2>
        <p>拍照识题｜错因诊断｜同类题陪练｜家长可读报告</p>
        <div className="lh-hero-points">
          <span>AI错因诊断：精准定位问题根源</span>
          <span>个性化练习：针对薄弱点强化</span>
          <span>学情追踪：持续进步看得见</span>
        </div>
        <button className="lh-primary-button" onClick={scrollToUploadArea} type="button">
          开始诊断
        </button>
      </div>
      <div className="lh-hero-visual" aria-hidden="true">
        <div className="lh-float-card one" />
        <div className="lh-float-card two" />
        <div className="lh-big-check" />
      </div>
    </section>
  );
}
