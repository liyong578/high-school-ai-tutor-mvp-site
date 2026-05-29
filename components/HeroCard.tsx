"use client";

import Link from "next/link";

export default function HeroCard() {
  return (
    <section className="lh-hero-card">
      <div className="lh-hero-copy">
        <p className="lh-kicker">练会物化 · AI错因陪练系统</p>
        <h2>不是搜答案，<br />而是陪你把错题真正练会</h2>
        <p>拍照识题｜错因诊断｜同类题陪练｜家长可读报告</p>
        <div className="lh-hero-points">
          <span>AI错因诊断：精准定位问题根源</span>
          <span>个性化练习：针对薄弱点强化</span>
          <span>学情追踪：持续进步看得见</span>
        </div>
        <Link className="lh-primary-button" href="/analysis?subject=physics">开始诊断</Link>
      </div>
      <div className="lh-hero-visual" aria-hidden="true">
        <div className="lh-float-card one" />
        <div className="lh-float-card two" />
        <div className="lh-big-check" />
      </div>
    </section>
  );
}
