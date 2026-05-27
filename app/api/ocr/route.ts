import { NextResponse } from "next/server";
import { recognizeQuestionImage } from "@/lib/model/providers/imageToText";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("image");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, extractedText: "", message: "请先上传题目图片。" },
        { status: 400 }
      );
    }

    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      return NextResponse.json(
        { success: false, extractedText: "", message: "请上传 jpg、jpeg、png 或 webp 格式的题目图片。" },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        { success: false, extractedText: "", message: "图片过大，请压缩后再上传。" },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const imageDataUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
    const result = await recognizeQuestionImage({ imageDataUrl, mimeType: file.type });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    console.error("[OCR API] error:", error);

    return NextResponse.json(
      {
        success: false,
        extractedText: "",
        message: "图片识别失败，请手动输入题目文字。",
        detail: "服务端处理图片时发生错误，未保存图片，也未暴露 API Key。"
      },
      { status: 400 }
    );
  }
}
