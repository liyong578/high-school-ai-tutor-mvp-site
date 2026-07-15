export const AUTH_COOKIE_NAME = "lianhui_access_token_v2";
export const PREVIOUS_AUTH_COOKIE_NAME = "lianhui_access_token";
export const LEGACY_AUTH_COOKIE_NAME = "lh_access_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export const PROTECTED_PAGE_PATHS = ["/analysis", "/physics", "/chemistry", "/report"];
export const PROTECTED_API_PREFIXES = ["/api/ocr", "/api/diagnose", "/api/practice/check", "/api/practice/generate"];
