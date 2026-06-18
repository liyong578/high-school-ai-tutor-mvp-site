export type OrgWhiteLabelSettings = {
  institutionName: string;
  institutionLogoUrl: string;
  teacherName: string;
  contactPhone: string;
  brandColor: string;
  reportFooterText: string;
};

export const ORG_WHITE_LABEL_STORAGE_KEY = "lianhuiOrgWhiteLabelSettings";

export const defaultOrgWhiteLabelSettings: OrgWhiteLabelSettings = {
  institutionName: "XX教育",
  institutionLogoUrl: "",
  teacherName: "李老师",
  contactPhone: "13800000000",
  brandColor: "#2563eb",
  reportFooterText: "本报告由任课老师结合学生错题情况生成，建议家长配合同类训练持续观察。"
};

export function getOrgBrandConfig(): OrgWhiteLabelSettings {
  if (typeof window === "undefined") return defaultOrgWhiteLabelSettings;

  try {
    const stored = window.localStorage.getItem(ORG_WHITE_LABEL_STORAGE_KEY);
    if (!stored) return defaultOrgWhiteLabelSettings;
    return normalizeOrgWhiteLabelSettings(JSON.parse(stored) as Partial<OrgWhiteLabelSettings>);
  } catch {
    return defaultOrgWhiteLabelSettings;
  }
}

export function saveOrgBrandConfig(value: Partial<OrgWhiteLabelSettings>): OrgWhiteLabelSettings {
  const normalized = normalizeOrgWhiteLabelSettings(value);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(ORG_WHITE_LABEL_STORAGE_KEY, JSON.stringify(normalized));
  }
  return normalized;
}

export function clearOrgBrandConfig() {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(ORG_WHITE_LABEL_STORAGE_KEY);
  }
  return defaultOrgWhiteLabelSettings;
}

export function normalizeOrgWhiteLabelSettings(value: Partial<OrgWhiteLabelSettings> | null | undefined): OrgWhiteLabelSettings {
  return {
    institutionName: normalizeText(value?.institutionName, defaultOrgWhiteLabelSettings.institutionName),
    institutionLogoUrl: normalizeText(value?.institutionLogoUrl, defaultOrgWhiteLabelSettings.institutionLogoUrl),
    teacherName: normalizeText(value?.teacherName, defaultOrgWhiteLabelSettings.teacherName),
    contactPhone: normalizeText(value?.contactPhone, defaultOrgWhiteLabelSettings.contactPhone),
    brandColor: normalizeBrandColor(value?.brandColor),
    reportFooterText: normalizeText(value?.reportFooterText, defaultOrgWhiteLabelSettings.reportFooterText)
  };
}

function normalizeText(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function normalizeBrandColor(value: unknown) {
  if (typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim())) return value.trim();
  return defaultOrgWhiteLabelSettings.brandColor;
}
