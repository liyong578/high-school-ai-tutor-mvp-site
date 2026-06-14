import { stabilizeChoiceAnswer } from "@/lib/model/choiceConsistency";
import { runParallelDiagnosis } from "@/lib/model/parallelDiagnosis";
import { buildDiagnosisSystemPrompt, buildDiagnosisUserPrompt, normalizeReport } from "@/lib/model/reportPrompt";
import type { DiagnosisInput, StudyReport } from "@/lib/types";

type OpenAICompatibleOptions = {
  apiKey: string;
  baseUrl: string;
  model: string;
  providerName: string;
  jsonMode?: boolean;
};

const CHOICE_STRUCTURE_PROMPT = [
  "如果本题是选择题，choiceAnswer 必须稳定输出以下字段：",
  "questionType：single_choice / multiple_choice / unknown。",
  "stemRequirement：选择正确项 / 选择不正确项 / 选择错误项 / 其他。必须先判断题干是在选正确说法，还是选不正确/错误说法。",
  "optionJudgements：必须包含 A、B、C、D；每项包含 judgement 和 reason；judgement 只能是 correct / incorrect / unknown。",
  "finalAnswer：最终应选项，只能根据 stemRequirement + optionJudgements 推导，不能根据 commonMistake、commonTrap、易错提醒或普通解析段落推导。",
  "commonMistake：最易误选项及原因，只能作为提醒，绝不能覆盖 finalAnswer。",
  "兼容旧字段：correctOption 必须与 finalAnswer 一致；optionAnalysis 必须与 optionJudgements 的 reason 一致；commonTrap 必须与 commonMistake 一致。",
  "一致性规则：题干要求选择正确项时，finalAnswer 中每个选项在 optionJudgements 中必须是 correct；题干要求选择不正确项/错误项时，finalAnswer 中每个选项在 optionJudgements 中必须是 incorrect。",
  "如果无法稳定判断单选/多选或最终答案，不要强行输出某个选项，finalAnswer 写空字符串，correctOption 写 不确定。"
].join("\n");

export async function callOpenAICompatibleModel(
  input: DiagnosisInput,
  options: OpenAICompatibleOptions
): Promise<StudyReport> {
  try {
    return await runParallelDiagnosis(input, (messages, label) => requestJson(input, options, messages, label));
  } catch (error) {
    console.warn("[Diagnose Parallel] pipeline failed, fallback to full report:", error);
    return requestFullReport(input, options);
  }
}

async function requestJson(
  input: DiagnosisInput,
  options: OpenAICompatibleOptions,
  messages: Array<{ role: "system" | "user"; content: string }>,
  label: string
) {
  const startedAt = Date.now();
  const data = await requestChatCompletion(input, options, messages);
  const content = data?.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error(`${label} 没有返回可解析内容。`);
  }

  console.info(`[Diagnose Parallel] ${label}ResponseMs:`, Date.now() - startedAt);
  return JSON.parse(content);
}

async function requestFullReport(input: DiagnosisInput, options: OpenAICompatibleOptions): Promise<StudyReport> {
  const requestBodyMessages = [
    { role: "system" as const, content: buildDiagnosisSystemPrompt(input) },
    { role: "system" as const, content: CHOICE_STRUCTURE_PROMPT },
    { role: "user" as const, content: buildDiagnosisUserPrompt(input) }
  ];
  const data = await requestChatCompletion(input, options, requestBodyMessages);
  const content = data?.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error(`${options.providerName} API 没有返回可解析的错题诊断报告。`);
  }

  const rawReport = JSON.parse(content) as StudyReport;
  const normalizedReport = normalizeReport(rawReport, { isDiagramQuestion: input.isDiagramQuestion });

  return stabilizeChoiceAnswer({
    ...normalizedReport,
    choiceAnswer: rawReport.choiceAnswer || normalizedReport.choiceAnswer
  });
}

async function requestChatCompletion(
  input: DiagnosisInput,
  options: OpenAICompatibleOptions,
  messages: Array<{ role: "system" | "user"; content: string }>
) {
  const response = await fetch(`${options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: options.model,
      temperature: 0.2,
      ...(options.jsonMode === false ? {} : { response_format: { type: "json_object" } }),
      messages
    })
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`${options.providerName} API 调用失败：${response.status} ${detail.slice(0, 240)}`);
  }

  return response.json();
}
