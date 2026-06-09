import { NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type ExperienceCodeRow = {
  code: string;
  organization_name: string | null;
  max_uses: number;
  used_count: number;
  per_phone_limit: number;
  expires_at: string | null;
  is_active: boolean;
};

type PhoneQuotaRow = {
  max_uses: number;
};

type AdminAction = "lookup" | "set" | "setCodeDefault";

export async function POST(request: Request) {
  const adminPassword = process.env.ADMIN_PASSWORD || process.env.MODEL_TEST_PASSWORD;

  if (!adminPassword) {
    return NextResponse.json(
      { success: false, message: "需要先配置 ADMIN_PASSWORD 或 MODEL_TEST_PASSWORD。" },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();

    if (body.password !== adminPassword) {
      return NextResponse.json({ success: false, message: "管理员密码不正确。" }, { status: 401 });
    }

    const action = normalizeAction(body.action);
    const code = normalizeCode(String(body.code || ""));
    const phone = normalizePhone(String(body.phone || ""));
    const maxUses = Number(body.maxUses);
    const defaultPerPhoneLimit = Number(body.defaultPerPhoneLimit);
    const note = typeof body.note === "string" ? body.note.trim() : "";

    if (!code) {
      return NextResponse.json({ success: false, message: "请填写体验码。" }, { status: 400 });
    }

    const supabase = createSupabaseServiceClient();
    let record = await getExperienceCode(supabase, code);

    if (!record) {
      return NextResponse.json({ success: false, message: "体验码不存在。" }, { status: 404 });
    }

    if (action === "setCodeDefault") {
      if (!Number.isInteger(defaultPerPhoneLimit) || defaultPerPhoneLimit < 0 || defaultPerPhoneLimit > 999) {
        return NextResponse.json({ success: false, message: "默认单人次数请输入 0-999 之间的整数。" }, { status: 400 });
      }

      const { error } = await supabase
        .from("experience_codes")
        .update({ per_phone_limit: defaultPerPhoneLimit })
        .eq("code", code);

      if (error) {
        return NextResponse.json({ success: false, message: `默认单人次数保存失败：${error.message}` }, { status: 500 });
      }

      record = await getExperienceCode(supabase, code);
      return NextResponse.json({ success: true, result: buildCodeResult(record) });
    }

    if (!/^1\d{10}$/.test(phone)) {
      return NextResponse.json({ success: false, message: "请填写正确的 11 位手机号。" }, { status: 400 });
    }

    if (action === "set") {
      if (!Number.isInteger(maxUses) || maxUses < 0 || maxUses > 999) {
        return NextResponse.json({ success: false, message: "次数上限请输入 0-999 之间的整数。" }, { status: 400 });
      }

      const { error } = await supabase.from("phone_quota_overrides").upsert(
        {
          code,
          phone,
          max_uses: maxUses,
          note,
          updated_at: new Date().toISOString()
        },
        { onConflict: "code,phone" }
      );

      if (error) {
        return NextResponse.json(
          { success: false, message: buildQuotaTableMessage(error.message) },
          { status: 500 }
        );
      }
    }

    const result = await buildQuotaResult(supabase, record, code, phone);
    return NextResponse.json({ success: true, result });
  } catch (error) {
    console.error("[Access Quota Admin] error:", error);
    const message = error instanceof Error ? error.message : "次数管理操作失败。";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

async function getExperienceCode(supabase: ReturnType<typeof createSupabaseServiceClient>, code: string) {
  const { data, error } = await supabase
    .from("experience_codes")
    .select("code, organization_name, max_uses, used_count, per_phone_limit, expires_at, is_active")
    .eq("code", code)
    .maybeSingle<ExperienceCodeRow>();

  if (error) {
    throw new Error(`体验码查询失败：${error.message}`);
  }

  return data;
}

async function buildQuotaResult(supabase: ReturnType<typeof createSupabaseServiceClient>, record: ExperienceCodeRow, code: string, phone: string) {
  const phoneUsedCount = await getPhoneUsedCount(supabase, code, phone);
  const overrideLimit = await getPhoneOverrideLimit(supabase, code, phone);
  const effectivePhoneLimit = overrideLimit ?? record.per_phone_limit;
  const codeRemainingUses = Math.max(0, Number(record.max_uses || 0) - Number(record.used_count || 0));
  const phoneRemainingUses = Math.max(0, effectivePhoneLimit - phoneUsedCount);

  return {
    ...buildCodeResult(record),
    phone,
    phoneOverrideLimit: overrideLimit,
    effectivePhoneLimit,
    phoneUsedCount,
    phoneRemainingUses
  };
}

function buildCodeResult(record: ExperienceCodeRow | null) {
  if (!record) return null;
  const codeRemainingUses = Math.max(0, Number(record.max_uses || 0) - Number(record.used_count || 0));

  return {
    code: record.code,
    organizationName: record.organization_name || "练会内测",
    codeMaxUses: record.max_uses,
    codeUsedCount: record.used_count,
    codeRemainingUses,
    defaultPerPhoneLimit: record.per_phone_limit,
    expiresAt: record.expires_at,
    isActive: record.is_active
  };
}

async function getPhoneUsedCount(supabase: ReturnType<typeof createSupabaseServiceClient>, code: string, phone: string) {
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

async function getPhoneOverrideLimit(supabase: ReturnType<typeof createSupabaseServiceClient>, code: string, phone: string) {
  const { data, error } = await supabase
    .from("phone_quota_overrides")
    .select("max_uses")
    .eq("code", code)
    .eq("phone", phone)
    .maybeSingle<PhoneQuotaRow>();

  if (error) {
    if (isMissingQuotaTable(error.message)) return null;
    throw new Error(`手机号单独额度查询失败：${error.message}`);
  }

  return typeof data?.max_uses === "number" ? data.max_uses : null;
}

function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

function normalizeCode(code: string) {
  return code.trim().toUpperCase();
}

function normalizeAction(action: unknown): AdminAction {
  if (action === "set") return "set";
  if (action === "setCodeDefault") return "setCodeDefault";
  return "lookup";
}

function isMissingQuotaTable(message: string) {
  return /phone_quota_overrides|relation .* does not exist|schema cache/i.test(message);
}

function buildQuotaTableMessage(message: string) {
  if (isMissingQuotaTable(message)) {
    return "手机号单独额度表还未创建，请先在 Supabase 执行 phone_quota_overrides 建表 SQL。";
  }

  return `手机号单独额度保存失败：${message}`;
}
