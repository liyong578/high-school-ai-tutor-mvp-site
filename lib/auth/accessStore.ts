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
};

type AccessValidation = {
  success: boolean;
  message: string;
  record?: ExperienceCodeRow;
  usedCount?: number;
  phoneUsedCount?: number;
};

const DEFAULT_ORGANIZATION_NAME = "练会内测";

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
  const session: AuthSession = {
    phone,
    studentName,
    grade,
    code,
    organizationName,
    issuedAt: Date.now()
  };

  const remainingUses = Math.min(
    validation.record.max_uses - (validation.usedCount || 0),
    validation.record.per_phone_limit - (validation.phoneUsedCount || 0)
  );

  return {
    success: true,
    message: "验证通过。",
    session,
    remainingUses
  };
}

export async function assertCanUseDiagnosis(session: AuthSession) {
  const validation = await validateCodeUsage(session.code, session.phone);
  if (!validation.success) {
    return { success: false, message: validation.message };
  }

  return { success: true, message: "可以诊断。" };
}

export async function recordSuccessfulDiagnosis(session: AuthSession, input: ReportRecordInput) {
  const code = normalizeCode(session.code);
  const validation = await validateCodeUsage(code, session.phone);
  if (!validation.success || !validation.record) {
    throw new Error(validation.message || "体验码无效，无法扣减次数。");
  }

  const supabase = createSupabaseServiceClient();
  const nextUsedCount = (validation.record.used_count || 0) + 1;

  const { error: updateError } = await supabase
    .from("experience_codes")
    .update({ used_count: nextUsedCount })
    .eq("code", code);

  if (updateError) {
    throw new Error(`体验码次数更新失败：${updateError.message}`);
  }

  const { error: logError } = await supabase.from("access_logs").insert({
    phone: session.phone,
    student_name: session.studentName,
    grade: session.grade,
    code,
    organization_name: validation.record.organization_name || session.organizationName || DEFAULT_ORGANIZATION_NAME
  });

  if (logError) {
    throw new Error(`体验码使用记录保存失败：${logError.message}`);
  }

  console.info("[Auth] diagnosis usage recorded", {
    code,
    subject: input.subject,
    questionLength: input.question?.length || 0
  });

  return {
    created_at: new Date().toISOString(),
    phone: session.phone,
    student_name: session.studentName,
    grade: session.grade,
    code,
    organization_name: validation.record.organization_name || session.organizationName || DEFAULT_ORGANIZATION_NAME,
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
    return { success: false, message: "体验码无效，请确认后重新输入。" };
  }

  if (!record.is_active) {
    return { success: false, message: "该体验码已停用，请联系老师或机构获取新的体验码。" };
  }

  if (isExpired(record.expires_at)) {
    return { success: false, message: "体验码已过期，请联系老师或机构获取新的体验码。" };
  }

  const usedCount = Number(record.used_count || 0);
  if (usedCount >= record.max_uses) {
    return { success: false, message: "该体验码总次数已用完，请联系老师或机构补充次数。" };
  }

  const phoneUsedCount = await getPhoneUsedCount(code, phone);
  if (phoneUsedCount >= record.per_phone_limit) {
    return { success: false, message: "该手机号的体验次数已用完，请联系老师或机构开通更多次数。" };
  }

  return { success: true, message: "可以使用。", record, usedCount, phoneUsedCount };
}

async function getAccessCodeRecord(code: string) {
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase
    .from("experience_codes")
    .select("id, code, organization_name, max_uses, used_count, per_phone_limit, expires_at, is_active")
    .eq("code", code)
    .maybeSingle<ExperienceCodeRow>();

  if (error) {
    throw new Error(`体验码数据库查询失败：${error.message}`);
  }

  return data;
}

async function getPhoneUsedCount(code: string, phone: string) {
  const supabase = createSupabaseServiceClient();
  const { count, error } = await supabase
    .from("access_logs")
    .select("id", { count: "exact", head: true })
    .eq("code", code)
    .eq("phone", phone);

  if (error) {
    throw new Error(`手机号使用次数查询失败：${error.message}`);
  }

  return count || 0;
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
