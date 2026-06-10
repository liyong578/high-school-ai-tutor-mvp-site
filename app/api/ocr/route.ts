import { NextResponse } from "next/server";
import { getAuthSessionFromRequest } from "@/lib/auth/session";
import { recognizeQuestionImage } from "@/lib/model/providers/imageToText";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const OCR_FAILURE_MESSAGE = "图片识别失败，请重新上传清晰图片，或手动输入题目文字。";
const DIAGRAM_SYSTEM_PROMPT = `你是一个高中物理和化学图形题识别助手。
你的任务不是解题，而是补充识别图片中的图形、坐标图、曲线图、电路图、实验装置图、几何图或选项图。
请保留题干文字，重点描述图形信息。
如果是 A/B/C/D 图像选项，请逐项描述坐标轴含义、曲线趋势、起点终点、平台段、上升下降关系。
不要直接给答案。
不要进行解题。
不要生成诊断报告。`;
const DIAGRAM_USER_PROMPT = `请补充识别这张高中物理/化学题图片中的图形信息。
要求：
1. 保留题干文字。
2. 描述图形选项，不要求重新画图。
3. 对 A/B/C/D 图像选项逐项描述趋势。
4. 对坐标轴含义、曲线变化趋势、实验装置或电路结构进行文字描述。
5. 不要直接解题，不要给答案，不要生成诊断报告。

请按格式输出：
题目：
……

图形信息：
A：……
B：……
C：……
D：……

看不清内容：
无 / ……`;

type OcrLikeResult = Awaited<ReturnType<typeof recognizeQuestionImage>>;

export async function POST(request: Request) {
  const requestStartedAt = Date.now();
  console.info("[OCR] request received");

  const session = getAuthSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { success: false, extractedText: "", subjectGuess: "unknown", message: "请先填写手机号、学生信息和体验码，通过验证后再使用图片识题。", errorType: "auth_required" },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("image");
    const recognitionMode = String(formData.get("recognitionMode") || "auto");
    const forceVision = recognitionMode === "vision";
    const enhanceTriggered = recognitionMode === "enhance";
    const hasImage = file instanceof File;

    console.info("[OCR] image received:", hasImage ? "yes" : "no");
    console.info("[OCR] recognitionMode:", recognitionMode);

    if (!hasImage) {
      console.info("[OCR] final failed: no image file received");
      return NextResponse.json(
        { success: false, extractedText: "", subjectGuess: "unknown", message: "请先上传题目图片。", errorType: "missing_image" },
        { status: 400 }
      );
    }

    const configuredProvider = (process.env.OCR_PROVIDER || "tencent").trim();
    const normalizedProvider = configuredProvider.toLowerCase();
    const activeProvider = forceVision || enhanceTriggered ? "bestopenapi" : normalizedProvider === "tencent" ? "tencent" : normalizedProvider === "bestopenapi" ? "bestopenapi" : "none";
    const tencentConfigured = Boolean(process.env.TENCENT_SECRET_ID?.trim() && process.env.TENCENT_SECRET_KEY?.trim());

    console.info("[OCR] image mime type:", file.type || "unknown");
    console.info("[OCR] image size bytes:", file.size);
    console.info(`[OCR] OCR_PROVIDER=${normalizedProvider}`);
    console.info(`[OCR] activeProvider=${activeProvider}`);
    console.info(`[OCR] tencentConfigured=${tencentConfigured ? "true" : "false"}`);
    console.info("[OCR] TENCENT_OCR_REGION:", process.env.TENCENT_OCR_REGION || "ap-guangzhou");
    console.info("[OCR] OCR_FALLBACK_PROVIDER:", process.env.OCR_FALLBACK_PROVIDER || "not configured");
    console.info("[OCR] BESTOPENAPI_VISION_MODEL:", process.env.BESTOPENAPI_VISION_MODEL || "not configured");
    console.info("[OCR] DIAGRAM_VISION_MODEL:", process.env.DIAGRAM_VISION_MODEL || "not configured");
    console.info("[OCR] authorized phone:", maskPhone(session.phone));

    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      console.info("[OCR] final failed: unsupported image type");
      return NextResponse.json(
        { success: false, extractedText: "", subjectGuess: "unknown", message: "请上传 jpg、jpeg、png 或 webp 格式的题目图片。", errorType: "unsupported_image_type" },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_SIZE) {
      console.info("[OCR] final failed: image too large");
      return NextResponse.json(
        { success: false, extractedText: "", subjectGuess: "unknown", message: "图片过大，请压缩后再上传。", errorType: "image_too_large" },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const imageDataUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
    console.info("[OCR] base64 data url length:", imageDataUrl.length);

    let result: OcrLikeResult = enhanceTriggered
      ? await enhanceDiagramImage(imageDataUrl, requestStartedAt)
      : await recognizeQuestionImage(
        { imageDataUrl, mimeType: file.type, imageByteSize: file.size },
        { forceVision }
      );

    const initialTencentDurationMs = result.tencentDurationMs || 0;
    const initialTencentTextLength = result.tencentTextLength || (result.extractedText || "").length;
    const autoEnhanceReason = recognitionMode === "auto" && result.success
      ? getAutoDiagramEnhanceReason(result.extractedText || "")
      : "";
    let autoEnhanceUsed = false;

    console.info(`[OCR] autoDiagramEnhanceReason=${autoEnhanceReason || "none"}`);

    if (autoEnhanceReason) {
      console.info("[OCR] calling vision fallback");
      const enhancedResult = await enhanceDiagramImage(imageDataUrl, requestStartedAt);
      if (enhancedResult.success && enhancedResult.extractedText) {
        autoEnhanceUsed = true;
        result = {
          ...enhancedResult,
          fallbackUsed: true,
          fallbackReason: `auto_diagram_enhance:${autoEnhanceReason}`,
          tencentDurationMs: initialTencentDurationMs,
          tencentTextLength: initialTencentTextLength,
          hasOptions: true,
          isGoodEnough: true,
          quality: "good"
        };
      } else {
        console.info("[OCR] diagram enhance failed, returning fast OCR text");
      }
    }

    const totalDurationMs = Date.now() - requestStartedAt;
    const diagramDescription = extractDiagramDescription(result.extractedText || "");
    const hasDiagramSuspected = recognitionMode === "auto" && !autoEnhanceUsed ? shouldSuggestDiagramEnhancement(result.extractedText || "") : false;
    const enhancedText = enhanceTriggered || autoEnhanceUsed ? result.extractedText : undefined;

    console.info(`[OCR] tencentDurationMs=${result.tencentDurationMs || 0}`);
    console.info(`[OCR] tencentTextLength=${result.tencentTextLength || 0}`);
    console.info(`[OCR] isGoodEnough=${result.isGoodEnough ? "true" : "false"}`);
    console.info(`[OCR] hasOptions=${result.hasOptions ? "true" : "false"}`);
    console.info(`[OCR] bestopenapiDurationMs=${result.bestopenapiDurationMs || 0}`);
    console.info(`[OCR] fallbackUsed=${result.fallbackUsed ? "true" : "false"}`);
    console.info(`[OCR] fallbackReason=${result.fallbackReason || "none"}`);
    console.info(`[OCR] hasDiagramSuspected=${hasDiagramSuspected ? "true" : "false"}`);
    console.info(`[OCR] enhanceTriggered=${enhanceTriggered ? "true" : "false"}`);
    console.info(`[OCR] autoEnhanceUsed=${autoEnhanceUsed ? "true" : "false"}`);
    console.info(`[OCR] diagramDescriptionLength=${diagramDescription.length}`);
    console.info(`[OCR] enhanceDurationMs=${enhanceTriggered || autoEnhanceUsed ? totalDurationMs : 0}`);
    console.info(`[OCR] totalDurationMs=${totalDurationMs}`);

    if (!result.success) {
      console.info("[OCR] final failed:", result.errorType || result.message || "unknown");
      return NextResponse.json(
        {
          success: false,
          extractedText: "",
          subjectGuess: result.subjectGuess || "unknown",
          message: result.message || OCR_FAILURE_MESSAGE,
          errorType: result.errorType || "unknown_error",
          provider: result.provider,
          model: result.model,
          fallbackUsed: result.fallbackUsed || false,
          fallbackReason: result.fallbackReason || "",
          durationMs: result.durationMs || totalDurationMs,
          tencentTextLength: result.tencentTextLength || 0,
          hasOptions: result.hasOptions || false,
          isGoodEnough: result.isGoodEnough || false,
          quality: result.quality || "poor",
          hasDiagramSuspected: false,
          diagramDescription: ""
        },
        { status: 400 }
      );
    }

    console.info("[OCR] final success");
    console.info("[OCR] final provider:", result.provider || "unknown");

    return NextResponse.json({
      success: true,
      extractedText: result.extractedText,
      enhancedText,
      diagramDescription,
      hasDiagramSuspected,
      userMessage: enhanceTriggered || autoEnhanceUsed ? "图形内容已补充，请检查是否完整。" : undefined,
      subjectGuess: result.subjectGuess || "unknown",
      provider: result.provider,
      model: result.model,
      fallbackUsed: result.fallbackUsed || false,
      fallbackReason: result.fallbackReason || "",
      durationMs: result.durationMs || totalDurationMs,
      tencentTextLength: result.tencentTextLength || 0,
      hasOptions: result.hasOptions || false,
      isGoodEnough: result.isGoodEnough || false,
      quality: result.quality || "good"
    });
  } catch (error) {
    console.error("[OCR] final failed:", error instanceof Error ? error.message : String(error));

    return NextResponse.json(
      {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        message: OCR_FAILURE_MESSAGE,
        errorType: "unknown_error"
      },
      { status: 400 }
    );
  }
}

async function enhanceDiagramImage(imageDataUrl: string, startedAt: number): Promise<OcrLikeResult> {
  const apiKey = process.env.BESTOPENAPI_API_KEY;
  const baseUrl = process.env.BESTOPENAPI_BASE_URL;
  const model = process.env.BESTOPENAPI_VISION_MODEL || process.env.DIAGRAM_VISION_MODEL;
  const bestStartedAt = Date.now();

  console.info("[OCR Diagram] model:", model || "not configured");

  if (!apiKey || !baseUrl || !model) {
    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      provider: "bestopenapi",
      activeProvider: "bestopenapi",
      model,
      message: OCR_FAILURE_MESSAGE,
      errorType: "missing_env",
      fallbackUsed: false,
      fallbackReason: "diagram_model_missing_env",
      durationMs: Date.now() - startedAt,
      bestopenapiDurationMs: Date.now() - bestStartedAt,
      quality: "poor",
      isGoodEnough: false
    };
  }

  try {
    const response = await fetch(buildBestOpenApiUrl(baseUrl), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: DIAGRAM_SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: DIAGRAM_USER_PROMPT },
              { type: "image_url", image_url: { url: imageDataUrl } }
            ]
          }
        ]
      })
    });
    const responseText = await response.text();
    const bestopenapiDurationMs = Date.now() - bestStartedAt;
    console.info("[OCR Diagram] upstream status:", response.status);
    console.info("[OCR Diagram] duration ms:", bestopenapiDurationMs);
    console.info("[OCR Diagram] upstream response text:", sanitizeLogText(responseText).slice(0, 1000));

    if (!response.ok) {
      return {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        provider: "bestopenapi",
        activeProvider: "bestopenapi",
        model,
        message: OCR_FAILURE_MESSAGE,
        errorType: "upstream_status_error",
        fallbackUsed: false,
        fallbackReason: "diagram_upstream_failed",
        durationMs: Date.now() - startedAt,
        bestopenapiDurationMs,
        quality: "poor",
        isGoodEnough: false
      };
    }

    const extractedText = normalizeEnhanceText(extractAssistantContent(responseText));
    return {
      success: Boolean(extractedText),
      extractedText,
      subjectGuess: guessSubject(extractedText),
      provider: "bestopenapi",
      activeProvider: "bestopenapi",
      model,
      fallbackUsed: false,
      fallbackReason: "diagram_enhance",
      durationMs: Date.now() - startedAt,
      bestopenapiDurationMs,
      quality: extractedText ? "good" : "poor",
      isGoodEnough: Boolean(extractedText)
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[OCR Diagram] request error:", sanitizeLogText(message));
    return {
      success: false,
      extractedText: "",
      subjectGuess: "unknown",
      provider: "bestopenapi",
      activeProvider: "bestopenapi",
      model,
      message: OCR_FAILURE_MESSAGE,
      errorType: "network_fetch_failed",
      fallbackUsed: false,
      fallbackReason: "diagram_network_failed",
      durationMs: Date.now() - startedAt,
      bestopenapiDurationMs: Date.now() - bestStartedAt,
      quality: "poor",
      isGoodEnough: false
    };
  }
}

function shouldSuggestDiagramEnhancement(text: string) {
  return Boolean(getDiagramSignal(text));
}

function getAutoDiagramEnhanceReason(text: string) {
  const signal = getDiagramSignal(text);
  if (!signal) return "";
  if (signal.noisyOptionGraph || signal.tooManySingleMarks || signal.scatteredOptions) return signal.reason;
  if (signal.diagramKeyword && (signal.singleCharRatio >= 0.18 || signal.singleCharLines >= 4 || signal.manyAxisMarks)) return signal.reason;
  return "";
}

function getDiagramSignal(text: string) {
  const normalized = text.trim();
  if (!normalized) return null;
  const lines = normalized.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const singleCharLines = lines.filter((line) => /^[A-Da-d0-9nNvVxXyYoO]$/.test(line)).length;
  const singleCharRatio = lines.length > 0 ? singleCharLines / lines.length : 0;
  const diagramKeyword = /图|图像|曲线|坐标|关系|函数|变化|电路图|装置图|受力图|如图|下图|横轴|纵轴|坐标轴|体积|物质的量|n\s*[-—]?\s*V|A、B、C、D\s*图像|A\/B\/C\/D\s*图像/i.test(normalized);
  const scatteredOptions = /A[\s\S]{0,12}B[\s\S]{0,12}C[\s\S]{0,12}D/.test(normalized) && !/A[.．、:：)）]\s*[\u4e00-\u9fa5A-Za-z]{3,}/.test(normalized);
  const manyAxisMarks = (normalized.match(/\b[01-9nNvVxXyY]\b/g) || []).length >= 8;
  const optionMarks = (normalized.match(/(^|\n)\s*[A-Da-d]\s*($|\n)/g) || []).length;
  const readableChineseLines = lines.filter((line) => /[\u4e00-\u9fa5]{4,}/.test(line)).length;
  const noisyOptionGraph = diagramKeyword && optionMarks >= 3 && readableChineseLines <= 3;
  const tooManySingleMarks = singleCharLines >= 8 || singleCharRatio >= 0.28;
  const suspicious = diagramKeyword || tooManySingleMarks || scatteredOptions || manyAxisMarks || noisyOptionGraph;

  if (!suspicious) return null;

  return {
    reason: noisyOptionGraph
      ? "noisy_option_graph"
      : tooManySingleMarks
        ? "many_single_character_lines"
        : scatteredOptions
          ? "scattered_option_marks"
          : manyAxisMarks
            ? "many_axis_marks"
            : "diagram_keyword",
    diagramKeyword,
    singleCharLines,
    singleCharRatio,
    scatteredOptions,
    manyAxisMarks,
    noisyOptionGraph,
    tooManySingleMarks
  };
}

function extractDiagramDescription(text: string) {
  const match = text.match(/(?:图形信息|图示\/实验装置说明|图示说明|实验装置说明)[:：]\s*([\s\S]*?)(?:\n\s*(?:看不清内容|题目内容|选项)[:：]|$)/);
  const value = match?.[1]?.trim() || "";
  if (!value || value === "无") return "";
  return value;
}

function normalizeEnhanceText(text: string) {
  return text.replace(/^```(?:txt|text|markdown)?/i, "").replace(/```$/i, "").trim();
}

function extractAssistantContent(responseText: string) {
  try {
    const data = JSON.parse(responseText) as { choices?: Array<{ message?: { content?: unknown }; text?: unknown }> };
    const content = data.choices?.[0]?.message?.content;
    const text = data.choices?.[0]?.text;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content.map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
        return "";
      }).filter(Boolean).join("\n");
    }
    if (typeof text === "string") return text;
  } catch {
    return "";
  }
  return "";
}

function buildBestOpenApiUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  if (/\/chat\/completions(?:\?.*)?$/i.test(normalized) || /\/chat\/completions\b/i.test(normalized)) return normalized;
  if (/\/v1$/i.test(normalized)) return `${normalized}/chat/completions`;
  return `${normalized}/v1/chat/completions`;
}

function guessSubject(text: string) {
  if (/电场|磁场|受力|速度|加速度|动量|电路|牛顿|机械能|电势|洛伦兹力/.test(text)) return "physics" as const;
  if (/化学|反应|离子|电极|氧化|还原|平衡|溶液|方程式|实验现象|mol|浓度|CO2|KOH|Ca\(OH\)2/.test(text)) return "chemistry" as const;
  return "unknown" as const;
}

function sanitizeLogText(text: string) {
  return text.replace(/sk-[A-Za-z0-9_-]+/g, "sk-***").replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***");
}

function maskPhone(phone: string) {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2");
}
