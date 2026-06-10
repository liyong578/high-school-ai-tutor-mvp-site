# 版本记录

## 记录规则

每次重要产品或技术变更后，在这里记录：

- 日期
- 变更类型
- 变更内容
- 影响范围
- 相关 commit

## 2026-06 企业级诊断高可用架构

变更类型：稳定性优化 / 线路容灾 / 模型容灾

变更内容：诊断链路升级为主线路/主模型 + 备用线路/备用模型架构。新增 `DIAG_PRIMARY_BASE_URL`、`DIAG_PRIMARY_API_KEY`、`DIAG_PRIMARY_MODEL` 和 `DIAG_SECONDARY_BASE_URL`、`DIAG_SECONDARY_API_KEY`、`DIAG_SECONDARY_MODEL`，同时继续兼容 `BESTOPENAPI_*` 和 `DIAGNOSIS_FALLBACK_*`。当主线路出现 502、503、504、超时、网络失败、连接重置、上游不可用或 `system disk overloaded` 时，系统自动尝试备用诊断线路。

新增熔断机制：主线路连续失败后，未来几分钟内直接跳过主线路并优先使用备用线路；熔断结束后自动恢复检测主线路。

新增健康检查能力：`/admin/health-check` 展示当前主模型、备用模型、主线路、备用线路、最近是否发生切换、最近切换原因、最近成功率和失败率。学生端不展示模型、线路、状态码、API 或上游错误。

影响范围：BestOpenAPI 诊断 provider、内部健康检查接口、内部健康检查页面、环境变量示例和项目文档。未修改腾讯 OCR、图片上传、登录鉴权、Supabase 次数统计、报告结构、同类题按需生成、公式渲染和首页流程。

相关 commit：add diagnosis circuit breaker and secondary route

## 2026-06 诊断模型备用通道

变更类型：稳定性优化 / 模型通道容灾

变更内容：新增诊断模型备用通道配置，支持 `DIAGNOSIS_FALLBACK_MODEL`、`DIAGNOSIS_FALLBACK_BASE_URL`、`DIAGNOSIS_FALLBACK_API_KEY`。当主诊断模型或主 Base URL 返回 502/503/504、超时或网络失败时，系统会自动尝试备用诊断模型。备用 Base URL 和备用 API Key 未配置时分别复用 BestOpenAPI 主配置。

切换规则：仅对上游过载、网关错误、超时和网络失败切换；400、401/403、404 和 JSON 解析失败不切换。

影响范围：主错题诊断 `/api/diagnose` 和 BestOpenAPI provider。学生端不展示模型、通道、状态码或上游错误，只显示正常报告或“AI 服务繁忙，请稍后重试。”

相关 commit：add diagnosis fallback model on upstream overload

## 2026-06 高中年级策略适配

变更类型：产品范围扩展 / Prompt 策略适配

变更内容：练会物化从原先主要面向高二物化，扩展为高中物理化学 AI 错因陪练系统。前端新增“当前年级”选择，支持高一、高二、高三，默认高二。`/api/diagnose` 接收 `grade`，诊断 prompt 按年级调整讲解深度、错因判断口径、家长摘要侧重点；`/api/practice/generate` 接收 `grade`，按年级调整同类题训练难度和出题方向。报告页“本题考什么”展示年级，旧报告缺少年级时默认高二。

年级策略：高一侧重基础概念建立；高二侧重章节攻坚和错因修正；高三侧重高考复习、综合判断、选项排除和易错陷阱。

影响范围：输入页、诊断接口、诊断 prompt、同类题生成接口、报告页、类型定义和项目文档。未拆分多个产品，未引入教材版本、学校进度或复杂课程体系。

相关 commit：add grade strategy for high school physics chemistry

## 2026-06 诊断报告与同类题训练拆分

变更类型：性能优化 / 产品流程优化

变更内容：将错题诊断报告和三道同类题训练拆成两个阶段。`/api/diagnose` 只生成诊断报告、选择题答案、错因分析、概念讲解、解题路径和家长摘要，不再同步生成 `practiceQuestions`，并记录 `diagnoseModelCallMs`、`diagnoseTotalMs`、`outputLength`、`practiceQuestionsGenerated=false`。新增 `/api/practice/generate`，用户在报告页点击“开始针对练习”后，才按需生成基础巩固题、同难度变式题、易错陷阱题。前端使用 sessionStorage 缓存同一份报告的三道题，避免重复生成。

影响范围：主诊断速度、报告页同类题模块、练习题生成 API。保留图片识题、选择题答案、错因诊断报告、家长摘要、模型评测页、健康检查页和 Mock fallback。

相关 commit：defer practice generation after diagnosis report

## 2026-06 AI API 网络稳定性优化

变更类型：稳定性 / 运维诊断

变更内容：新增 `lib/utils/fetchWithRetry.ts` 通用请求工具，支持超时控制、默认 2 次自动重试、800ms/1500ms 退避等待，并区分 `network_fetch_failed`、`timeout_error`、`upstream_status_error`、`auth_error` 等错误类型。`/api/ocr` 图片识题和 BestOpenAPI 主诊断调用均接入自动重试。`/admin/health-check` 继续用于排查 Vercel 后端到 AI API 的环境变量、文字模型、视觉模型和图片输入兼容性。

影响范围：OCR、主错题诊断、内部健康检查页。保留现有图片上传、报告、同类题陪练、模型评测页和 Mock fallback。

说明：当前 Vercel Serverless 到部分 AI API 域名可能出现 `fetch failed` 网络波动，可能与跨境网络、DNS/TLS、服务商限制或 Vercel 出口网络有关；自动重试可缓解短暂波动，但若长期失败，仍建议评估国内服务器或备用 API 通道。

相关 commit：add retry and health check for ai api stability

## 2026-06 内部 AI 接口健康检查

变更类型：内部运维工具

变更内容：新增 `/admin/health-check` 页面和 `/api/health/ai` 接口，用于检查 Vercel 后端到 BestOpenAPI / 怪兽API 的环境变量、Base URL、文字模型连通性、视觉模型连通性和 base64 image_url 图片输入兼容性。新增 `fetchWithRetry` 工具，用于健康检查中的超时与重试。

影响范围：内部管理页面和健康检查 API，不影响学生端错题诊断、图片识题主流程和模型评测页。

相关 commit：add ai health check diagnostics page

## 2026-05 初始 MVP

变更类型：项目创建

变更内容：创建 Next.js MVP，包含首页、物理/化学入口、题目分析页、报告页、prompts 文件夹、Mock 模式、README 和部署文档。

影响范围：项目基础框架。

## 2026-05 多模型 provider 架构

变更类型：模型架构

变更内容：新增多模型 provider 层，支持 Mock、DeepSeek、Kimi、OpenAI、BestOpenAPI，并预留 Qwen、Doubao、Zhipu、Hunyuan、Claude、Gemini 等接口。

影响范围：后端模型调用。

## 2026-05 BestOpenAPI / 怪兽API 接入

变更类型：真实 API 接入

变更内容：新增 BestOpenAPI provider，支持 OpenAI-compatible Chat Completions。

影响范围：主诊断模型通道。

## 2026-05 产品定位调整

变更类型：产品定位

变更内容：从“高中物化 AI 学习陪练系统”调整为“高二物化错题陪练”，强调错因诊断、概念理解、同类题训练和家长摘要。后续在 2026-06 扩展为高中物化错题陪练，但仍保持统一练会物化品牌。

影响范围：首页文案、报告结构、Mock 数据、prompt。

## 2026-05 图片识题 MVP

变更类型：图片识别

变更内容：新增上传题目图片、图片预览、`/api/ocr` 接口，先识别成可编辑文本，再由学生确认后诊断。

影响范围：输入页和 OCR API。

## 2026-05 Gemini 视觉识题跑通

变更类型：视觉模型接入

变更内容：通过 BestOpenAPI 接入 Gemini 视觉模型，用于图片题目识别。

影响范围：`/api/ocr` 和 image-to-text provider。

## 2026-05 选择题答案模块

变更类型：报告增强

变更内容：新增 `choiceAnswer` 字段，选择题报告显示正确选项、选项解析和易错提醒。

影响范围：prompt、报告页、Mock 数据。

## 2026-05 同类题陪练升级

变更类型：训练模块升级

变更内容：将三道同类题升级为基础巩固题、同难度变式题、易错陷阱题，并新增互动答题 UI 和 `/api/practice/check`。

影响范围：报告页、类型定义、Mock 数据、prompt、API。

## 2026-05 拍照识题等待体验优化

变更类型：体验优化

变更内容：隐藏技术压缩文案，新增分阶段等待体验，前端压缩更积极，OCR 请求更紧凑。

影响范围：输入页和 image-to-text provider。

## 2026-05 练会品牌 UI 升级

变更类型：品牌 / UI

变更内容：主品牌升级为“练会”，当前页面名“练会物化”，新增侧边栏、顶部栏、Hero 卡、上传卡、报告卡、针对练习卡、家长摘要卡和学习工具箱。

影响范围：首页、输入页、报告页、全局 CSS、品牌组件。

## 2026-05 项目管理文档体系

变更类型：项目文档

变更内容：新增 `/project-docs` 文档体系，用于长期维护项目上下文、功能清单、决策、版本记录、提示词和路线图。

影响范围：文档，不影响功能代码。
