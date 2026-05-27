import { bestOpenApiProvider } from "@/lib/model/providers/bestopenapi";
import type { DiagnosisInput, StudyReport } from "@/lib/types";
import { claudeProvider } from "@/lib/model/providers/claude";
import { deepseekProvider } from "@/lib/model/providers/deepseek";
import { doubaoProvider } from "@/lib/model/providers/doubao";
import { geminiProvider } from "@/lib/model/providers/gemini";
import { hunyuanProvider } from "@/lib/model/providers/hunyuan";
import { kimiProvider } from "@/lib/model/providers/kimi";
import { mockProvider } from "@/lib/model/providers/mock";
import { openaiProvider } from "@/lib/model/providers/openai";
import { qwenProvider } from "@/lib/model/providers/qwen";
import { zhipuProvider } from "@/lib/model/providers/zhipu";

export const providers = {
  mock: mockProvider,
  bestopenapi: bestOpenApiProvider,
  deepseek: deepseekProvider,
  kimi: kimiProvider,
  openai: openaiProvider,
  qwen: qwenProvider,
  doubao: doubaoProvider,
  zhipu: zhipuProvider,
  hunyuan: hunyuanProvider,
  claude: claudeProvider,
  gemini: geminiProvider
};

export type ProviderName = keyof typeof providers;

export function getDefaultProviderName(): ProviderName {
  const provider = (process.env.AI_PROVIDER || "mock").toLowerCase();
  return provider in providers ? (provider as ProviderName) : "mock";
}

export async function callModel(input: DiagnosisInput): Promise<StudyReport> {
  return callModelProvider(getDefaultProviderName(), input);
}

export async function callModelProvider(provider: ProviderName, input: DiagnosisInput): Promise<StudyReport> {
  const selectedProvider = providers[provider];

  if (!selectedProvider) {
    throw new Error(`不支持的 AI_PROVIDER「${provider}」。`);
  }

  return selectedProvider.diagnose(input);
}
