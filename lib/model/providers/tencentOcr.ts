import { createHash, createHmac } from "crypto";

export type TencentOcrResult = {
  success: boolean;
  extractedText: string;
  provider: "tencent";
  model: "GeneralBasicOCR";
  durationMs: number;
  message?: string;
  errorType?: string;
};

type TencentOcrResponse = {
  Response?: {
    TextDetections?: Array<{ DetectedText?: string }>;
    Error?: { Code?: string; Message?: string };
    RequestId?: string;
  };
};

const TENCENT_OCR_ENDPOINT = "https://ocr.tencentcloudapi.com";
const TENCENT_OCR_SERVICE = "ocr";
const TENCENT_OCR_ACTION = "GeneralBasicOCR";
const TENCENT_OCR_VERSION = "2018-11-19";
const TENCENT_OCR_MODEL = "GeneralBasicOCR";
const OCR_FAILURE_MESSAGE = "腾讯云 OCR 识别失败，已尝试使用视觉模型兜底。";

export async function recognizeWithTencentOcr(imageDataUrl: string): Promise<TencentOcrResult> {
  const startedAt = Date.now();
  const secretId = process.env.TENCENT_SECRET_ID;
  const secretKey = process.env.TENCENT_SECRET_KEY;
  const region = process.env.TENCENT_OCR_REGION || "ap-guangzhou";

  if (!secretId || !secretKey) {
    return {
      success: false,
      extractedText: "",
      provider: "tencent",
      model: TENCENT_OCR_MODEL,
      durationMs: Date.now() - startedAt,
      message: "腾讯云 OCR 未配置，请检查 TENCENT_SECRET_ID 和 TENCENT_SECRET_KEY。",
      errorType: "missing_env"
    };
  }

  const imageBase64 = stripDataUrlPrefix(imageDataUrl);
  const payload = JSON.stringify({ ImageBase64: imageBase64 });
  const timestamp = Math.floor(Date.now() / 1000);
  const headers = buildTencentHeaders({ secretId, secretKey, region, timestamp, payload });

  console.info("[Tencent OCR] final request url:", TENCENT_OCR_ENDPOINT);
  console.info("[Tencent OCR] action:", TENCENT_OCR_ACTION);
  console.info("[Tencent OCR] region:", region);

  try {
    const response = await fetch(TENCENT_OCR_ENDPOINT, {
      method: "POST",
      headers,
      body: payload
    });
    const responseText = await response.text();
    const durationMs = Date.now() - startedAt;

    console.info("[Tencent OCR] upstream status:", response.status);
    console.info("[Tencent OCR] duration ms:", durationMs);
    console.info("[Tencent OCR] response snippet:", sanitizeLogText(responseText).slice(0, 1200));

    if (!response.ok) {
      return {
        success: false,
        extractedText: "",
        provider: "tencent",
        model: TENCENT_OCR_MODEL,
        durationMs,
        message: OCR_FAILURE_MESSAGE,
        errorType: classifyTencentHttpError(response.status)
      };
    }

    const data = safeJsonParse<TencentOcrResponse>(responseText);
    const error = data?.Response?.Error;
    if (error) {
      return {
        success: false,
        extractedText: "",
        provider: "tencent",
        model: TENCENT_OCR_MODEL,
        durationMs,
        message: error.Message || OCR_FAILURE_MESSAGE,
        errorType: classifyTencentApiError(error.Code || "")
      };
    }

    const rawText = data?.Response?.TextDetections
      ?.map((item) => item.DetectedText || "")
      .filter(Boolean)
      .join("\n")
      .trim() || "";

    if (!rawText) {
      return {
        success: false,
        extractedText: "",
        provider: "tencent",
        model: TENCENT_OCR_MODEL,
        durationMs,
        message: OCR_FAILURE_MESSAGE,
        errorType: "empty_text"
      };
    }

    return {
      success: true,
      extractedText: rawText,
      provider: "tencent",
      model: TENCENT_OCR_MODEL,
      durationMs
    };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const message = error instanceof Error ? error.message : String(error);
    console.error("[Tencent OCR] request error:", sanitizeLogText(message));

    return {
      success: false,
      extractedText: "",
      provider: "tencent",
      model: TENCENT_OCR_MODEL,
      durationMs,
      message: OCR_FAILURE_MESSAGE,
      errorType: classifyNetworkError(message)
    };
  }
}

function buildTencentHeaders(input: {
  secretId: string;
  secretKey: string;
  region: string;
  timestamp: number;
  payload: string;
}) {
  const algorithm = "TC3-HMAC-SHA256";
  const host = "ocr.tencentcloudapi.com";
  const contentType = "application/json; charset=utf-8";
  const date = new Date(input.timestamp * 1000).toISOString().slice(0, 10);

  const canonicalRequest = [
    "POST",
    "/",
    "",
    `content-type:${contentType}\nhost:${host}\nx-tc-action:${TENCENT_OCR_ACTION.toLowerCase()}\n`,
    "content-type;host;x-tc-action",
    sha256(input.payload)
  ].join("\n");

  const credentialScope = `${date}/${TENCENT_OCR_SERVICE}/tc3_request`;
  const stringToSign = [
    algorithm,
    String(input.timestamp),
    credentialScope,
    sha256(canonicalRequest)
  ].join("\n");

  const secretDate = hmacSha256(`TC3${input.secretKey}`, date);
  const secretService = hmacSha256(secretDate, TENCENT_OCR_SERVICE);
  const secretSigning = hmacSha256(secretService, "tc3_request");
  const signature = hmacSha256Hex(secretSigning, stringToSign);
  const authorization = `${algorithm} Credential=${input.secretId}/${credentialScope}, SignedHeaders=content-type;host;x-tc-action, Signature=${signature}`;

  return {
    Authorization: authorization,
    "Content-Type": contentType,
    Host: host,
    "X-TC-Action": TENCENT_OCR_ACTION,
    "X-TC-Version": TENCENT_OCR_VERSION,
    "X-TC-Region": input.region,
    "X-TC-Timestamp": String(input.timestamp)
  };
}

function stripDataUrlPrefix(imageDataUrl: string) {
  return imageDataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
}

function sha256(text: string) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function hmacSha256(key: string | Buffer, text: string) {
  return createHmac("sha256", key).update(text, "utf8").digest();
}

function hmacSha256Hex(key: string | Buffer, text: string) {
  return createHmac("sha256", key).update(text, "utf8").digest("hex");
}

function classifyTencentHttpError(status: number) {
  if (status === 401 || status === 403) return "auth_error";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "upstream_status_error";
  return "upstream_status_error";
}

function classifyTencentApiError(code: string) {
  if (/Auth|Unauthorized|AuthFailure/i.test(code)) return "auth_error";
  if (/LimitExceeded|RequestLimitExceeded|Throttling/i.test(code)) return "rate_limited";
  if (/InvalidParameter|FailedOperation|ResourceUnavailable/i.test(code)) return "upstream_status_error";
  return "upstream_status_error";
}

function classifyNetworkError(message: string) {
  if (/timeout|aborted/i.test(message)) return "timeout_error";
  if (/fetch failed|network|dns|tls|certificate|connection|econn|enotfound|etimedout/i.test(message)) return "network_fetch_failed";
  return "unknown_error";
}

function safeJsonParse<T>(text: string) {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function sanitizeLogText(text: string) {
  return text
    .replace(/AKID[A-Za-z0-9_-]+/g, "AKID***")
    .replace(/SecretId[A-Za-z0-9_:=, /-]+/gi, "SecretId***")
    .replace(/Authorization[A-Za-z0-9_:=, /-]+/gi, "Authorization***");
}
