import type { AccessCodeRecord, AuthSession, ReportRecordInput, VerifyAccessInput } from "@/lib/auth/types";

const CODE_KEY_PREFIX = "lianhui:access-code";
const REPORT_KEY_PREFIX = "lianhui:report";

type MemoryState = {
  codes: Map<string, AccessCodeRecord>;
  values: Map<string, string>;
};

const memoryState = getMemoryState();

export async function verifyAccessCode(input: VerifyAccessInput) {
  const phone = normalizePhone(input.phone);
  const studentName = input.studentName.trim();
  const grade = input.grade.trim();
  const code = input.code.trim().toUpperCase();

  if (!/^1\d{10}$/.test(phone)) {
    return { success: false, message: "请填写正确的 11 位手机号。" };
  }

  if (!studentName) {
    return { success: false, message: "请填写学生姓名。" };
  }

  if (!grade) {
    return { success: false, message: "请选择年级。" };
  }

  if (!code) {
    return { success: false, message: "请填写体验码。" };
  }

  const record = await getAccessCodeRecord(code);
  if (!record) {
    return { success: false, message: "体验码无效，请确认后重新输入。" };
  }

  const expiresAt = new Date(record.expires_at).getTime();
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return { success: false, message: "体验码已过期，请联系老师或机构获取新的体验码。" };
  }

  const usedCount = await getCodeUsedCount(record);
  if (usedCount >= record.max_uses) {
    return { success: false, message: "该体验码总次数已用完，请联系老师或机构补充次数。" };
  }

  const phoneUsedCount = await getPhoneUsedCount(code, phone);
  if (phoneUsedCount >= record.per_phone_limit) {
    return { success: false, message: "该手机号的体验次数已用完，请联系老师或机构开通更多次数。" };
  }

  const session: AuthSession = {
    phone,
    studentName,
    grade,
    code,
    organizationName: record.organization_name,
    issuedAt: Date.now()
  };

  return {
    success: true,
    message: "验证通过。",
    session,
    remainingUses: Math.min(record.max_uses - usedCount, record.per_phone_limit - phoneUsedCount)
  };
}

export async function assertCanUseDiagnosis(session: AuthSession) {
  const record = await getAccessCodeRecord(session.code);
  if (!record) {
    return { success: false, message: "体验码无效，请重新验证。" };
  }

  const expiresAt = new Date(record.expires_at).getTime();
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return { success: false, message: "体验码已过期，请联系老师或机构获取新的体验码。" };
  }

  const usedCount = await getCodeUsedCount(record);
  if (usedCount >= record.max_uses) {
    return { success: false, message: "该体验码总次数已用完，请联系老师或机构补充次数。" };
  }

  const phoneUsedCount = await getPhoneUsedCount(session.code, session.phone);
  if (phoneUsedCount >= record.per_phone_limit) {
    return { success: false, message: "该手机号的体验次数已用完，请联系老师或机构开通更多次数。" };
  }

  return { success: true, message: "可以诊断。" };
}

export async function recordSuccessfulDiagnosis(session: AuthSession, input: ReportRecordInput) {
  const record = await getAccessCodeRecord(session.code);
  if (!record) {
    throw new Error("体验码无效，无法扣减次数。");
  }

  const usedCount = await getCodeUsedCount(record);
  const phoneUsedCount = await getPhoneUsedCount(session.code, session.phone);
  await setValue(codeUsedKey(session.code), String(usedCount + 1));
  await setValue(phoneUsedKey(session.code, session.phone), String(phoneUsedCount + 1));

  const nextRecord = { ...record, used_count: usedCount + 1 };
  await setValue(codeRecordKey(session.code), JSON.stringify(nextRecord));

  const reportRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    created_at: new Date().toISOString(),
    phone: session.phone,
    student_name: session.studentName,
    grade: session.grade,
    code: session.code,
    organization_name: session.organizationName,
    subject: input.subject,
    question: input.question,
    report: input.report
  };

  await appendReportRecord(session.phone, reportRecord);
  return reportRecord;
}

async function getAccessCodeRecord(code: string) {
  const key = codeRecordKey(code);
  const stored = await getValue(key);
  if (stored) {
    return safeJsonParse<AccessCodeRecord>(stored);
  }

  const seeded = getSeedAccessCodes().find((item) => item.code.toUpperCase() === code.toUpperCase());
  if (!seeded) return null;

  const normalized: AccessCodeRecord = {
    ...seeded,
    code: seeded.code.toUpperCase(),
    used_count: seeded.used_count || 0
  };
  await setValue(key, JSON.stringify(normalized));
  return normalized;
}

async function getCodeUsedCount(record: AccessCodeRecord) {
  const stored = await getValue(codeUsedKey(record.code));
  if (stored) return Number(stored) || 0;
  return record.used_count || 0;
}

async function getPhoneUsedCount(code: string, phone: string) {
  const stored = await getValue(phoneUsedKey(code, phone));
  return stored ? Number(stored) || 0 : 0;
}

async function appendReportRecord(phone: string, reportRecord: unknown) {
  const key = `${REPORT_KEY_PREFIX}:${phone}`;
  const stored = await getValue(key);
  const records = stored ? safeJsonParse<unknown[]>(stored) || [] : [];
  records.unshift(reportRecord);
  await setValue(key, JSON.stringify(records.slice(0, 100)));
}

function getSeedAccessCodes(): AccessCodeRecord[] {
  const raw = process.env.EXPERIENCE_CODES_JSON || "[]";
  const parsed = safeJsonParse<AccessCodeRecord[]>(raw);
  if (!Array.isArray(parsed)) return [];

  return parsed
    .filter((item) => item?.code && item.max_uses > 0 && item.per_phone_limit > 0 && item.expires_at)
    .map((item) => ({
      code: item.code.toUpperCase(),
      max_uses: Number(item.max_uses),
      used_count: Number(item.used_count || 0),
      per_phone_limit: Number(item.per_phone_limit),
      expires_at: item.expires_at,
      organization_name: item.organization_name || "练会内测"
    }));
}

async function getValue(key: string) {
  if (hasKvConfig()) {
    const result = await kvCommand<string | null>(["GET", key]);
    return result || null;
  }

  return memoryState.values.get(key) || null;
}

async function setValue(key: string, value: string) {
  if (hasKvConfig()) {
    await kvCommand(["SET", key, value]);
    return;
  }

  memoryState.values.set(key, value);
}

async function kvCommand<T = unknown>(command: unknown[]) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error("缺少 KV_REST_API_URL 或 KV_REST_API_TOKEN。生产环境需要配置 KV 才能稳定记录次数。 ");
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(command)
  });

  const data = await response.json().catch(() => null) as { result?: T; error?: string } | null;
  if (!response.ok || data?.error) {
    throw new Error(data?.error || "KV 存储请求失败。");
  }

  return data?.result as T;
}

function hasKvConfig() {
  return Boolean((process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) && (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN));
}

function codeRecordKey(code: string) {
  return `${CODE_KEY_PREFIX}:${code.toUpperCase()}`;
}

function codeUsedKey(code: string) {
  return `${CODE_KEY_PREFIX}:${code.toUpperCase()}:used_count`;
}

function phoneUsedKey(code: string, phone: string) {
  return `${CODE_KEY_PREFIX}:${code.toUpperCase()}:phone:${phone}:used_count`;
}

function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

function safeJsonParse<T>(text: string) {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function getMemoryState(): MemoryState {
  const globalState = globalThis as typeof globalThis & { __lianhuiAuthMemory?: MemoryState };
  if (!globalState.__lianhuiAuthMemory) {
    globalState.__lianhuiAuthMemory = { codes: new Map(), values: new Map() };
  }
  return globalState.__lianhuiAuthMemory;
}
