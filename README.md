# 高二物化错题陪练 MVP

面向中文区高二学生的 H5 / 网站 MVP。它不是搜题工具，而是围绕错题诊断、概念理解、解题路径、同类训练和家长一句话报告的 AI 陪练原型。

## 已实现功能

- 首页：物理错题陪练、化学错题陪练两个入口
- 题目分析页：科目选择、文字题目输入、学生当时做法、卡住点输入、开始错题诊断
- 图片提交 MVP：支持上传题目图片、手机拍照或相册选择、图片预览、识别成可编辑文本后再诊断
- 错题诊断报告页：本题考什么、你为什么会错、概念怎么理解、正确解题路径、同类题训练、家长一句话报告
- Mock 模式：没有 API Key 也能生成示例错题诊断报告
- DeepSeek、Kimi / Moonshot、OpenAI、BestOpenAPI：具备真实 API 接入结构
- 通义千问、豆包、智谱、腾讯混元、Claude、Gemini：已创建 provider，暂为预留接口
- 后端 API：`POST /api/diagnose`、`POST /api/ocr`
- 多智能体 prompts：物理和化学分别维护

## 图片识别当前状态

第一版不会直接诊断图片，必须先把图片识别成可编辑文本。学生检查文字无误后，再点击“开始错题诊断”。

默认不配置视觉模型时，网站会支持图片上传和预览，并返回提示：

```txt
图片识别接口待接入，请先手动输入题目文字。
```

如果怪兽 API / BestOpenAPI 中有支持图片输入的视觉或多模态模型，可以在 Vercel 中配置：

```txt
OCR_PROVIDER=bestopenapi
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=https://newapi.dkyx.cc/v1
BESTOPENAPI_VISION_MODEL=支持图片输入的模型名
```

图片不会永久公开保存，`/api/ocr` 只在本次请求中读取图片并转发给识别模型。

## AI_PROVIDER 支持值

```txt
mock
deepseek
kimi
openai
bestopenapi
qwen
doubao
zhipu
hunyuan
claude
gemini
```

## Mock

```txt
AI_PROVIDER=mock
```

## DeepSeek

```txt
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=你的 DeepSeek API Key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

## Kimi / Moonshot

没有 `KIMI_API_KEY` 时会自动 fallback 到 Mock。

```txt
AI_PROVIDER=kimi
KIMI_API_KEY=你的 Moonshot API Key
KIMI_BASE_URL=https://api.moonshot.cn/v1
KIMI_MODEL=moonshot-v1-8k
```

## OpenAI

模型名不写死，后续可以配置 GPT-5.5 或其他 OpenAI 模型。

```txt
AI_PROVIDER=openai
OPENAI_API_KEY=你的 OpenAI API Key
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4.1-mini
```

## BestOpenAPI

```txt
AI_PROVIDER=bestopenapi
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=服务商提供的完整 Base URL
BESTOPENAPI_MODEL=支持 /v1/chat/completions 的模型名
```

## 预留 Provider

这些 provider 文件已创建，当前会返回“该模型接口已预留，尚未接入真实 API。”类提示。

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

API Key 只放在 `.env.local` 或 Vercel 环境变量中，不会暴露到前端。

## 不需要本地 Node

如果电脑没有 Node 环境，可以直接把项目推送到 GitHub，再交给 Vercel 云端自动安装依赖、构建和部署。

## 部署到 Vercel

1. 将项目推送到 GitHub
2. 在 Vercel 新建项目并导入仓库
3. Framework Preset 选择 Next.js
4. 配置所需环境变量
5. 点击 Deploy 或重新部署

## 目录说明

```txt
app/                  页面和 API
components/           前端组件
lib/                  报告类型、Mock 数据、多智能体编排、模型适配层
prompts/              物理 / 化学多智能体提示词
```
