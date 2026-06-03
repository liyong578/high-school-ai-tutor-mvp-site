# 练会 MVP 内测鉴权说明

当前阶段使用最小可用鉴权：手机号 + 学生姓名 + 年级 + 体验码。

## 访问规则

- 产品介绍页不需要登录。
- AI 诊断应用页会被保护：`/analysis`、`/physics`、`/chemistry`、`/report`。
- 核心 API 会被保护：`/api/ocr`、`/api/diagnose`、`/api/practice/check`。
- 未验证用户会跳转到 `/access`。

## 体验码字段

每个体验码包含：

```json
{
  "code": "LH2026",
  "max_uses": 100,
  "used_count": 0,
  "per_phone_limit": 3,
  "expires_at": "2026-12-31T23:59:59+08:00",
  "organization_name": "练会内测"
}
```

字段含义：

- `code`：体验码。
- `max_uses`：该体验码总可用次数。
- `used_count`：已使用次数。
- `per_phone_limit`：单个手机号最多可生成几次诊断报告。
- `expires_at`：过期时间。
- `organization_name`：机构或内测来源名称。

## Vercel 环境变量

```txt
AUTH_SECRET=一段足够长的随机字符串
EXPERIENCE_CODES_JSON=[{"code":"LH2026","max_uses":100,"used_count":0,"per_phone_limit":3,"expires_at":"2026-12-31T23:59:59+08:00","organization_name":"练会内测"}]
```

生产环境建议配置 Vercel KV 或 Upstash Redis REST：

```txt
KV_REST_API_URL=
KV_REST_API_TOKEN=
```

或者：

```txt
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

如果没有配置 KV，系统会使用内存 fallback。内存 fallback 只适合临时演示，不适合正式内测，因为 Serverless 实例重启后计数可能丢失。

## 扣次数规则

- 图片识题 `/api/ocr` 只要求登录，不扣次数。
- 诊断报告 `/api/diagnose` 会先检查体验码和手机号剩余次数。
- AI 成功生成诊断报告后，系统扣减一次。
- 同时保存一条诊断报告记录，包含手机号、学生姓名、年级、体验码、机构名、题目和报告内容。

## 安全说明

- 模型 API Key 仍然只放在服务端环境变量中。
- 前端不会拿到 BestOpenAPI / DeepSeek / Gemini 等模型 Key。
- 登录 cookie 使用 `AUTH_SECRET` 签名，并设置为 HttpOnly。
