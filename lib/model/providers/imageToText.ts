import {
  FetchWithRetryError,
  fetchWithRetry,
  type FetchAttemptLog,
  type FetchAttemptStartLog
} from "@/lib/utils/fetchWithRetry";

type SubjectGuess = "physics" | "chemistry" | "unknown";

type ImageToTextResult = {
  success: boolean;
  extractedText: string;
  subjectGuess?: SubjectGuess;
  provider?: "bestopenapi";
  model?: string;
  message?: string;
  errorType?: string;
};

type ImageToTextInput = {
  imageDataUrl: string;
  mimeType: string;
  imageByteSize: number;
};

const OCR_PLACEHOLDER_MESSAGE = "图片识别接口待接入，请先手动输入题目文字。";
const OCR_FAILURE_MESSAGE = "图片识别失败，请重新上传清晰图片，或手动输入题目文字。";
const OCR_NETWORK_FINAL_MESSAGE = "自动识题暂时不稳定，你可以手动输入题干、选项和公式，仍可继续生成诊断报告。";
const OCR_TIMEOUT_MESSAGE = "图片识别响应较慢，请稍后重试或手动输入题目文字。";
const OCR_VISION_UNSUPPORTED_MESSAGE = "当前视觉模型不支持图片输入，请更换支持 vision/image input 的模型。";
const OCR_BASE_URL_MESSAGE = "请检查 BESTOPENAPI_BASE_URL。";
const OCR_MODEL_MESSAGE = "请检查 BESTOPENAPI_VISION_MODEL。";
const OCR_BASE64_UNSUPPORTED_MESSAGE = "当前平台不支持 base64 图片输入，需要换视觉模型或改用临时图片 URL。";

const SYSTEM_PROMPT = `你是高中物理化学题目图片识别助手。
只做 OCR 和图示转文字，不解题，不给答案，不生成报告。
尽量保留题干、选项、公式、单位、已知条件、图示/电路/实验装置说明。
看不清处用【此处看不清】标注。
输出简洁纯文本。`;

const USER_PROMPT = `请快速识别图片中的高中物理/化学题目，输出可供学生确认和修改的纯文本。
不要解题，不要给答案。
格式：
科目判断：物理 / 化学 / 不确定

题目内容：
...

选项：
A. ...
B. ...
C. ...
D. ...
没有选项写“无”。

图示/实验装置说明：
没有写“无”。

看不清内容：
没有写“无”。`;

export async function recognizeQuestionImage(input: ImageToTextInput): Promise<ImageToTextResult> {
  const provider = (process.env.OCR_PROVIDER || "placeholder").toLowerCase();

  console.info("[OCR] provider:", provider);
  console.info("[OCR] image mime type:", input.mimeType);
  console.info("[OCR] image size bytes:", input.imageByteSize);

  if (provider !== "bestopenapi") {
    console.info("[OCR] final failed: OCR_PROVIDER is not bestopenapi");
    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      message: OCR_PLACEHOLDER_MESSAGE,
      errorType: "missing_env"
    };
  }

  const apiKey = process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.BESTOPENAPI_VISION_MODEL;

  console.info("[OCR] BESTOPENAPI_VISION_MODEL:", model || "not configured");

  if (!apiKey || !baseUrl || !model) {
    console.info("[OCR] final failed: missing BestOpenAPI OCR env");
    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      provider: "bestopenapi",
      model,
      message: OCR_PLACEHOLDER_MESSAGE,
      errorType: "missing_env"
    };
  }

  const requestUrl = buildBestOpenApiUrl(baseUrl);
  const requestBody = {
    model,
    temperature: 0,
    max_tokens: 1000,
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
              url: input.imageDataUrl,
              detail: "low"
            }
          }
        ]
      }
    ]
  };

  console.info("[OCR] final request url:", requestUrl);
  console.info("[OCR] request mode: OpenAI-compatible vision chat completions");

  try {
    const response = await fetchWithRetry(requestUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestBody),
      retries: 2,
      timeoutMs: 25000,
      onAttemptStart: (log) => logOcrAttemptStart(log, model),
      onAttempt: (log) => logOcrAttempt(log, model)
    });

    const responseText = await response.text();
    const safeResponseText = sanitizeLogText(responseText);
    console.info("[OCR] upstream status:", response.status);
    console.info("[OCR] upstream response text:", safeResponseText);

    if (!response.ok) {
      const classified = classifyUpstreamError(response.status, responseText);
      console.info("[OCR] final failed:", classified.errorType);
      return {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        provider: "bestopenapi",
        model,
        message: classified.message,
        errorType: classified.errorType
      };
    }

    const rawContent = extractAssistantContent(responseText).trim();
    const extractedText = normalizeExtractedText(rawContent);

    if (!extractedText) {
      console.info("[OCR] final failed: json_parse_error");
      return {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        provider: "bestopenapi",
        model,
        message: OCR_FAILURE_MESSAGE,
        errorType: "json_parse_error"
      };
    }

    console.info("[OCR] final success");
    return {
      success: true,
      extractedText,
      subjectGuess: guessSubject(extractedText),
      provider: "bestopenapi",
      model
    };
  } catch (error) {
    const classified = classifyFetchWithRetryError(error);
    console.error("[OCR] final failed reason:", `${classified.errorType}: ${sanitizeLogText(classified.logMessage)}`);
    console.error("[OCR] request error:", sanitizeLogText(classified.logMessage));

    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      provider: "bestopenapi",
      model,
      message: classified.message,
      errorType: classified.errorType
    };
  }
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

function classifyFetchWithRetryError(error: unknown) {
  if (error instanceof FetchWithRetryError) {
    if (error.errorType === "timeout_error") {
      return { message: OCR_TIMEOUT_MESSAGE, errorType: "timeout_error", logMessage: error.message };
    }

    if (error.errorType === "network_fetch_failed") {
      return { message: OCR_NETWORK_FINAL_MESSAGE, errorType: "network_fetch_failed", logMessage: error.message };
    }

    if (error.status === 404) {
      return { message: OCR_BASE_URL_MESSAGE, errorType: "invalid_base_url", logMessage: error.message };
    }

    if (error.errorType === "auth_error") {
      return { message: "API Key 或模型权限异常。", errorType: "auth_error", logMessage: error.message };
    }

    return { message: OCR_FAILURE_MESSAGE, errorType: error.errorType, logMessage: error.message };
  }

  const message = error instanceof Error ? error.message : String(error);
  return { message: OCR_FAILURE_MESSAGE, errorType: "unknown_error", logMessage: message };
}

function logOcrAttemptStart(log: FetchAttemptStartLog, model: string) {
  console.info("[OCR] attempt start:", `${log.attempt}/${log.maxAttempts}`);
  console.info("[OCR] attempt number:", log.attempt);
  console.info("[OCR] max attempts:", log.maxAttempts);
  console.info("[OCR] attempt final URL:", log.finalUrl);
  console.info("[OCR] attempt model:", model);
}

function logOcrAttempt(log: FetchAttemptLog, model: string) {
  console.info("[OCR] attempt result:", `${log.attempt}/${log.maxAttempts}`);
  console.info("[OCR] attempt number:", log.attempt);
  console.info("[OCR] max attempts:", log.maxAttempts);
  console.info("[OCR] attempt final URL:", log.finalUrl);
  console.info("[OCR] attempt model:", model);
  console.info("[OCR] attempt duration ms:", log.durationMs);
  console.info("[OCR] attempt status:", log.status || "not available");
  console.info("[OCR] attempt errorType:", log.errorType || "none");
  console.info("[OCR] attempt error message:", log.errorMessage ? sanitizeLogText(log.errorMessage) : "none");
  console.info("[OCR] attempt will retry:", log.willRetry ? "yes" : "no");
  console.info("[OCR] retry delay ms:", log.retryDelayMs);

  if (log.willRetry) {
    console.info("[OCR] retrying after ms:", log.retryDelayMs);
  }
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
