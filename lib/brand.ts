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
    appName: process.env.APP_NAME || "高二物化错题陪练",
    appSubtitle: process.env.APP_SUBTITLE || "不是搜答案，而是陪你把错题真正练会。",
    appDescription:
      process.env.APP_DESCRIPTION ||
      "面向高二学生，专注物理和化学错题诊断：先找错因，再讲概念，再拆步骤，最后练同类题，并生成家长也能看懂的学习报告。",
    logoUrl: process.env.BRAND_LOGO_URL || "",
    brandColor: process.env.BRAND_COLOR || "#101828",
    contactWechat: process.env.CONTACT_WECHAT || "",
    contactPhone: process.env.CONTACT_PHONE || ""
  };
}
