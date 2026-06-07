import { recognizeWithTencentOcr } from "@/lib/model/providers/tencentOcr";

type SubjectGuess = "physics" | "chemistry" | "unknown";

type OcrProvider = "tencent" | "bestopenapi";

type ImageToTextResult = {
  success: boolean;
  extractedText: string;
  subjectGuess?: SubjectGuess;
  provider?: OcrProvider;
  model?: string;
  message?: string;
  errorType?: string;
  fallbackUsed?: boolean;
  durationMs?: number;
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
  const provider = (process.env.OCR_PROVIDER || "placeholder").toLowerCase();

  console.info("[OCR] provider:", provider);
  console.info("[OCR] image mime type:", input.mimeType);
  console.info("[OCR] image size bytes:", input.imageByteSize);

  if (provider === "tencent") {
    return recognizeWithTencentFirst(input, startedAt);
  }

  if (provider === "bestopenapi") {
    return recognizeWithBestOpenApi(input, { fallbackUsed: false, startedAt });
  }

  console.info("[OCR] final failed: OCR_PROVIDER is not configured");
  return {
    success: false,
    extractedText: "",
    subjectGuess: "unknown",
    message: OCR_PLACEHOLDER_MESSAGE,
    errorType: "missing_env",
    durationMs: Date.now() - startedAt,
    fallbackUsed: false
  };
}

async function recognizeWithTencentFirst(input: ImageToTextInput, startedAt: number): Promise<ImageToTextResult> {
  const fallbackProvider = (process.env.OCR_FALLBACK_PROVIDER || "bestopenapi").toLowerCase();
  const tencentResult = await recognizeWithTencentOcr(input.imageDataUrl);

  console.info("[OCR Tencent] success:", tencentResult.success);
  console.info("[OCR Tencent] duration ms:", tencentResult.durationMs);
  console.info("[OCR Tencent] errorType:", tencentResult.errorType || "none");

  if (tencentResult.success) {
    const normalizedText = normalizeExtractedText(tencentResult.extractedText);
    const qualityIssue = getTencentTextQualityIssue(normalizedText);

    if (!qualityIssue) {
      return {
        success: true,
        extractedText: normalizedText,
        subjectGuess: guessSubject(normalizedText),
        provider: "tencent",
        model: tencentResult.model,
        fallbackUsed: false,
        durationMs: Date.now() - startedAt
      };
    }

    console.info("[OCR Tencent] fallback reason:", qualityIssue);
    if (fallbackProvider === "bestopenapi") {
      const fallbackResult = await recognizeWithBestOpenApi(input, { fallbackUsed: true, startedAt });
      if (fallbackResult.success) {
        return fallbackResult;
      }

      console.info("[OCR Tencent] fallback failed, returning Tencent OCR text");
      return {
        success: true,
        extractedText: normalizedText,
        subjectGuess: guessSubject(normalizedText),
        provider: "tencent",
        model: tencentResult.model,
        fallbackUsed: true,
        durationMs: Date.now() - startedAt,
        message: "腾讯云 OCR 已识别到部分文字，视觉模型兜底未成功，请检查识别结果后再诊断。"
      };
    }

    return {
      success: true,
      extractedText: normalizedText,
      subjectGuess: guessSubject(normalizedText),
      provider: "tencent",
      model: tencentResult.model,
      fallbackUsed: false,
      durationMs: Date.now() - startedAt
    };
  }

  if (fallbackProvider === "bestopenapi") {
    console.info("[OCR Tencent] fallback reason: tencent_failed");
    return recognizeWithBestOpenApi(input, { fallbackUsed: true, startedAt });
  }

  return {
    success: false,
    extractedText: "",
    subjectGuess: "unknown",
    provider: "tencent",
    model: tencentResult.model,
    message: tencentResult.message || OCR_FAILURE_MESSAGE,
    errorType: tencentResult.errorType || "unknown_error",
    fallbackUsed: false,
    durationMs: Date.now() - startedAt
  };
}

async function recognizeWithBestOpenApi(
  input: ImageToTextInput,
  options: { fallbackUsed: boolean; startedAt: number }
): Promise<ImageToTextResult> {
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
      model,
      message: OCR_PLACEHOLDER_MESSAGE,
      errorType: "missing_env",
      fallbackUsed: options.fallbackUsed,
      durationMs: Date.now() - options.startedAt
    };
  }

  const requestUrl = buildBestOpenApiUrl(baseUrl);
  const requestBody = {
    model,
    messages: [
      {
        role: "system",
        content: SYSTEM_PROMPT
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: USER_PROMPT
          },
          {
            type: "image_url",
            image_url: {
              url: input.imageDataUrl
            }
          }
        ]
      }
    ]
  };

  console.info("[OCR BestOpenAPI] final request url:", requestUrl);
  console.info("[OCR BestOpenAPI] fallback used:", options.fallbackUsed ? "yes" : "no");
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
    const safeResponseText = sanitizeLogText(responseText);
    console.info("[OCR BestOpenAPI] upstream status:", response.status);
    console.info("[OCR BestOpenAPI] upstream response text:", safeResponseText.slice(0, 1200));

    if (!response.ok) {
      const classified = classifyUpstreamError(response.status, responseText);
      console.info("[OCR BestOpenAPI] final failed:", classified.errorType);
      return {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        provider: "bestopenapi",
        model,
        message: classified.message,
        errorType: classified.errorType,
        fallbackUsed: options.fallbackUsed,
        durationMs: Date.now() - options.startedAt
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
        model,
        message: OCR_FAILURE_MESSAGE,
        errorType: "json_parse_error",
        fallbackUsed: options.fallbackUsed,
        durationMs: Date.now() - options.startedAt
      };
    }

    console.info("[OCR BestOpenAPI] final success");
    return {
      success: true,
      extractedText,
      subjectGuess: guessSubject(extractedText),
      provider: "bestopenapi",
      model,
      fallbackUsed: options.fallbackUsed,
      durationMs: Date.now() - options.startedAt
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const errorType = classifyNetworkError(message);
    console.error("[OCR BestOpenAPI] request error:", sanitizeLogText(message));
    console.info("[OCR BestOpenAPI] final failed:", errorType);

    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      provider: "bestopenapi",
      model,
      message: errorType === "network_fetch_failed" ? OCR_NETWORK_FINAL_MESSAGE : OCR_FAILURE_MESSAGE,
      errorType,
      fallbackUsed: options.fallbackUsed,
      durationMs: Date.now() - options.startedAt
    };
  }
}

function getTencentTextQualityIssue(text: string) {
  const compact = text.replace(/\s+/g, "");

  if (compact.length < 50) return "too_short";
  if (!/[\u4e00-\u9fa5A-Za-z0-9]/.test(compact)) return "garbled";
  if (getGarbledRatio(compact) > 0.35) return "garbled";
  if (!hasChoiceOptions(text)) return "missing_options";

  return "";
}

function hasChoiceOptions(text: string) {
  return ["A", "B", "C", "D"].every((option) => {
    const pattern = new RegExp(`(^|\\n|\\s|[（(])${option}([.．、)）]|\\s+)`, "i");
    return pattern.test(text);
  });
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

  if (status === 401 || status === 403) {
    return { message: "API Key 或模型权限异常。", errorType: "auth_error" };
  }

  if (/base64|data url|data-url|data:image|invalid image_url|invalid image url|unsupported image url/.test(text)) {
    return { message: OCR_BASE64_UNSUPPORTED_MESSAGE, errorType: "unsupported_image_input" };
  }

  if (/vision|image input|image_input|image-url|image_url|multimodal|multi-modal|modal|image.*not support|not support.*image|unsupported.*image|content.*image/.test(text)) {
    return { message: OCR_VISION_UNSUPPORTED_MESSAGE, errorType: "unsupported_image_input" };
  }

  if (/model not found|invalid model|model.*not exist|model.*does not exist|no such model|unknown model|模型不存在|模型名/.test(text)) {
    return { message: OCR_MODEL_MESSAGE, errorType: "model_not_found" };
  }

  if (status === 404 || /not found|route|path|endpoint|cannot post|invalid url|404/.test(text)) {
    return { message: OCR_BASE_URL_MESSAGE, errorType: "invalid_base_url" };
  }

  if (status === 400 && /model|模型/.test(text)) {
    return { message: OCR_MODEL_MESSAGE, errorType: "model_not_found" };
  }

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

    if (typeof content === "string") {
      return content;
    }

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

    if (typeof text === "string") {
      return text;
    }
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

  if (!cleaned) {
    return "";
  }

  const hasSubject = /科目判断[:：]/.test(cleaned);
  const hasQuestion = /题目内容[:：]/.test(cleaned);

  if (hasSubject && hasQuestion) {
    return cleaned;
  }

  return `科目判断：${guessSubjectLabel(cleaned)}\n\n题目内容：\n${cleaned}\n\n选项：\n无\n\n图示/实验装置说明：\n无\n\n看不清内容：\n无`;
}

function guessSubject(text: string): SubjectGuess {
  const subjectLine = text.match(/科目判断[:：]\s*(物理|化学|不确定|未知|unknown)/i)?.[1];

  if (subjectLine === "物理") return "physics";
  if (subjectLine === "化学") return "chemistry";

  if (/电场|磁场|受力|速度|加速度|动量|电路|牛顿|机械能|电势|洛伦兹力/.test(text)) {
    return "physics";
  }

  if (/化学|反应|离子|电极|氧化|还原|平衡|溶液|方程式|实验现象|mol|浓度/.test(text)) {
    return "chemistry";
  }

  return "unknown";
}

function guessSubjectLabel(text: string) {
  const subject = guessSubject(text);
  if (subject === "physics") return "物理";
  if (subject === "chemistry") return "化学";
  return "不确定";
}

function sanitizeLogText(text: string) {
  return text
    .replace(/sk-[A-Za-z0-9_-]+/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}
