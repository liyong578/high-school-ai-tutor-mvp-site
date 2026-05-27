import { NextResponse } from "next/server";
import { callModelProvider, getDefaultProviderName, type ProviderName, providers } from "@/lib/model";
import type { DiagnosisInput, StudyReport, Subject } from "@/lib/types";

type RequestedProvider = "default" | ProviderName;

type ModelTestResult = {
  id: string;
  name: string;
  provider: string;
  success: boolean;
  fallbackToMock: boolean;
  report?: StudyReport;
  message?: string;
};

const providerLabels: Record<string, string> = {
  default: "当前默认模型",
  mock: "Mock",
  deepseek: "DeepSeek",
  kimi: "Kimi",
  openai: "OpenAI",
  bestopenapi: "BestOpenAPI"
};

export const runtime = "nodejs";

export async function POST(request: Request) {
  const password = process.env.MODEL_TEST_PASSWORD;

  if (!password) {
    return NextResponse.json(
      { success: false, message: "需要先配置 MODEL_TEST_PASSWORD 环境变量。" },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();

    if (body.password !== password) {
      return NextResponse.json(
        { success: false, message: "密码不正确。" },
        { status: 401 }
      );
    }

    const subject = body.subject === "chemistry" ? "chemistry" : "physics";
    const question = typeof body.question === "string" ? body.question.trim() : "";

    if (!question) {
      return NextResponse.json(
        { success: false, message: "请先输入题目。" },
        { status: 400 }
      );
    }

    const requestedProviders = normalizeProviders(body.providers);
    const input: DiagnosisInput = {
      subject: subject as Subject,
      question,
      studentAnswer: typeof body.studentAnswer === "string" ? body.studentAnswer : "",
      stuckPoint: typeof body.stuckPoint === "string" ? body.stuckPoint : "",
      chapter: "不确定"
    };

    const results = await Promise.all(requestedProviders.map((provider) => runProvider(provider, input)));

    return NextResponse.json({ success: true, results });
  } catch (error) {
    console.error("[Model Test API] error:", error);

    return NextResponse.json(
      { success: false, message: "模型评测失败，请稍后重试。" },
      { status: 400 }
    );
  }
}

function normalizeProviders(rawProviders: unknown): RequestedProvider[] {
  if (!Array.isArray(rawProviders) || rawProviders.length === 0) {
    return ["default", "mock"];
  }

  const deduped = Array.from(new Set(rawProviders.map((item) => String(item).toLowerCase())));

  return deduped.filter((item): item is RequestedProvider => item === "default" || item in providers);
}

async function runProvider(requestedProvider: RequestedProvider, input: DiagnosisInput): Promise<ModelTestResult> {
  const provider = requestedProvider === "default" ? getDefaultProviderName() : requestedProvider;
  const id = requestedProvider === "default" ? "default" : provider;
  const name = requestedProvider === "default" ? `${providerLabels.default}（${providerLabels[provider] || provider}）` : providerLabels[provider] || provider;

  try {
    const report = await callModelProvider(provider, input);

    return {
      id,
      name,
      provider,
      success: true,
      fallbackToMock: didFallbackToMock(provider),
      report
    };
  } catch (error) {
    console.error(`[Model Test API] ${provider} failed:`, error);

    return {
      id,
      name,
      provider,
      success: false,
      fallbackToMock: false,
      message: "该模型未配置或调用失败。"
    };
  }
}

function didFallbackToMock(provider: ProviderName) {
  return provider === "kimi" && !process.env.KIMI_API_KEY;
}
