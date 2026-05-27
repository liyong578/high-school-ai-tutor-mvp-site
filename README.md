# 高二物化错题陪练 MVP

面向中文区高二学生的 H5 / 网站 MVP。它不是搜题工具，而是围绕错题诊断、概念理解、解题路径、同类训练和家长一句话报告的 AI 陪练原型。

## 已实现功能

- 首页：物理错题陪练、化学错题陪练两个入口
- 题目分析页：科目选择、手动输入错题、拍照识题、学生当时做法、卡住点输入、开始错题诊断
- 视觉大模型拍照识题：支持上传 jpg / jpeg / png / webp，调用 BestOpenAPI 视觉模型识别题干、选项、公式、单位和图示说明，填入可编辑文本框后再诊断
- 错题诊断报告页：本题考什么、你为什么会错、概念怎么理解、正确解题路径、同类题训练、家长一句话报告
- 内部模型评测页：`/admin/model-test`，用于同题对比默认模型、DeepSeek、Kimi、OpenAI、BestOpenAPI、Mock 的讲解质量
- 品牌配置：支持通过环境变量更换系统名称、副标题、描述、Logo、品牌色和联系方式，方便机构独立部署
- Mock 模式：没有 API Key 也能生成示例错题诊断报告
- 多模型 provider：保留 BestOpenAPI、DeepSeek、Kimi / Moonshot、OpenAI、通义千问、豆包、智谱、腾讯混元、Claude、Gemini 等入口
- 后端 API：`POST /api/diagnose`、`POST /api/ocr`、`POST /api/model-test`
- 多智能体 prompts：物理和化学分别维护

## 品牌与机构定制

默认品牌是：

```txt
APP_NAME=高二物化错题陪练
APP_SUBTITLE=不是搜答案，而是陪你把错题真正练会。
```

给机构复制部署时，可在 Vercel 环境变量中配置：

```txt
APP_NAME=某某物化错题陪练
APP_SUBTITLE=不是搜答案，而是陪你把错题真正练会。
APP_DESCRIPTION=面向高二学生，专注物理和化学错题诊断、概念讲解和同类题训练。
BRAND_LOGO_URL=https://example.com/logo.png
BRAND_COLOR=#101828
CONTACT_WECHAT=机构微信号
CONTACT_PHONE=机构联系电话
```

这些配置会影响首页、顶部导航、页面标题、网页描述、品牌 Logo、主要按钮颜色和联系方式展示。更完整的机构部署说明见 `RESELLER_DEPLOYMENT.md`，未来多机构能力预留见 `MULTI_TENANT_PLAN.md`。

## 图片识别配置

图片识别已经升级为“视觉大模型拍照识题”。流程是：

```txt
学生上传题目图片
视觉模型识别题干、选项、公式、图示说明
识别结果自动填入可编辑文本框
学生检查或修改识别结果
学生点击“开始错题诊断”
继续走 /api/diagnose 生成错题报告
```

图片不会被直接诊断，必须先识别成可编辑文本。学生检查文字无误后，再点击“开始错题诊断”。

`/api/ocr` 支持：

- 图片格式：jpg / jpeg / png / webp
- 图片大小：5MB 以内，超过会提示“图片过大，请压缩后再上传。”
- 图片处理：只在本次请求中转成 base64 data URL，不保存到公开目录，不写入 GitHub
- 返回字段：`success`、`extractedText`、`subjectGuess`、`provider`、`model`

在 Vercel Environment Variables 中配置：

```txt
OCR_PROVIDER=bestopenapi
BESTOPENAPI_VISION_MODEL=gpt-4o-mini
```

同时复用原来的 BestOpenAPI 配置：

```txt
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=https://newapi.dkyx.cc/v1
```

说明：

- 文字诊断模型由 `BESTOPENAPI_MODEL` 控制。
- 图片识别模型由 `BESTOPENAPI_VISION_MODEL` 控制。
- `BESTOPENAPI_VISION_MODEL` 必须是怪兽 API 中支持图片输入、并兼容 OpenAI `image_url` 消息格式的视觉或多模态模型。
- 如果未配置 `OCR_PROVIDER` 或 `BESTOPENAPI_VISION_MODEL`，图片识别会提示手动输入，不影响文字诊断功能。
- API Key 只放在 Vercel 后端环境变量中，不暴露到前端。

## 内部模型评测页面

页面地址：

```txt
/admin/model-test
```

访问前需要在 Vercel 配置：

```txt
MODEL_TEST_PASSWORD=你的内部测试密码
```

如果未配置 `MODEL_TEST_PASSWORD`，页面会提示需要先配置环境变量。第一版不会把评测结果保存到数据库，只在当前页面展示和导出。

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

## BestOpenAPI 文字诊断

```txt
AI_PROVIDER=bestopenapi
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=服务商提供的完整 Base URL
BESTOPENAPI_MODEL=支持 /v1/chat/completions 的模型名
```

## Mock

```txt
AI_PROVIDER=mock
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
components/           前端组件，包括品牌顶部导航
lib/                  报告类型、Mock 数据、多智能体编排、品牌配置、模型适配层
prompts/              物理 / 化学多智能体提示词
MULTI_TENANT_PLAN.md  未来多机构 SaaS 能力预留
RESELLER_DEPLOYMENT.md 机构独立部署说明
```
