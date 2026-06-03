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

```txt
AUTH_SECRET=一段足够长的随机字符串
SUPABASE_URL=https://你的项目.supabase.co
SUPABASE_SERVICE_ROLE_KEY=你的 Supabase service_role key
```

注意：`SUPABASE_SERVICE_ROLE_KEY` 权限很高，只能放在 Vercel 服务端环境变量里，不能写进前端代码，也不要提交到 GitHub。

旧方案中的 `EXPERIENCE_CODES_JSON`、`KV_REST_API_URL`、`KV_REST_API_TOKEN` 不再用于体验码鉴权。

## 验证和扣次规则

用户访问 `/access`，填写手机号、学生姓名、年级和体验码。提交后服务端会按顺序执行：

1. 根据 `code` 查询 `experience_codes`。
2. 不存在时提示：`体验码不存在`。
3. `is_active=false` 时提示：`体验码已停用`。
4. `expires_at` 已过期时提示：`体验码已过期`。
5. `used_count >= max_uses` 时提示：`体验码次数已用完`。
6. 查询 `access_logs` 中该手机号使用该 `code` 的次数。
7. 达到 `per_phone_limit` 时提示：`该手机号体验次数已用完`。
8. 验证通过后，服务端写入 `access_logs`，把 `experience_codes.used_count` 加 1，创建 HttpOnly 登录 cookie，并跳转到 `/analysis`。

因此，当前规则是：通过体验码验证并进入应用时扣一次体验次数，不等到诊断报告生成后再扣。图片识题和错题诊断 API 只检查登录态，不会再次扣次。

## 如何给用户权限

在 Supabase 的 `experience_codes` 表里新增一行即可：

- `code`：体验码，例如 `LH2026`。
- `organization_name`：机构或内测来源，例如 `练会内测`。
- `max_uses`：这个体验码总共允许多少次验证进入应用。
- `used_count`：已使用总次数，通常新码填 `0`。
- `per_phone_limit`：同一个手机号最多允许用这个体验码进入几次。
- `expires_at`：过期时间，可以留空表示不过期。
- `is_active`：是否启用。设为 `false` 就会停用该体验码。

## 安全说明

- `SUPABASE_SERVICE_ROLE_KEY` 只放在服务端环境变量，不暴露到前端。
- 前端不能直接修改 `used_count`。
- 验证体验码、写入 `access_logs`、更新 `used_count` 都在服务端 API 完成。
- `/analysis` 页面和核心 API 都会检查登录态，没有授权会跳回 `/access`。
- Supabase 未配置时，验证接口会返回明确提示，不会白屏。
- 模型 API Key 仍然只放在服务端环境变量中，前端不会拿到 BestOpenAPI / DeepSeek / Gemini / Supabase service role key。
- 登录 cookie 使用 `AUTH_SECRET` 签名，并设置为 HttpOnly。
