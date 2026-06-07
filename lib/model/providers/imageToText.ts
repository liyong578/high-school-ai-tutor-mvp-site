import { recognizeWithTencentOcr } from "@/lib/model/providers/tencentOcr";

type SubjectGuess = "physics" | "chemistry" | "unknown";

type OcrProvider = "tencent" | "bestopenapi";

type ImageToTextResult = {
  success: boolean;
  extractedText: string;
  subjectGuess?: SubjectGuess;
  provider?: OcrProvider;
  activeProvider?: OcrProvider | "none";
  model?: string;
  message?: string;
  errorType?: string;
  fallbackUsed?: boolean;
  fallbackReason?: string;
  durationMs?: number;
  tencentDurationMs?: number;
  bestopenapiDurationMs?: number;
  tencentTextLength?: number;
  hasOptions?: boolean;
};

type ImageToTextInput = {
  imageDataUrl: string;
  mimeType: string;
  imageByteSize: number;
};

const OCR_PLACEHOLDER_MESSAGE = "图片识别接口待接入，请先手动输入题目文字。";
const OCR_FAILURE_MESSAGE = "图片识别失败，请重新上传清晰图片，或手动输入题目文字。";
const OCR_NETWORK_FINAL_MESSAGE = "自动识题暂时不稳定，你可以手动输入题干、选项和公式，仍可继续生成诊断报告。";
const OCR_VISION_UNSUPPORTED_MESSAGE = "当前视觉模型不支持图片输入，请更换支持 vision/image input 的模型。";
const OCR_BASE_URL_MESSAGE = "请检查 BESTOPENAPI_BASE_URL。";
const OCR_MODEL_MESSAGE = "请检查 BESTOPENAPI_VISION_MODEL。";
const OCR_BASE64_UNSUPPORTED_MESSAGE = "当前平台不支持 base64 图片输入，需要换视觉模型或改用临时图片 URL。";

const SYSTEM_PROMPT = `你是一个高中物理和化学题目图片识别助手。
你的任务不是解题，而是从图片中准确提取题目内容。
请尽量保留题干、选项、公式、单位、图示说明、实验装置描述、化学方程式和已知条件。
如果图片中有模糊或看不清的地方，请用【此处看不清】标注。
不要直接给答案。
不要进行解题。
只输出题目识别结果。`;

const USER_PROMPT = `请识别这张图片中的高中物理/化学题目。要求：保留题干、选项、公式、单位、图示信息；不要解题；输出可供学生确认和修改的纯文本。

请尽量按下面格式输出：
科目判断：物理 / 化学 / 不确定

题目内容：
……

选项：
A. ……
B. ……
C. ……
D. ……
如果没有选项，写“无”。

图示/实验装置说明：
如果图片中有图、电路图、函数图像、受力图或实验装置，请用文字描述；如果没有，写“无”。

看不清内容：
如果没有，写“无”。`;

export async function recognizeQuestionImage(input: ImageToTextInput): Promise<ImageToTextResult> {
  const startedAt = Date.now();
  const provider = (process.env.OCR_PROVIDER || "placeholder").trim().toLowerCase();
  const tencentConfigured = Boolean(process.env.TENCENT_SECRET_ID?.trim() && process.env.TENCENT_SECRET_KEY?.trim());
  const activeProvider = provider === "tencent" ? "tencent" : provider === "bestopenapi" ? "bestopenapi" : "none";

  console.info(`[OCR] OCR_PROVIDER=${provider}`);
  console.info(`[OCR] activeProvider=${activeProvider}`);
  console.info(`[OCR] tencentConfigured=${tencentConfigured ? "true" : "false"}`);
  console.info("[OCR Router] image mime type:", input.mimeType);
  console.info("[OCR Router] image size bytes:", input.imageByteSize);

  if (provider === "tencent") {
    if (!tencentConfigured) {
      const totalDurationMs = Date.now() - startedAt;
      logOcrSummary({
        configuredProvider: provider,
        activeProvider: "tencent",
        tencentConfigured,
        tencentDurationMs: 0,
        bestopenapiDurationMs: 0,
        fallbackUsed: false,
        fallbackReason: "tencent_missing_env",
        totalDurationMs,
        tencentTextLength: 0,
        hasOptions: false
      });
      return {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        provider: "tencent",
        activeProvider: "tencent",
        message: "腾讯云 OCR 未配置，请检查 TENCENT_SECRET_ID 和 TENCENT_SECRET_KEY。",
        errorType: "missing_env",
        fallbackUsed: false,
        fallbackReason: "tencent_missing_env",
        durationMs: totalDurationMs,
        tencentDurationMs: 0,
        bestopenapiDurationMs: 0,
        tencentTextLength: 0,
        hasOptions: false
      };
    }

    return recognizeWithTencentFirst(input, startedAt, provider, tencentConfigured);
  }

  if (provider === "bestopenapi") {
    const result = await recognizeWithBestOpenApi(input, { fallbackUsed: false, fallbackReason: "", startedAt });
    logOcrSummary({
      configuredProvider: provider,
      activeProvider: result.provider || "bestopenapi",
      tencentConfigured,
      tencentDurationMs: 0,
      bestopenapiDurationMs: result.bestopenapiDurationMs || result.durationMs || 0,
      fallbackUsed: false,
      fallbackReason: "",
      totalDurationMs: result.durationMs || Date.now() - startedAt,
      tencentTextLength: 0,
      hasOptions: false
    });
    return result;
  }

  const totalDurationMs = Date.now() - startedAt;
  logOcrSummary({
    configuredProvider: provider,
    activeProvider: "none",
    tencentConfigured,
    tencentDurationMs: 0,
    bestopenapiDurationMs: 0,
    fallbackUsed: false,
    fallbackReason: "provider_not_configured",
    totalDurationMs,
    tencentTextLength: 0,
    hasOptions: false
  });

  return {
    success: false,
    extractedText: "",
    subjectGuess: "unknown",
    activeProvider: "none",
    message: OCR_PLACEHOLDER_MESSAGE,
    errorType: "missing_env",
    fallbackUsed: false,
    fallbackReason: "provider_not_configured",
    durationMs: totalDurationMs,
    tencentTextLength: 0,
    hasOptions: false
  };
}

async function recognizeWithTencentFirst(
  input: ImageToTextInput,
  startedAt: number,
  configuredProvider: string,
  tencentConfigured: boolean
): Promise<ImageToTextResult> {
  const fallbackProvider = (process.env.OCR_FALLBACK_PROVIDER || "bestopenapi").trim().toLowerCase();

  console.info("[OCR] calling Tencent GeneralBasicOCR");
  const tencentResult = await recognizeWithTencentOcr(input.imageDataUrl);
  const tencentDurationMs = tencentResult.durationMs;
  const rawTencentText = tencentResult.extractedText || "";
  const tencentTextLength = getCompactTextLength(rawTencentText);
  const hasOptions = hasChoiceOptions(rawTencentText);

  console.info(`[OCR] tencentDurationMs=${tencentDurationMs}`);
  console.info(`[OCR] tencentTextLength=${tencentTextLength}`);
  console.info(`[OCR] hasOptions=${hasOptions ? "true" : "false"}`);
  console.info("[OCR Tencent] success:", tencentResult.success);
  console.info("[OCR Tencent] errorType:", tencentResult.errorType || "none");

  if (tencentResult.success) {
    const normalizedText = normalizeExtractedText(rawTencentText);
    const qualityIssue = getTencentTextQualityIssue(rawTencentText);

    if (!qualityIssue) {
      const totalDurationMs = Date.now() - startedAt;
      logOcrSummary({
        configuredProvider,
        activeProvider: "tencent",
        tencentConfigured,
        tencentDurationMs,
        bestopenapiDurationMs: 0,
        fallbackUsed: false,
        fallbackReason: "",
        totalDurationMs,
        tencentTextLength,
        hasOptions
      });
      return {
        success: true,
        extractedText: normalizedText,
        subjectGuess: guessSubject(normalizedText),
        provider: "tencent",
        activeProvider: "tencent",
        model: tencentResult.model,
        fallbackUsed: false,
        fallbackReason: "",
        durationMs: totalDurationMs,
        tencentDurationMs,
        bestopenapiDurationMs: 0,
        tencentTextLength,
        hasOptions
      };
    }

    console.info("[OCR Tencent] fallbackReason:", qualityIssue);
    if (fallbackProvider === "bestopenapi") {
      const fallbackResult = await recognizeWithBestOpenApi(input, { fallbackUsed: true, fallbackReason: qualityIssue, startedAt });
      const totalDurationMs = Date.now() - startedAt;
      const bestopenapiDurationMs = fallbackResult.bestopenapiDurationMs || Math.max(0, totalDurationMs - tencentDurationMs);

      if (fallbackResult.success) {
        logOcrSummary({
          configuredProvider,
          activeProvider: "bestopenapi",
          tencentConfigured,
          tencentDurationMs,
          bestopenapiDurationMs,
          fallbackUsed: true,
          fallbackReason: qualityIssue,
          totalDurationMs,
          tencentTextLength,
          hasOptions
        });
        return {
          ...fallbackResult,
          activeProvider: "bestopenapi",
          fallbackUsed: true,
          fallbackReason: qualityIssue,
          durationMs: totalDurationMs,
          tencentDurationMs,
          bestopenapiDurationMs,
          tencentTextLength,
          hasOptions
        };
      }

      console.info("[OCR Tencent] fallback failed, returning Tencent OCR text");
      logOcrSummary({
        configuredProvider,
        activeProvider: "tencent",
        tencentConfigured,
        tencentDurationMs,
        bestopenapiDurationMs,
        fallbackUsed: true,
        fallbackReason: `${qualityIssue}_fallback_failed`,
        totalDurationMs,
        tencentTextLength,
        hasOptions
      });
      return {
        success: true,
        extractedText: normalizedText,
        subjectGuess: guessSubject(normalizedText),
        provider: "tencent",
        activeProvider: "tencent",
        model: tencentResult.model,
        fallbackUsed: true,
        fallbackReason: `${qualityIssue}_fallback_failed`,
        durationMs: totalDurationMs,
        tencentDurationMs,
        bestopenapiDurationMs,
        tencentTextLength,
        hasOptions,
        message: "腾讯云 OCR 已识别到部分文字，视觉模型兜底未成功，请检查识别结果后再诊断。"
      };
    }

    const totalDurationMs = Date.now() - startedAt;
    logOcrSummary({
      configuredProvider,
      activeProvider: "tencent",
      tencentConfigured,
      tencentDurationMs,
      bestopenapiDurationMs: 0,
      fallbackUsed: false,
      fallbackReason: `${qualityIssue}_fallback_disabled`,
      totalDurationMs,
      tencentTextLength,
      hasOptions
    });
    return {
      success: true,
      extractedText: normalizedText,
      subjectGuess: guessSubject(normalizedText),
      provider: "tencent",
      activeProvider: "tencent",
      model: tencentResult.model,
      fallbackUsed: false,
      fallbackReason: `${qualityIssue}_fallback_disabled`,
      durationMs: totalDurationMs,
      tencentDurationMs,
      bestopenapiDurationMs: 0,
      tencentTextLength,
      hasOptions
    };
  }

  const fallbackReason = tencentResult.errorType || "tencent_failed";
  console.info("[OCR Tencent] fallbackReason:", fallbackReason);
  if (fallbackProvider === "bestopenapi") {
    const fallbackResult = await recognizeWithBestOpenApi(input, { fallbackUsed: true, fallbackReason, startedAt });
    const totalDurationMs = Date.now() - startedAt;
    const bestopenapiDurationMs = fallbackResult.bestopenapiDurationMs || Math.max(0, totalDurationMs - tencentDurationMs);
    logOcrSummary({
      configuredProvider,
      activeProvider: fallbackResult.provider || "bestopenapi",
      tencentConfigured,
      tencentDurationMs,
      bestopenapiDurationMs,
      fallbackUsed: true,
      fallbackReason,
      totalDurationMs,
      tencentTextLength,
      hasOptions
    });
    return {
      ...fallbackResult,
      activeProvider: fallbackResult.provider || "bestopenapi",
      fallbackUsed: true,
      fallbackReason,
      durationMs: totalDurationMs,
      tencentDurationMs,
      bestopenapiDurationMs,
      tencentTextLength,
      hasOptions
    };
  }

  const totalDurationMs = Date.now() - startedAt;
  logOcrSummary({
    configuredProvider,
    activeProvider: "tencent",
    tencentConfigured,
    tencentDurationMs,
    bestopenapiDurationMs: 0,
    fallbackUsed: false,
    fallbackReason: `${fallbackReason}_fallback_disabled`,
    totalDurationMs,
    tencentTextLength,
    hasOptions
  });
  return {
    success: false,
    extractedText: "",
    subjectGuess: "unknown",
    provider: "tencent",
    activeProvider: "tencent",
    model: tencentResult.model,
    message: tencentResult.message || OCR_FAILURE_MESSAGE,
    errorType: tencentResult.errorType || "unknown_error",
    fallbackUsed: false,
    fallbackReason: `${fallbackReason}_fallback_disabled`,
    durationMs: totalDurationMs,
    tencentDurationMs,
    bestopenapiDurationMs: 0,
    tencentTextLength,
    hasOptions
  };
}

async function recognizeWithBestOpenApi(
  input: ImageToTextInput,
  options: { fallbackUsed: boolean; fallbackReason: string; startedAt: number }
): Promise<ImageToTextResult> {
  const bestStartedAt = Date.now();
  const apiKey = process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.BESTOPENAPI_VISION_MODEL;

  console.info("[OCR BestOpenAPI] BESTOPENAPI_VISION_MODEL:", model || "not configured");

  if (!apiKey || !baseUrl || !model) {
    console.info("[OCR BestOpenAPI] final failed: missing BestOpenAPI OCR env");
    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      provider: "bestopenapi",
      activeProvider: "bestopenapi",
      model,
      message: OCR_PLACEHOLDER_MESSAGE,
      errorType: "missing_env",
      fallbackUsed: options.fallbackUsed,
      fallbackReason: options.fallbackReason,
      durationMs: Date.now() - options.startedAt,
      bestopenapiDurationMs: Date.now() - bestStartedAt
    };
  }

  const requestUrl = buildBestOpenApiUrl(baseUrl);
  const requestBody = {
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          { type: "text", text: USER_PROMPT },
          { type: "image_url", image_url: { url: input.imageDataUrl } }
        ]
      }
    ]
  };

  console.info("[OCR BestOpenAPI] final request url:", requestUrl);
  console.info("[OCR BestOpenAPI] fallback used:", options.fallbackUsed ? "yes" : "no");
  console.info("[OCR BestOpenAPI] fallbackReason:", options.fallbackReason || "none");
  console.info("[OCR BestOpenAPI] request mode: OpenAI-compatible vision chat completions");

  try {
    const response = await fetch(requestUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody)
    });

    const responseText = await response.text();
    const bestopenapiDurationMs = Date.now() - bestStartedAt;
    const safeResponseText = sanitizeLogText(responseText);
    console.info("[OCR BestOpenAPI] upstream status:", response.status);
    console.info("[OCR BestOpenAPI] duration ms:", bestopenapiDurationMs);
    console.info("[OCR BestOpenAPI] upstream response text:", safeResponseText.slice(0, 1200));

    if (!response.ok) {
      const classified = classifyUpstreamError(response.status, responseText);
      console.info("[OCR BestOpenAPI] final failed:", classified.errorType);
      return {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        provider: "bestopenapi",
        activeProvider: "bestopenapi",
        model,
        message: classified.message,
        errorType: classified.errorType,
        fallbackUsed: options.fallbackUsed,
        fallbackReason: options.fallbackReason,
        durationMs: Date.now() - options.startedAt,
        bestopenapiDurationMs
      };
    }

    const rawContent = extractAssistantContent(responseText).trim();
    const extractedText = normalizeExtractedText(rawContent);

    if (!extractedText) {
      console.info("[OCR BestOpenAPI] final failed: json_parse_error");
      return {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        provider: "bestopenapi",
        activeProvider: "bestopenapi",
        model,
        message: OCR_FAILURE_MESSAGE,
        errorType: "json_parse_error",
        fallbackUsed: options.fallbackUsed,
        fallbackReason: options.fallbackReason,
        durationMs: Date.now() - options.startedAt,
        bestopenapiDurationMs
      };
    }

    console.info("[OCR BestOpenAPI] final success");
    return {
      success: true,
      extractedText,
      subjectGuess: guessSubject(extractedText),
      provider: "bestopenapi",
      activeProvider: "bestopenapi",
      model,
      fallbackUsed: options.fallbackUsed,
      fallbackReason: options.fallbackReason,
      durationMs: Date.now() - options.startedAt,
      bestopenapiDurationMs
    };
  } catch (error) {
    const bestopenapiDurationMs = Date.now() - bestStartedAt;
    const message = error instanceof Error ? error.message : String(error);
    const errorType = classifyNetworkError(message);
    console.error("[OCR BestOpenAPI] request error:", sanitizeLogText(message));
    console.info("[OCR BestOpenAPI] final failed:", errorType);

    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      provider: "bestopenapi",
      activeProvider: "bestopenapi",
      model,
      message: errorType === "network_fetch_failed" ? OCR_NETWORK_FINAL_MESSAGE : OCR_FAILURE_MESSAGE,
      errorType,
      fallbackUsed: options.fallbackUsed,
      fallbackReason: options.fallbackReason,
      durationMs: Date.now() - options.startedAt,
      bestopenapiDurationMs
    };
  }
}

function getTencentTextQualityIssue(rawText: string) {
  const compactLength = getCompactTextLength(rawText);
  const optionCount = countChoiceOptions(rawText);
  const hasAllOptions = optionCount >= 4;

  // 清晰印刷体选择题只要文本够长且 A/B/C/D 都在，就直接采用腾讯 OCR。
  if (compactLength > 30 && hasAllOptions) return "";
  if (compactLength === 0) return "empty_text";
  if (compactLength < 30) return "too_short";
  if (!/[\u4e00-\u9fa5A-Za-z0-9]/.test(rawText)) return "garbled";
  if (getGarbledRatio(rawText.replace(/\s+/g, "")) > 0.35) return "garbled";

  const looksChoice = looksLikeChoiceQuestion(rawText);
  if (looksChoice && optionCount === 0) return "choice_options_missing";
  if (looksChoice && optionCount > 0 && optionCount < 4) return "choice_options_incomplete";

  return "";
}

function getCompactTextLength(text: string) {
  return text.replace(/\s+/g, "").length;
}

function looksLikeChoiceQuestion(text: string) {
  return /下列|选项|正确的是|错误的是|不正确的是|可能的是|A[.．、:：)）]|B[.．、:：)）]|C[.．、:：)）]|D[.．、:：)）]/i.test(normalizeOptionLetters(text));
}

function hasChoiceOptions(text: string) {
  return countChoiceOptions(text) >= 4;
}

function countChoiceOptions(text: string) {
  const normalized = normalizeOptionLetters(text);
  return ["A", "B", "C", "D"].filter((option) => {
    const pattern = new RegExp(`(^|[\\n\\r\\s（(\[【;；。])${option}\\s*([.．、:：)）]|(?=\\s+[\\u4e00-\\u9fa5A-Za-z0-9]))`, "i");
    return pattern.test(normalized);
  }).length;
}

function normalizeOptionLetters(text: string) {
  return text
    .replace(/Ａ/g, "A")
    .replace(/Ｂ/g, "B")
    .replace(/Ｃ/g, "C")
    .replace(/Ｄ/g, "D");
}

function getGarbledRatio(text: string) {
  if (!text) return 1;
  const suspicious = text.match(/[�□■◆◇]{1}|[^\u4e00-\u9fa5A-Za-z0-9\s，。！？；：、,.!?;:()（）\[\]【】+\-*/=<>≤≥%℃·^_￥$&]/g) || [];
  return suspicious.length / text.length;
}

function buildBestOpenApiUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");

  if (/\/chat\/completions(?:\?.*)?$/i.test(normalized) || /\/chat\/completions\b/i.test(normalized)) {
    return normalized;
  }

  if (/\/v1$/i.test(normalized)) {
    return `${normalized}/chat/completions`;
  }

  return `${normalized}/v1/chat/completions`;
}

function classifyUpstreamError(status: number, responseText: string) {
  const text = responseText.toLowerCase();

  if (status === 401 || status === 403) return { message: "API Key 或模型权限异常。", errorType: "auth_error" };
  if (/base64|data url|data-url|data:image|invalid image_url|invalid image url|unsupported image url/.test(text)) return { message: OCR_BASE64_UNSUPPORTED_MESSAGE, errorType: "unsupported_image_input" };
  if (/vision|image input|image_input|image-url|image_url|multimodal|multi-modal|modal|image.*not support|not support.*image|unsupported.*image|content.*image/.test(text)) return { message: OCR_VISION_UNSUPPORTED_MESSAGE, errorType: "unsupported_image_input" };
  if (/model not found|invalid model|model.*not exist|model.*does not exist|no such model|unknown model|模型不存在|模型名/.test(text)) return { message: OCR_MODEL_MESSAGE, errorType: "model_not_found" };
  if (status === 404 || /not found|route|path|endpoint|cannot post|invalid url|404/.test(text)) return { message: OCR_BASE_URL_MESSAGE, errorType: "invalid_base_url" };
  if (status === 400 && /model|模型/.test(text)) return { message: OCR_MODEL_MESSAGE, errorType: "model_not_found" };

  return { message: OCR_FAILURE_MESSAGE, errorType: "upstream_status_error" };
}

function classifyNetworkError(message: string) {
  if (/timeout|aborted/i.test(message)) return "timeout_error";
  if (/fetch failed|network|dns|tls|certificate|connection|econn|enotfound|etimedout/i.test(message)) return "network_fetch_failed";
  return "unknown_error";
}

function extractAssistantContent(responseText: string) {
  try {
    const data = JSON.parse(responseText) as {
      choices?: Array<{
        message?: { content?: unknown };
        text?: unknown;
      }>;
    };
    const content = data.choices?.[0]?.message?.content;
    const text = data.choices?.[0]?.text;

    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content
        .map((part) => {
          if (typeof part === "string") return part;
          if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
          return "";
        })
        .filter(Boolean)
        .join("\n");
    }
    if (typeof text === "string") return text;
  } catch {
    return "";
  }

  return "";
}

function normalizeExtractedText(text: string) {
  const cleaned = text
    .replace(/^```(?:txt|text|markdown)?/i, "")
    .replace(/```$/i, "")
    .trim();

  if (!cleaned) return "";

  const hasSubject = /科目判断[:：]/.test(cleaned);
  const hasQuestion = /题目内容[:：]/.test(cleaned);
  if (hasSubject && hasQuestion) return cleaned;

  return `科目判断：${guessSubjectLabel(cleaned)}\n\n题目内容：\n${cleaned}\n\n选项：\n${hasChoiceOptions(cleaned) ? "见题目内容" : "无"}\n\n图示/实验装置说明：\n无\n\n看不清内容：\n无`;
}

function guessSubject(text: string): SubjectGuess {
  const subjectLine = text.match(/科目判断[:：]\s*(物理|化学|不确定|未知|unknown)/i)?.[1];
  if (subjectLine === "物理") return "physics";
  if (subjectLine === "化学") return "chemistry";

  if (/电场|磁场|受力|速度|加速度|动量|电路|牛顿|机械能|电势|洛伦兹力/.test(text)) return "physics";
  if (/化学|反应|离子|电极|氧化|还原|平衡|溶液|方程式|实验现象|mol|浓度/.test(text)) return "chemistry";
  return "unknown";
}

function guessSubjectLabel(text: string) {
  const subject = guessSubject(text);
  if (subject === "physics") return "物理";
  if (subject === "chemistry") return "化学";
  return "不确定";
}

function logOcrSummary(input: {
  configuredProvider: string;
  activeProvider: string;
  tencentConfigured: boolean;
  tencentDurationMs: number;
  bestopenapiDurationMs: number;
  fallbackUsed: boolean;
  fallbackReason: string;
  totalDurationMs: number;
  tencentTextLength: number;
  hasOptions: boolean;
}) {
  console.info(`[OCR] OCR_PROVIDER=${input.configuredProvider || "not configured"}`);
  console.info(`[OCR] activeProvider=${input.activeProvider}`);
  console.info(`[OCR] tencentConfigured=${input.tencentConfigured ? "true" : "false"}`);
  console.info(`[OCR] tencentDurationMs=${input.tencentDurationMs}`);
  console.info(`[OCR] tencentTextLength=${input.tencentTextLength}`);
  console.info(`[OCR] hasOptions=${input.hasOptions ? "true" : "false"}`);
  console.info(`[OCR] fallbackUsed=${input.fallbackUsed ? "true" : "false"}`);
  console.info(`[OCR] fallbackReason=${input.fallbackReason || "none"}`);
  console.info(`[OCR] bestopenapiDurationMs=${input.bestopenapiDurationMs}`);
  console.info(`[OCR] totalDurationMs=${input.totalDurationMs}`);
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}
