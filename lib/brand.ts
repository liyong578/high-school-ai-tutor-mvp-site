export type BrandConfig = {
  appName: string;
  appSubtitle: string;
  appDescription: string;
  logoUrl: string;
  brandColor: string;
  contactWechat: string;
  contactPhone: string;
};

export function getBrandConfig(): BrandConfig {
  return {
    appName: process.env.APP_NAME || "练会物化",
    appSubtitle: process.env.APP_SUBTITLE || "不是搜答案，而是陪你把错题真正练会",
    appDescription:
      process.env.APP_DESCRIPTION ||
      "拍照识题｜错因诊断｜同类题陪练｜家长可读报告",
    logoUrl: process.env.BRAND_LOGO_URL || "",
    brandColor: process.env.BRAND_COLOR || "#2563EB",
    contactWechat: process.env.CONTACT_WECHAT || "",
    contactPhone: process.env.CONTACT_PHONE || ""
  };
}
