import { callOpenAICompatibleModel } from "@/lib/model/providers/openaiCompatible";
import type { ModelProvider } from "@/lib/model/types";

export const deepseekProvider: ModelProvider = {
  name: "deepseek",
  async diagnose(input) {
    const apiKey = process.env.DEEPSEEK_API_KEY;

    if (!apiKey) {
      throw new Error("缺少 DEEPSEEK_API_KEY。请在 Vercel 环境变量中配置，或改用 AI_PROVIDER=mock。");
    }

    return callOpenAICompatibleModel(input, {
      apiKey,
      baseUrl: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      providerName: "DeepSeek"
    });
  }
};
