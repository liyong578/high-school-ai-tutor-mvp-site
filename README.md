# 高二物化错题陪练 MVP

面向中文区高二学生的 H5 / 网站 MVP。它不是搜题工具，而是围绕错题诊断、概念理解、解题路径、同类训练和家长一句话报告的 AI 陪练原型。

## 已实现功能

- 首页：物理错题陪练、化学错题陪练两个入口
- 题目分析页：科目选择、文字题目输入、学生当时做法、卡住点输入、开始错题诊断
- 图片题目识别：支持上传 jpg / jpeg / png / webp，调用 BestOpenAPI 视觉模型识别成可编辑文本后再诊断
- 错题诊断报告页：本题考什么、你为什么会错、概念怎么理解、正确解题路径、同类题训练、家长一句话报告
- 内部模型评测页：`/admin/model-test`，用于同题对比默认模型、DeepSeek、Kimi、OpenAI、BestOpenAPI、Mock 的讲解质量
- Mock 模式：没有 API Key 也能生成示例错题诊断报告
- DeepSeek、Kimi / Moonshot、OpenAI、BestOpenAPI：具备真实 API 接入结构
- 通义千问、豆包、智谱、腾讯混元、Claude、Gemini：已创建 provider，暂为预留接口
- 后端 API：`POST /api/diagnose`、`POST /api/ocr`、`POST /api/model-test`
- 多智能体 prompts：物理和化学分别维护

## 内部模型评测页面

页面地址：

```txt
/admin/model-test
```

访问前需要在 Vercel 配置：

```txt
MODEL_TEST_PASSWORD=你的内部测试密码
```

如果未配置 `MODEL_TEST_PASSWORD`，页面会提示需要先配置环境变量。

该页面用于内部测试，不面向学生。它支持：

- 输入同一道物理/化学错题
- 选择当前默认模型、DeepSeek、Kimi、OpenAI、BestOpenAPI、Mock
- 同时请求多个模型并展示错题诊断报告
- 人工标记：好，可以用 / 一般，需要改 / 有明显错误
- 添加备注
- 复制为 Markdown 或查看 JSON

第一版不会把评测结果保存到数据库，只在当前页面展示和导出。

## 图片识别配置

图片不会被直接诊断，必须先识别成可编辑文本。学生检查文字无误后，再点击“开始错题诊断”。

`/api/ocr` 支持：

- 图片格式：jpg / jpeg / png / webp
- 图片大小：5MB 以内
- 图片处理：只在本次请求中转成 base64 data URL，不保存到公开目录，不写入 GitHub

在 Vercel 中配置：

```txt
OCR_PROVIDER=bestopenapi
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=https://newapi.dkyx.cc/v1
BESTOPENAPI_VISION_MODEL=支持图片输入的模型名
```

`BESTOPENAPI_VISION_MODEL` 必须是怪兽 API 中支持图片输入、并兼容 OpenAI `image_url` 消息格式的视觉或多模态模型。

未配置视觉模型时，网站不会崩溃，会返回：

```txt
图片识别接口待接入，请先手动输入题目文字。
```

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

## BestOpenAPI 文字诊断

```txt
AI_PROVIDER=bestopenapi
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=服务商提供的完整 Base URL
BESTOPENAPI_MODEL=支持 /v1/chat/completions 的模型名
```

## 其他模型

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
