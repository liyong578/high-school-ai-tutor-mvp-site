# 不依赖本地 Node 的部署步骤

这个项目不需要你在本地运行 `npm install`。Vercel 会在云端自动安装依赖、构建并部署。

## Vercel 部署

1. 打开 Vercel。
2. 点击 **Add New → Project**。
3. 选择 GitHub 仓库 `liyong578/high-school-ai-tutor-mvp-site`。
4. Framework Preset 保持 **Next.js**。
5. Build Command 使用默认值或保持 `npm run build`。
6. Install Command 使用默认值或保持 `npm install`。
7. 添加环境变量。
8. 点击 **Deploy**。

## 演示模式

```txt
AI_PROVIDER=mock
```

## BestOpenAPI 文字诊断

文字错题诊断走 `/api/diagnose`，模型由 `BESTOPENAPI_MODEL` 控制。

```txt
AI_PROVIDER=bestopenapi
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=https://newapi.dkyx.cc/v1
BESTOPENAPI_MODEL=支持 /v1/chat/completions 的模型名
```

## BestOpenAPI 视觉大模型拍照识题

图片识别走 `/api/ocr`，不会直接开始诊断。流程是：上传图片 → 视觉模型识别题干、选项、公式、图示说明 → 自动填入可编辑文本框 → 学生确认后再开始错题诊断。

图片只在本次请求中转成 base64 data URL，不保存到公开目录，也不会写入 GitHub。

需要在 Vercel Environment Variables 中添加：

```txt
OCR_PROVIDER=bestopenapi
BESTOPENAPI_VISION_MODEL=gpt-4o-mini
```

继续复用文字诊断里的：

```txt
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=https://newapi.dkyx.cc/v1
```

说明：

- `BESTOPENAPI_MODEL` 控制文字诊断模型。
- `BESTOPENAPI_VISION_MODEL` 控制图片识别模型。
- `BESTOPENAPI_VISION_MODEL` 必须是怪兽 API 中支持图片输入、并兼容 OpenAI `image_url` 消息格式的视觉或多模态模型。
- 如果未配置 `OCR_PROVIDER` 或 `BESTOPENAPI_VISION_MODEL`，图片识别会提示手动输入，不影响文字诊断功能。
- 图片大小限制为 5MB 以内，超过会提示压缩后再上传。

## 其他模型配置

```txt
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=你的 DeepSeek API Key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat

AI_PROVIDER=kimi
KIMI_API_KEY=你的 Moonshot API Key
KIMI_BASE_URL=https://api.moonshot.cn/v1
KIMI_MODEL=moonshot-v1-8k

AI_PROVIDER=openai
OPENAI_API_KEY=你的 OpenAI API Key
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4.1-mini
```

## 预留模型环境变量

```txt
AI_PROVIDER=qwen
QWEN_API_KEY=
QWEN_BASE_URL=
QWEN_MODEL=

AI_PROVIDER=doubao
DOUBAO_API_KEY=
DOUBAO_BASE_URL=
DOUBAO_MODEL=

AI_PROVIDER=zhipu
ZHIPU_API_KEY=
ZHIPU_BASE_URL=
ZHIPU_MODEL=

AI_PROVIDER=hunyuan
HUNYUAN_API_KEY=
HUNYUAN_BASE_URL=
HUNYUAN_MODEL=

AI_PROVIDER=claude
ANTHROPIC_API_KEY=

AI_PROVIDER=gemini
GEMINI_API_KEY=
```

## 模型支持状态

- Mock：已支持，不需要 API Key
- DeepSeek：已支持真实 API
- Kimi / Moonshot：已支持真实 API，缺 Key 自动 fallback 到 Mock
- OpenAI：已支持真实 API
- BestOpenAPI：已支持 OpenAI-compatible 文字诊断和视觉大模型拍照识题
- 通义千问：预留 provider，尚未接入真实调用
- 豆包：预留 provider，尚未接入真实调用
- 智谱：预留 provider，尚未接入真实调用
- 腾讯混元：预留 provider，尚未接入真实调用
- Claude：预留 provider，尚未接入真实调用
- Gemini：预留 provider，尚未接入真实调用

## 安全说明

API Key 只放在 Vercel 后端环境变量里，不要写入前端代码，不要提交 `.env` 或 `.env.local`。图片不会永久保存，也不会上传到公开目录。
