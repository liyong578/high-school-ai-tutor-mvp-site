import { NextResponse } from "next/server";
import { recognizeQuestionImage } from "@/lib/model/providers/imageToText";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE = 6 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("image");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { extractedText: "", warning: "请先上传题目图片。" },
        { status: 400 }
      );
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { extractedText: "", warning: "请上传图片文件。" },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        { extractedText: "", warning: "图片过大，请上传 6MB 以内的题目图片。" },
        { status: 400 }
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const imageDataUrl = `data:${file.type};base64,${bytes.toString("base64")}`;
    const result = await recognizeQuestionImage({ imageDataUrl, mimeType: file.type });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[OCR API] error:", error);

    return NextResponse.json({
      extractedText: "",
      warning: "图片识别接口待接入，请先手动输入题目文字。"
    });
  }
}
