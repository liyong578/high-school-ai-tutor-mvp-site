import type { AuthSession, ReportRecordInput, VerifyAccessInput } from "@/lib/auth/types";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

type ExperienceCodeRow = {
  id: string;
  code: string;
  organization_name: string | null;
  max_uses: number;
  used_count: number;
  per_phone_limit: number;
  expires_at: string | null;
  is_active: boolean;
  local_fallback?: boolean;
};

type PhoneQuotaOverrideRow = {
  max_uses: number;
};

type AccessValidation = {
  success: boolean;
  message: string;
  record?: ExperienceCodeRow;
  usedCount?: number;
  phoneUsedCount?: number;
  effectivePhoneLimit?: number;
};

const DEFAULT_ORGANIZATION_NAME = "练会内测";
const DEFAULT_CODE_MAX_USES = 9999;
const DEFAULT_PHONE_LIMIT = 9999;
const LOCAL_FALLBACK_CODE = "LH2026";
const ACCESS_DB_TIMEOUT_MS = 2000;

export async function verifyAccessCode(input: VerifyAccessInput) {
  const phone = normalizePhone(input.phone);
  const studentName = input.studentName.trim();
  const grade = input.grade.trim();
  const code = normalizeCode(input.code);

  const basicValidation = validateAccessInput({ phone, studentName, grade, code });
  if (!basicValidation.success) {
    return basicValidation;
  }

  const validation = await validateCodeUsage(code, phone);
  if (!validation.success || !validation.record) {
    return { success: false, message: validation.message };
  }

  const organizationName = validation.record.organization_name || DEFAULT_ORGANIZATION_NAME;
  await consumeAccessCode({
    record: validation.record,
    phone,
    studentName,
    grade,
    code,
    organizationName,
    ip: input.ip || "",
    userAgent: input.userAgent || ""
  });

  const session: AuthSession = {
    phone,
    studentName,
    grade,
    code,
    organizationName,
    issuedAt: Date.now()
  };

  const effectivePhoneLimit = validation.effectivePhoneLimit ?? validation.record.per_phone_limit;
  const remainingUses = Math.max(
    0,
    Math.min(
      validation.record.max_uses - (validation.usedCount || 0) - 1,
      effectivePhoneLimit - (validation.phoneUsedCount || 0) - 1
    )
  );

  return {
    success: true,
    message: "验证通过。",
    session,
    remainingUses
  };
}

export async function assertCanUseDiagnosis(session: AuthSession) {
  const record = await getAccessCodeRecord(normalizeCode(session.code));
  if (!record) {
    return { success: false, message: "体验码不正确，请重新输入。" };
  }

  if (!record.is_active) {
    return { success: false, message: "体验码已停用" };
  }

  if (isExpired(record.expires_at)) {
    return { success: false, message: "体验码已过期" };
  }

  return { success: true, message: "可以诊断。" };
}

export async function recordSuccessfulDiagnosis(session: AuthSession, input: ReportRecordInput) {
  console.info("[Auth] diagnosis completed for authorized session", {
    code: normalizeCode(session.code),
    subject: input.subject,
    questionLength: input.question?.length || 0
  });

  return {
    created_at: new Date().toISOString(),
    phone: session.phone,
    student_name: session.studentName,
    grade: session.grade,
    code: normalizeCode(session.code),
    organization_name: session.organizationName,
    subject: input.subject,
    question: input.question
  };
}

function validateAccessInput(input: { phone: string; studentName: string; grade: string; code: string }) {
  if (!/^1\d{10}$/.test(input.phone)) {
    return { success: false, message: "请填写正确的 11 位手机号。" };
  }

  if (!input.studentName) {
    return { success: false, message: "请填写学生姓名。" };
  }

  if (!input.grade) {
    return { success: false, message: "请选择年级。" };
  }

  if (!input.code) {
    return { success: false, message: "请填写体验码。" };
  }

  return { success: true, message: "基础信息完整。" };
}

async function validateCodeUsage(code: string, phone: string): Promise<AccessValidation> {
  const record = await getAccessCodeRecord(code);
  if (!record) {
    return { success: false, message: "体验码不正确，请重新输入。" };
  }

  if (!record.is_active) {
    return { success: false, message: "体验码已停用" };
  }

  if (isExpired(record.expires_at)) {
    return { success: false, message: "体验码已过期" };
  }

  const usedCount = Number(record.used_count || 0);
  if (usedCount >= record.max_uses) {
    return { success: false, message: "体验码次数已用完" };
  }

  const phoneUsedCount = record.local_fallback ? 0 : await getPhoneUsedCount(code, phone);
  const phoneOverrideLimit = record.local_fallback ? null : await getPhoneOverrideLimit(code, phone);
  const effectivePhoneLimit = phoneOverrideLimit ?? record.per_phone_limit;

  if (phoneUsedCount >= effectivePhoneLimit) {
    return { success: false, message: "该手机号体验次数已用完" };
  }

  return { success: true, message: "可以使用。", record, usedCount, phoneUsedCount, effectivePhoneLimit };
}

async function consumeAccessCode(input: {
  record: ExperienceCodeRow;
  phone: string;
  studentName: string;
  grade: string;
  code: string;
  organizationName: string;
  ip: string;
  userAgent: string;
}) {
  if (input.record.local_fallback) {
    console.warn("[Auth] local access fallback used");
    return;
  }

  try {
    const supabase = createSupabaseServiceClient();
    const nextUsedCount = Number(input.record.used_count || 0) + 1;

    const { error: updateError } = await supabase
      .from("experience_codes")
      .update({ used_count: nextUsedCount })
      .eq("code", input.code);

    if (updateError) {
      console.warn("[Auth] access code usage update skipped", { message: updateError.message });
    }

    const { error: logError } = await supabase.from("access_logs").insert({
      phone: input.phone,
      student_name: input.studentName,
      grade: input.grade,
      code: input.code,
      organization_name: input.organizationName,
      ip: input.ip,
      user_agent: input.userAgent
    });

    if (logError) {
      console.warn("[Auth] access log write skipped", { message: logError.message });
    }
  } catch (error) {
    console.warn("[Auth] access usage persistence skipped", { message: getErrorMessage(error) });
  }
}

async function getAccessCodeRecord(code: string) {
  const startedAt = Date.now();

  try {
    const supabase = createSupabaseServiceClient();
    const query = supabase
      .from("experience_codes")
      .select("*")
      .eq("code", code)
      .maybeSingle<Record<string, unknown>>();
    const { data, error } = await withTimeout(
      Promise.resolve(query),
      ACCESS_DB_TIMEOUT_MS,
      "access_database_timeout"
    );

    if (error) {
      throw new Error(`体验码数据库查询失败：${error.message}`);
    }

    return data ? normalizeExperienceCodeRow(data, code) : null;
  } catch (error) {
    if (canUseLocalFallback(code, error)) {
      console.warn("[Auth] access database unavailable, using local fallback");
      return buildLocalFallbackRecord(code);
    }

    throw new Error(`体验码数据库查询失败：${getErrorMessage(error)}`);
  } finally {
    console.info("[Auth Performance] accessCodeLookupMs:", Date.now() - startedAt);
  }
}

async function getPhoneUsedCount(code: string, phone: string) {
  try {
    const supabase = createSupabaseServiceClient();
    const { count, error } = await supabase
      .from("access_logs")
      .select("id", { count: "exact", head: true })
      .eq("code", code)
      .eq("phone", phone);

    if (error) {
      console.warn("[Auth] phone usage count skipped", { message: error.message });
      return 0;
    }

    return count || 0;
  } catch (error) {
    console.warn("[Auth] phone usage count skipped", { message: getErrorMessage(error) });
    return 0;
  }
}

async function getPhoneOverrideLimit(code: string, phone: string) {
  try {
    const supabase = createSupabaseServiceClient();
    const { data, error } = await supabase
      .from("phone_quota_overrides")
      .select("max_uses")
      .eq("code", code)
      .eq("phone", phone)
      .maybeSingle<PhoneQuotaOverrideRow>();

    if (error) {
      if (isMissingQuotaTable(error.message)) return null;
      throw new Error(`手机号单独额度查询失败：${error.message}`);
    }

    return typeof data?.max_uses === "number" ? data.max_uses : null;
  } catch (error) {
    console.warn("[Auth] phone quota override skipped", { message: getErrorMessage(error) });
    return null;
  }
}

function normalizeExperienceCodeRow(record: Record<string, unknown>, fallbackCode: string): ExperienceCodeRow {
  return {
    id: String(record.id || fallbackCode),
    code: normalizeCode(String(record.code || fallbackCode)),
    organization_name: typeof record.organization_name === "string" ? record.organization_name : DEFAULT_ORGANIZATION_NAME,
    max_uses: toPositiveNumber(record.max_uses, DEFAULT_CODE_MAX_USES),
    used_count: toNonNegativeNumber(record.used_count, 0),
    per_phone_limit: toPositiveNumber(record.per_phone_limit, DEFAULT_PHONE_LIMIT),
    expires_at: typeof record.expires_at === "string" ? record.expires_at : null,
    is_active: record.is_active === false ? false : true
  };
}

function buildLocalFallbackRecord(code: string): ExperienceCodeRow {
  return {
    id: "local-fallback",
    code,
    organization_name: DEFAULT_ORGANIZATION_NAME,
    max_uses: DEFAULT_CODE_MAX_USES,
    used_count: 0,
    per_phone_limit: DEFAULT_PHONE_LIMIT,
    expires_at: null,
    is_active: true,
    local_fallback: true
  };
}

function canUseLocalFallback(code: string, error: unknown) {
  const message = getErrorMessage(error);
  return code === LOCAL_FALLBACK_CODE && /fetch failed|network|timeout|ENOTFOUND|ECONNRESET|数据库查询失败/i.test(message);
}


function withTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string) {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(errorMessage)), timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      }
    );
  });
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error || "unknown error");
}

function toPositiveNumber(value: unknown, fallback: number) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : fallback;
}

function toNonNegativeNumber(value: unknown, fallback: number) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : fallback;
}

function isExpired(expiresAt: string | null) {
  if (!expiresAt) return false;
  const timestamp = new Date(expiresAt).getTime();
  return Number.isFinite(timestamp) && timestamp < Date.now();
}

function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

function normalizeCode(code: string) {
  return code.trim().toUpperCase();
}

function isMissingQuotaTable(message: string) {
  return /phone_quota_overrides|relation .* does not exist|schema cache|could not find .* table/i.test(message);
}
