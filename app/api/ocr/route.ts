import { NextResponse } from "next/server";
import { getAuthSessionFromRequest } from "@/lib/auth/session";
import { recognizeQuestionImage } from "@/lib/model/providers/imageToText";
import { understandDiagramImageWithQwenVl } from "@/lib/model/providers/qwenVl";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const OCR_FAILURE_MESSAGE = "图片识别失败，请重新上传清晰图片，或手动输入题目文字。";
const DIAGRAM_FALLBACK_TEXT = "图形信息较复杂，建议结合原图查看。";
const DIAGRAM_SYSTEM_PROMPT = `你是高中物理和化学图形信息理解助手。
你只负责理解图片中的图形、图表、坐标轴、受力方向、电路连接、实验装置或反应流程。
不要重复抄写题干，不要解题，不要判断答案，不要生成诊断报告。
只描述图中明确可见且对解题有用的信息，内容控制在 300 字以内。
如果关键细节看不清或无法确定，只输出：“图形信息较复杂，建议结合原图查看。”`;
const DIAGRAM_USER_PROMPT = `请只补充这张题目图片中的图形信息，不要重复题干文字。

请简短输出：
图中对象：……
关键关系：……
与题干关系：……
解题关键图形信息：……

如果图形模糊、复杂或无法可靠判断，只输出：“图形信息较复杂，建议结合原图查看。”`;

type OcrLikeResult = Awaited<ReturnType<typeof recognizeQuestionImage>>;

export async function POST(request: Request) {
  const requestStartedAt = Date.now();
  const requestId = createRequestId();
  console.info("[OCR] request received");
  console.info("[OCR] requestId:", requestId);

  const session = getAuthSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { success: false, extractedText: "", subjectGuess: "unknown", message: "请先填写手机号、学生信息和体验码，通过验证后再使用图片识题。", errorType: "auth_required" },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const imageUploadMs = Date.now() - requestStartedAt;
    const file = formData.get("image");
    const recognitionMode = String(formData.get("recognitionMode") || "auto");
    const imageCompressionMs = toNonNegativeNumber(formData.get("imageCompressionMs"));
    const originalImageBytes = toNonNegativeNumber(formData.get("originalImageBytes"));
    const forceVision = recognitionMode === "vision";
    const enhanceTriggered = recognitionMode === "enhance";
    const hasImage = file instanceof File;

    console.info("[OCR] image received:", hasImage ? "yes" : "no");
    console.info("[OCR] recognitionMode:", recognitionMode);
    console.info("[OCR Performance] requestId:", requestId);
    console.info("[OCR Performance] imageUploadMs:", imageUploadMs);
    console.info("[OCR Performance] imageCompressionMs:", imageCompressionMs);
    console.info("[OCR Performance] originalImageBytes:", originalImageBytes);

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
    console.info("[OCR] QWEN_VL_MODEL:", process.env.QWEN_VL_MODEL || "qwen3-vl-flash");
    console.info("[OCR] QWEN_VL_FALLBACK_MODEL:", process.env.QWEN_VL_FALLBACK_MODEL || "qwen3-vl-plus");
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

    const recognitionInput = { imageDataUrl, mimeType: file.type, imageByteSize: file.size };
    let result: OcrLikeResult;
    let diagramDescription = "";
    let diagramPrimaryMs = 0;
    let diagramFallbackMs = 0;
    let diagramTotalMs = 0;

    if (enhanceTriggered) {
      const parallelStartedAt = Date.now();
      const [textResult, diagramResult] = await Promise.all([
        recognizeQuestionImage(recognitionInput, { allowVisionFallback: false }),
        understandDiagramImage(imageDataUrl)
      ]);
      result = textResult;
      diagramDescription = normalizeDiagramUnderstanding(diagramResult.text);
      diagramPrimaryMs = diagramResult.primaryDurationMs;
      diagramFallbackMs = diagramResult.fallbackDurationMs;
      diagramTotalMs = diagramResult.qwenVlDurationMs;

      console.info("[OCR Performance] diagramParallelMs:", Date.now() - parallelStartedAt);
      console.info("[OCR Performance] diagramPrimaryMs:", diagramPrimaryMs);
      console.info("[OCR Performance] diagramFallbackMs:", diagramFallbackMs);
      console.info("[OCR Performance] diagramTotalMs:", diagramTotalMs);
    } else {
      result = await recognizeQuestionImage(recognitionInput, { forceVision });
      diagramDescription = extractDiagramDescription(result.extractedText || "");
    }

    const totalDurationMs = Date.now() - requestStartedAt;
    const hasDiagramSuspected = recognitionMode === "auto" ? shouldSuggestDiagramEnhancement(result.extractedText || "") : false;
    const enhancedText = enhanceTriggered ? result.extractedText : undefined;

    console.info(`[OCR] tencentDurationMs=${result.tencentDurationMs || 0}`);
    console.info(`[OCR] tencentTextLength=${result.tencentTextLength || 0}`);
    console.info(`[OCR] isGoodEnough=${result.isGoodEnough ? "true" : "false"}`);
    console.info(`[OCR] hasOptions=${result.hasOptions ? "true" : "false"}`);
    console.info(`[OCR] bestopenapiDurationMs=${result.bestopenapiDurationMs || 0}`);
    console.info(`[OCR] fallbackUsed=${result.fallbackUsed ? "true" : "false"}`);
    console.info(`[OCR] fallbackReason=${result.fallbackReason || "none"}`);
    console.info(`[OCR] hasDiagramSuspected=${hasDiagramSuspected ? "true" : "false"}`);
    console.info(`[OCR] enhanceTriggered=${enhanceTriggered ? "true" : "false"}`);
    console.info("[OCR] autoEnhanceUsed=false");
    console.info(`[OCR] diagramDescriptionLength=${diagramDescription.length}`);
    console.info(`[OCR] enhanceDurationMs=${enhanceTriggered ? totalDurationMs : 0}`);
    console.info(`[OCR] totalDurationMs=${totalDurationMs}`);
    console.info("[OCR Performance] requestId:", requestId);
    console.info("[OCR Performance] recognitionMs:", result.durationMs || totalDurationMs);
    console.info("[OCR Performance] uploadedImageBytes:", file.size);
    console.info("[OCR Performance] requestTotalMs:", totalDurationMs);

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
      diagramDescription: diagramDescription || (enhanceTriggered ? DIAGRAM_FALLBACK_TEXT : ""),
      diagramUnderstanding: diagramDescription || (enhanceTriggered ? DIAGRAM_FALLBACK_TEXT : ""),
      hasDiagramSuspected,
      userMessage: enhanceTriggered ? "图形内容已补充，请检查是否完整。" : undefined,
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
    console.info("[OCR Performance] requestId:", requestId);
    console.info("[OCR Performance] requestTotalMs:", Date.now() - requestStartedAt);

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

async function understandDiagramImage(imageDataUrl: string) {
  const qwenResult = await understandDiagramImageWithQwenVl({
    imageDataUrl,
    systemPrompt: DIAGRAM_SYSTEM_PROMPT,
    userPrompt: DIAGRAM_USER_PROMPT
  });

  console.info("[OCR Diagram] duration ms:", qwenResult.qwenVlDurationMs);
  return qwenResult;
}

function normalizeDiagramUnderstanding(text: string) {
  const normalized = text
    .replace(/^```(?:txt|text|markdown|json)?/i, "")
    .replace(/```$/i, "")
    .trim();

  if (!normalized) return DIAGRAM_FALLBACK_TEXT;
  if (normalized.includes(DIAGRAM_FALLBACK_TEXT)) return DIAGRAM_FALLBACK_TEXT;
  return normalized.slice(0, 800);
}

function shouldSuggestDiagramEnhancement(text: string) {
  return Boolean(getDiagramSignal(text));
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

function buildDiagramFallbackText() {
  return `题目：\n见原题图片。\n\n图形信息：\n${DIAGRAM_FALLBACK_TEXT}\n\n看不清内容：\n图形信息较复杂。`;
}

function guessSubject(text: string) {
  if (/电场|磁场|受力|速度|加速度|动量|电路|牛顿|机械能|电势|洛伦兹力/.test(text)) return "physics" as const;
  if (/化学|反应|离子|电极|氧化|还原|平衡|溶液|方程式|实验现象|mol|浓度|CO2|KOH|Ca\(OH\)2/.test(text)) return "chemistry" as const;
  return "unknown" as const;
}

function maskPhone(phone: string) {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2");
}

function createRequestId() {
  return `ocr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function toNonNegativeNumber(value: FormDataEntryValue | null) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
}
