import { callOpenAICompatibleModel } from "@/lib/model/providers/openaiCompatible";
import type { ModelProvider } from "@/lib/model/types";

export const bestOpenApiProvider: ModelProvider = {
  name: "bestopenapi",
  async diagnose(input) {
    const apiKey = process.env.BESTOPENAPI_API_KEY;
    const baseUrl = process.env.BESTOPENAPI_BASE_URL;

    if (!apiKey) {
      throw new Error("缺少 BESTOPENAPI_API_KEY。请在 Vercel 环境变量中配置，或改用 AI_PROVIDER=mock。");
    }

    if (!baseUrl) {
      throw new Error("缺少 BESTOPENAPI_BASE_URL。该文档公开页面只展示 /v1/chat/completions 路径，请在 Vercel 环境变量中配置完整 Base URL。");
    }

    return callOpenAICompatibleModel(input, {
      apiKey,
      baseUrl,
      model: process.env.BESTOPENAPI_MODEL || "deepseek-v3.2",
      providerName: "BestOpenAPI",
      jsonMode: false
    });
  }
};
