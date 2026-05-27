import { NextResponse } from "next/server";
import { recognizeQuestionImage } from "@/lib/model/providers/imageToText";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const OCR_FAILURE_MESSAGE = "图片识别失败，请重新上传清晰图片，或手动输入题目文字。";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("image");

    if (!(file instanceof File)) {
      console.info("[OCR API] no image file received");
      return NextResponse.json(
        { success: false, extractedText: "", subjectGuess: "unknown", message: "请先上传题目图片。" },
        { status: 400 }
      );
    }

    console.info("[OCR API] image mime type:", file.type);
    console.info("[OCR API] image size bytes:", file.size);

    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      return NextResponse.json(
        { success: false, extractedText: "", subjectGuess: "unknown", message: "请上传 jpg、jpeg、png 或 webp 格式的题目图片。" },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        { success: false, extractedText: "", subjectGuess: "unknown", message: "图片过大，请压缩后再上传。" },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const imageDataUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
    const result = await recognizeQuestionImage({ imageDataUrl, mimeType: file.type, imageByteSize: file.size });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          extractedText: "",
          subjectGuess: result.subjectGuess || "unknown",
          message: result.message || OCR_FAILURE_MESSAGE,
          provider: result.provider,
          model: result.model
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      extractedText: result.extractedText,
      subjectGuess: result.subjectGuess || "unknown",
      provider: result.provider,
      model: result.model
    });
  } catch (error) {
    console.error("[OCR API] error:", error);

    return NextResponse.json(
      {
        success: false,
        extractedText: "",
        subjectGuess: "unknown",
        message: OCR_FAILURE_MESSAGE
      },
      { status: 400 }
    );
  }
}
