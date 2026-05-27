type ImageToTextResult = {
  success: boolean;
  extractedText: string;
  provider?: "bestopenapi";
  model?: string;
  message?: string;
  detail?: string;
};

type ImageToTextInput = {
  imageDataUrl: string;
  mimeType: string;
};

const OCR_PLACEHOLDER_MESSAGE = "图片识别接口待接入，请先手动输入题目文字。";
const OCR_FAILURE_MESSAGE = "图片识别失败，请手动输入题目文字。";

export async function recognizeQuestionImage(input: ImageToTextInput): Promise<ImageToTextResult> {
  const provider = (process.env.OCR_PROVIDER || "placeholder").toLowerCase();

  if (provider !== "bestopenapi") {
    return {
      success: false,
      extractedText: "",
      message: OCR_PLACEHOLDER_MESSAGE
    };
  }

  const apiKey = process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.BESTOPENAPI_VISION_MODEL;

  if (!apiKey || !baseUrl || !model) {
    return {
      success: false,
      extractedText: "",
      message: OCR_PLACEHOLDER_MESSAGE
    };
  }

  const requestUrl = buildBestOpenApiUrl(baseUrl);
  const requestBody = {
    model,
    messages: [
      {
        role: "system",
        content: "你是高中物理化学题目 OCR 助手，只负责从图片中准确提取题目文字、公式、选项和关键信息，不要直接解题。"
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "请识别这张图片中的高中物理/化学题目。要求：1. 尽量保留公式、单位、选项、已知条件；2. 如果图片里有图形、电路图、实验装置，请用文字描述；3. 不要解题；4. 输出纯文本题目。"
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

  console.info("[OCR BestOpenAPI] request url:", requestUrl);
  console.info("[OCR BestOpenAPI] model:", model);
  console.info("[OCR BestOpenAPI] mime type:", input.mimeType);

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
    console.info("[OCR BestOpenAPI] response status:", response.status);
    console.info("[OCR BestOpenAPI] response text:", sanitizeLogText(responseText));

    if (!response.ok) {
      return {
        success: false,
        extractedText: "",
        provider: "bestopenapi",
        model,
        message: OCR_FAILURE_MESSAGE,
        detail: `BestOpenAPI 返回 ${response.status}：${sanitizeLogText(responseText).slice(0, 300)}`
      };
    }

    const extractedText = extractAssistantContent(responseText).trim();

    if (!extractedText) {
      return {
        success: false,
        extractedText: "",
        provider: "bestopenapi",
        model,
        message: OCR_FAILURE_MESSAGE,
        detail: "视觉模型没有返回可解析的题目文字。"
      };
    }

    return {
      success: true,
      extractedText,
      provider: "bestopenapi",
      model
    };
  } catch (error) {
    console.error("[OCR BestOpenAPI] error:", error);

    return {
      success: false,
      extractedText: "",
      provider: "bestopenapi",
      model,
      message: OCR_FAILURE_MESSAGE,
      detail: error instanceof Error ? sanitizeLogText(error.message) : "未知错误"
    };
  }
}

function buildBestOpenApiUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");

  if (/\/chat\/completions$/i.test(normalized)) {
    return normalized;
  }

  if (/\/v1$/i.test(normalized)) {
    return `${normalized}/chat/completions`;
  }

  return `${normalized}/v1/chat/completions`;
}

function extractAssistantContent(responseText: string) {
  try {
    const data = JSON.parse(responseText) as { choices?: Array<{ message?: { content?: unknown }; text?: unknown }> };
    const content = data.choices?.[0]?.message?.content;
    const text = data.choices?.[0]?.text;

    if (typeof content === "string") {
      return content;
    }

    if (typeof text === "string") {
      return text;
    }
  } catch {
    return "";
  }

  return "";
}

function sanitizeLogText(text: string) {
  return text.replace(/sk-[A-Za-z0-9_-]+/g, "sk-***");
}
