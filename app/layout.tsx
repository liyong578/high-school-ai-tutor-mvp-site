import type { Metadata } from "next";
import { getBrandConfig } from "@/lib/brand";
import "./globals.css";

const brand = getBrandConfig();

export const metadata: Metadata = {
  title: brand.appName,
  description: brand.appDescription
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
