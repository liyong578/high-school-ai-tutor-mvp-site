import { stabilizeChoiceAnswer } from "@/lib/model/choiceConsistency";
import { buildDiagnosisSystemPrompt, buildDiagnosisUserPrompt, normalizeReport } from "@/lib/model/reportPrompt";
import type { DiagnosisInput, StudyReport } from "@/lib/types";

type OpenAICompatibleOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  providerName: string;
  jsonMode?: boolean;
};

export async function callOpenAICompatibleModel(
  input: DiagnosisInput,
  options: OpenAICompatibleOptions
): Promise<StudyReport> {
  const requestBody = {
    model: options.model,
    temperature: 0.2,
    ...(options.jsonMode === false ? {} : { response_format: { type: "json_object" } }),
    messages: [
      { role: "system", content: buildDiagnosisSystemPrompt(input) },
      { role: "user", content: buildDiagnosisUserPrompt(input) }
    ]
  };

  const response = await fetch(`${options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`${options.providerName} API 调用失败：${response.status} ${detail.slice(0, 240)}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error(`${options.providerName} API 没有返回可解析的错题诊断报告。`);
  }

  return stabilizeChoiceAnswer(normalizeReport(JSON.parse(content), { isDiagramQuestion: input.isDiagramQuestion }));
}
