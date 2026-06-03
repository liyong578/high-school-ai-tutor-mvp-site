# 练会 MVP 内测鉴权说明

当前阶段使用最小可用鉴权：手机号 + 学生姓名 + 年级 + 体验码。

体验码已经从 Vercel 环境变量方案升级为 Supabase 数据库方案。以后你可以直接在 Supabase 后台表格里新增、修改、停用体验码，不需要每次改 Vercel 环境变量或重新部署。

## 访问规则

- 产品介绍页不需要登录。
- AI 诊断应用页会被保护：`/analysis`、`/physics`、`/chemistry`、`/report`。
- 核心 API 会被保护：`/api/ocr`、`/api/diagnose`、`/api/practice/check`。
- 未验证用户会跳转到 `/access`。

## Supabase 表结构

在 Supabase SQL Editor 执行以下 SQL：

```sql
create table if not exists experience_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  organization_name text,
  max_uses integer not null default 100,
  used_count integer not null default 0,
  per_phone_limit integer not null default 1,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists access_logs (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  student_name text,
  grade text,
  code text not null,
  organization_name text,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

insert into experience_codes (
  code,
  organization_name,
  max_uses,
  used_count,
  per_phone_limit,
  expires_at,
  is_active
)
values (
  'LH2026',
  '练会内测',
  100,
  0,
  20,
  '2026-12-31T23:59:59+08:00',
  true
)
on conflict (code) do nothing;
```

## Vercel 环境变量

只需要保留服务端鉴权配置：

```txt
AUTH_SECRET=一段足够长的随机字符串
SUPABASE_URL=https://你的项目.supabase.co
SUPABASE_SERVICE_ROLE_KEY=你的 Supabase service_role key
```

注意：`SUPABASE_SERVICE_ROLE_KEY` 权限很高，只能放在 Vercel 服务端环境变量里，不能写进前端代码，也不要提交到 GitHub。

旧方案中的 `EXPERIENCE_CODES_JSON`、`KV_REST_API_URL`、`KV_REST_API_TOKEN` 不再用于体验码鉴权。

## 如何给用户权限

在 Supabase 的 `experience_codes` 表里新增一行即可：

- `code`：体验码，例如 `LH2026`。
- `organization_name`：机构或内测来源，例如 `练会内测`。
- `max_uses`：这个体验码总共能生成多少次诊断报告。
- `used_count`：已用总次数，通常新码填 `0`。
- `per_phone_limit`：同一个手机号最多能生成多少次报告。
- `expires_at`：过期时间，可以留空表示不过期。
- `is_active`：是否启用。设为 `false` 就会停用该体验码。

用户在 `/access` 输入手机号、学生姓名、年级和体验码。验证通过后，系统写入 HttpOnly 登录 cookie，然后才能使用上传图片和错题诊断。

## 扣次数规则

- 图片识题 `/api/ocr` 只要求通过鉴权，不扣次数。
- 错题诊断 `/api/diagnose` 会先检查体验码和手机号剩余次数。
- AI 成功生成诊断报告后，系统才扣一次。
- 扣次时会把 `experience_codes.used_count` 加 1。
- 同时会在 `access_logs` 写一条记录，包含手机号、学生姓名、年级、体验码、机构名和时间。

当前这版按你提供的两张表记录“成功诊断使用记录”。如果后续要保存完整报告 JSON，可以再新增 `diagnosis_reports` 表，把题目、科目和报告内容单独归档。

## 安全说明

- 模型 API Key 仍然只放在服务端环境变量中。
- 前端不会拿到 BestOpenAPI / DeepSeek / Gemini / Supabase service role key。
- 登录 cookie 使用 `AUTH_SECRET` 签名，并设置为 HttpOnly。
