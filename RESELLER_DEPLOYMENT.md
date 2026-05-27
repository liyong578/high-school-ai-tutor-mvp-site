# 机构独立部署说明

这份说明用于把“高二物化错题陪练”复制成某个教培机构、老师个人品牌或家长群的独立版本。当前推荐方式是：每个机构一个独立 Vercel 项目，通过环境变量更换品牌、模型和联系方式。

## 必填品牌配置

```txt
APP_NAME=某某物化错题陪练
APP_SUBTITLE=不是搜答案，而是陪你把错题真正练会。
APP_DESCRIPTION=面向高二学生，专注物理和化学错题诊断、概念讲解和同类题训练。
BRAND_LOGO_URL=https://example.com/logo.png
BRAND_COLOR=#101828
CONTACT_WECHAT=机构微信号
CONTACT_PHONE=机构联系电话
```

说明：

- `APP_NAME` 会显示在首页主标题、顶部导航和网页标题中。
- `APP_SUBTITLE` 会显示在首页主副标题位置。
- `APP_DESCRIPTION` 会显示在首页说明和网页描述中。
- `BRAND_LOGO_URL` 建议使用可公网访问的图片地址。
- `BRAND_COLOR` 建议填写十六进制颜色，例如 `#0f766e`。
- `CONTACT_WECHAT`、`CONTACT_PHONE` 可留空，留空时首页不显示联系方式卡片。

## 文字诊断模型配置

使用 BestOpenAPI / 怪兽 API 时：

```txt
AI_PROVIDER=bestopenapi
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=https://newapi.dkyx.cc/v1
BESTOPENAPI_MODEL=deepseek-v3.2
```

也可以切换到已有 provider：

```txt
AI_PROVIDER=mock
AI_PROVIDER=deepseek
AI_PROVIDER=kimi
AI_PROVIDER=openai
```

对应 API Key 和模型名请参考 `.env.example`。

## 图片 OCR 配置

如果机构版本要支持上传题目图片并识别成文字，需要配置：

```txt
OCR_PROVIDER=bestopenapi
BESTOPENAPI_VISION_MODEL=支持图片输入的模型名
```

同时复用：

```txt
BESTOPENAPI_API_KEY=你的 BestOpenAPI API Key
BESTOPENAPI_BASE_URL=https://newapi.dkyx.cc/v1
```

注意：`BESTOPENAPI_VISION_MODEL` 必须是服务商后台中支持图片输入的视觉或多模态模型。没有配置时，上传图片预览仍可用，但系统会提示学生先手动输入题目文字。

## 内部模型评测页

如需给机构内部测试不同模型质量，可配置：

```txt
MODEL_TEST_PASSWORD=内部测试密码
```

访问：

```txt
/admin/model-test
```

评测结果第一版不入库，只在当前页面展示，可复制 Markdown 或 JSON。

## Vercel 部署步骤

1. 为机构复制一份 GitHub 仓库，或在 Vercel 中基于同一仓库创建一个新项目。
2. 在 Vercel 项目中进入 Settings → Environment Variables。
3. 填写品牌配置、模型配置和 OCR 配置。
4. 点击 Redeploy，让 Vercel 使用新环境变量重新构建。
5. 打开首页，确认标题、Logo、颜色和联系方式正确。
6. 用一道物理或化学错题测试文字诊断。
7. 如果配置了视觉模型，再上传一张题目图片测试 OCR。

## 不要配置在前端的内容

- 不要把任何 API Key 写到页面、README 示例真实值或前端代码中。
- 不要把 `.env`、`.env.local` 上传到 GitHub。
- 不要把学生上传的题目图片保存到公开目录。

## 当前独立部署边界

当前版本适合“一个机构一个独立站点”。如果未来要一个站点服务多个机构，需要参考 `MULTI_TENANT_PLAN.md` 增加机构表、账号体系、额度控制和使用记录隔离。
