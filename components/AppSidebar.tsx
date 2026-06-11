"use client";

import Link from "next/link";
import BrandLogo from "@/components/BrandLogo";

const navItems = [
  { label: "练会物化", href: "/", icon: "物" },
  { label: "练习中心", href: "/analysis?subject=physics", icon: "练" },
  { label: "错题本", href: "/", icon: "错" },
  { label: "诊断报告", href: "/report", icon: "报" },
  { label: "知识图谱", href: "/", icon: "图" },
  { label: "学习数据", href: "/", icon: "数" },
  { label: "学情分析", href: "/", icon: "析" }
];

export default function AppSidebar() {
  return (
    <aside className="lh-sidebar">
      <BrandLogo />
      <nav className="lh-side-nav" aria-label="主导航">
        {navItems.map((item, index) => (
          <Link className={index === 0 ? "lh-side-link active" : "lh-side-link"} href={item.href} key={item.label}>
            <span>{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="lh-side-card">
        <strong>练会物化</strong>
        <p>AI错因陪练智能体</p>
      </div>
      <div className="lh-student-card">
        <span className="lh-avatar">高</span>
        <div>
          <strong>高二 · 学生</strong>
          <p>同学你好</p>
        </div>
      </div>
    </aside>
  );
}
