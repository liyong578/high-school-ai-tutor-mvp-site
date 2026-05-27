type ImageToTextResult = {
  extractedText: string;
  confidence?: number;
  warning?: string;
};

type ImageToTextInput = {
  imageDataUrl: string;
  mimeType: string;
};

const OCR_PLACEHOLDER_WARNING = "图片识别接口待接入，请先手动输入题目文字。";

export async function recognizeQuestionImage(input: ImageToTextInput): Promise<ImageToTextResult> {
  const provider = (process.env.OCR_PROVIDER || "placeholder").toLowerCase();

  if (provider !== "bestopenapi") {
    return {
      extractedText: "",
      warning: OCR_PLACEHOLDER_WARNING
    };
  }

  const apiKey = process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.BESTOPENAPI_VISION_MODEL || process.env.BESTOPENAPI_OCR_MODEL;

  if (!apiKey || !baseUrl || !model) {
    return {
      extractedText: "",
      warning: OCR_PLACEHOLDER_WARNING
    };
  }

  const requestUrl = buildBestOpenApiUrl(baseUrl);
  const requestBody = {
    model,
    messages: [
      {
        role: "system",
        content: "你是高中物理化学题目图片识别助手。只做 OCR 和题面整理，不解题，不诊断。输出可编辑的纯文本题目内容。"
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "请识别图片中的高中物理或化学题目文字，保留题干、选项、已知条件、公式和单位。不要解题。"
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
  console.info("[OCR BestOpenAPI] response text:", responseText);

  if (!response.ok) {
    return {
      extractedText: "",
      warning: OCR_PLACEHOLDER_WARNING
    };
  }

  const extractedText = extractAssistantContent(responseText).trim();

  if (!extractedText) {
    return {
      extractedText: "",
      warning: OCR_PLACEHOLDER_WARNING
    };
  }

  return { extractedText };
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
