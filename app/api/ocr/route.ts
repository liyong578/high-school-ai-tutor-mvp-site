import { NextResponse } from "next/server";
import { getAuthSessionFromRequest } from "@/lib/auth/session";
import { recognizeQuestionImage } from "@/lib/model/providers/imageToText";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const OCR_FAILURE_MESSAGE = "图片识别失败，请重新上传清晰图片，或手动输入题目文字。";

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
    const activeProvider = forceVision ? "bestopenapi" : normalizedProvider === "tencent" ? "tencent" : normalizedProvider === "bestopenapi" ? "bestopenapi" : "none";
    const tencentConfigured = Boolean(process.env.TENCENT_SECRET_ID?.trim() && process.env.TENCENT_SECRET_KEY?.trim());

    console.info("[OCR] image mime type:", file.type || "unknown");
    console.info("[OCR] image size bytes:", file.size);
    console.info(`[OCR] OCR_PROVIDER=${normalizedProvider}`);
    console.info(`[OCR] activeProvider=${activeProvider}`);
    console.info(`[OCR] tencentConfigured=${tencentConfigured ? "true" : "false"}`);
    console.info("[OCR] TENCENT_OCR_REGION:", process.env.TENCENT_OCR_REGION || "ap-guangzhou");
    console.info("[OCR] OCR_FALLBACK_PROVIDER:", process.env.OCR_FALLBACK_PROVIDER || "not configured");
    console.info("[OCR] BESTOPENAPI_VISION_MODEL:", process.env.BESTOPENAPI_VISION_MODEL || "not configured");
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

    const result = await recognizeQuestionImage(
      { imageDataUrl, mimeType: file.type, imageByteSize: file.size },
      { forceVision }
    );
    const totalDurationMs = Date.now() - requestStartedAt;

    console.info(`[OCR] tencentDurationMs=${result.tencentDurationMs || 0}`);
    console.info(`[OCR] tencentTextLength=${result.tencentTextLength || 0}`);
    console.info(`[OCR] isGoodEnough=${result.isGoodEnough ? "true" : "false"}`);
    console.info(`[OCR] hasOptions=${result.hasOptions ? "true" : "false"}`);
    console.info(`[OCR] bestopenapiDurationMs=${result.bestopenapiDurationMs || 0}`);
    console.info(`[OCR] fallbackUsed=${result.fallbackUsed ? "true" : "false"}`);
    console.info(`[OCR] fallbackReason=${result.fallbackReason || "none"}`);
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
          quality: result.quality || "poor"
        },
        { status: 400 }
      );
    }

    console.info("[OCR] final success");
    console.info("[OCR] final provider:", result.provider || "unknown");

    return NextResponse.json({
      success: true,
      extractedText: result.extractedText,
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

function maskPhone(phone: string) {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2");
}
