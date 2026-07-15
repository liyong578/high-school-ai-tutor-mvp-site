# 练会项目工程经验沉淀：认证、部署与稳定性

本文档记录今天在《练会》项目中暴露出的通用问题和修复经验。后续维护本项目或开发其他项目时，应优先按本文档检查，避免重复出现“本地/线上不一致、登录反复失效、看起来回到旧版本、样式构建失败、页面与接口认证不一致”等问题。

## 1. 今天暴露出的典型问题

1. 页面能进入，但提交错题或提交诊断时又跳回验证码页。
2. 填验证码有时失败，有时等一会又能进入，表现不稳定。
3. 线上页面看起来像回到了旧版本，例如报告页缺少之前已经做过的语音播报。
4. Vercel 自动部署后，生产环境和预期代码状态不一致。
5. 中间修复认证时，middleware 在 Vercel Edge 环境报错，导致页面 500 或访问失败。
6. CSS Modules 中使用了未作用域化的 `table`、`th`、`td` 选择器，触发构建失败。
7. Supabase 网络或表结构不稳定时，登录主流程被阻断。
8. 体验码、cookie、接口校验之间存在状态不一致，导致用户感觉“网站不稳定”。

这些问题不是单点 bug，而是认证、部署、依赖容错和验证流程没有形成统一检查清单导致的系统性风险。

## 2. 根因总结

### 2.1 Middleware 和 API 认证规则不一致

错误模式：

- Middleware 只检查 cookie 是否存在。
- API 接口会严格校验 token 签名和过期时间。
- 结果是页面能打开，但调用 `/api/ocr`、`/api/diagnose` 等接口时被判定未登录，又回到验证码页。

正确模式：

- Middleware 可以做轻量路由保护，但不能和 API 的认证结论冲突。
- API 必须保留最终严格校验。
- 如果 token 格式、cookie 名、签名规则发生变化，要同步清理旧 cookie。

### 2.2 Vercel Edge Middleware 不能直接复用 Node-only 认证代码

错误模式：

- 在 `middleware.ts` 中直接 import 使用 Node `crypto` 的 `verifyAuthToken`。
- 本地或普通 Node API 里可用，但 Vercel Edge Runtime 不支持 Node-only 模块。
- 结果是 `MIDDLEWARE_INVOCATION_FAILED`。

正确模式：

- Middleware 只能使用 Edge-safe 代码。
- 不要在 Middleware 中引入 `crypto`、文件系统、Node-only SDK。
- 如果要在 Middleware 做轻量校验，只做 payload decode、过期时间检查、路由跳转。
- 严格签名校验留在 API Route 或 Node runtime 中完成。

### 2.3 旧 cookie 没有清理，导致假登录状态

错误模式：

- 改了 token 格式或 cookie 名，但用户浏览器还留着旧 cookie。
- Middleware 认为已登录，API 认为无效。
- 用户表现为“刚进去，提交又被踢回验证码”。

正确模式：

- 认证格式变化时，优先轮换 cookie 名，例如从旧名切换到新名。
- 登录成功或失败时，明确清理历史 cookie。
- 多个 `Set-Cookie` 要分别写入，不要合并成一个逗号拼接字符串。
- 前端遇到认证失效时，应清理本地状态并跳转登录页。

### 2.4 Supabase 依赖不能成为登录唯一阻塞点

错误模式：

- Supabase 短暂网络异常、表字段差异、日志表写入失败，都导致体验码验证失败。
- 用户看到的是“验证失败”，但根因可能是外部依赖暂时不可用。

正确模式：

- 核心体验码验证和可选日志写入要分层。
- `access_logs`、次数日志、统计写入失败不能阻断登录主流程。
- 如果业务允许，可以对固定测试码设置受限本地 fallback，例如只允许 `LH2026` 在 Supabase 不可达时临时通过。
- 学生端统一提示友好文案，不展示 Supabase、网络、503、接口等技术词。

### 2.5 线上自动部署容易造成“我没动，但线上变了”的误解

事实：

- 通过 Codex/GitHub 工具修改仓库文件，也会触发 Vercel 自动部署。
- 用户不需要手动登录 GitHub 或 Vercel，线上也会变化。
- 如果中间有一次提交构建成功但逻辑不完整，线上就会进入这个状态。

正确模式：

- 每次修改 GitHub 后，都要确认最新 commit SHA。
- 检查 Vercel Production 部署对应的 commit 是否就是预期 commit。
- 当用户说“像回到了之前版本”，先比对 GitHub main、Vercel production commit、浏览器缓存和 cookie 状态。

### 2.6 CSS Modules 必须使用局部作用域选择器

错误模式：

```css
table {
  width: 100%;
}

th,
td {
  padding: 12px;
}
```

在 Next.js CSS Modules 中，这类纯标签选择器可能触发构建错误。

正确模式：

```css
.tableWrap table {
  width: 100%;
}

.tableWrap th,
.tableWrap td {
  padding: 12px;
}
```

所有 CSS Module 选择器都应至少包含一个本地 class 或 id。

## 3. 后续开发必须避免的错误模式

1. 不要不读当前文件就用旧记忆覆盖代码。
2. 不要在 Middleware 里复用 Node-only helper。
3. 不要让页面认证和 API 认证使用两套互相矛盾的规则。
4. 不要只检查 cookie 是否存在就认为用户已登录。
5. 不要让日志写入、统计写入、可选表查询阻断核心登录流程。
6. 不要在学生端展示 `OCR`、`DeepSeek`、`fallback`、`API`、`503`、`Base URL`、模型、线路等技术词。
7. 不要在 CSS Modules 写未作用域化的全局标签选择器。
8. 不要认为“我没手动推 Vercel”就等于线上不会变。
9. 不要把测试白标页、机构 mock 页面和学生正式流程混在一起改。
10. 不要为一个局部问题重构 OCR、AI 诊断、Supabase、次数统计等主链路。

## 4. 正确开发模式

### 4.1 修改前

1. 先读最新线上仓库文件。
2. 明确本次影响范围。
3. 列出不能动的模块。
4. 如果是认证、部署、AI 主链路、数据库相关修改，先写风险点。
5. 如果是线上问题，先确认当前 Vercel production commit。

### 4.2 修改中

1. 小步提交，小范围修改。
2. 复用现有 provider、auth、storage、UI 组件，不另起一套。
3. 错误处理保持学生端友好、服务端可诊断。
4. 保留旧流程，不把测试页或机构页改坏学生端。
5. 关键逻辑增加服务端日志，但不暴露给学生端。

### 4.3 修改后

1. 跑构建或至少检查 Vercel 构建状态。
2. 检查生产部署 commit 是否匹配。
3. 验证登录、上传、诊断、报告页关键路径。
4. 验证旧 cookie 清理和新 cookie 生效。
5. 把修改文件、验证方法、风险点反馈给用户。

## 5. Auth / Cookie / Session 检查清单

每次改登录、体验码、middleware、API 鉴权时必须检查：

1. Cookie 名是否改变；如果改变，是否清理旧 cookie。
2. Cookie 是否设置了正确的 `Path=/`。
3. 生产环境是否设置 `Secure`。
4. `SameSite` 是否符合当前访问方式。
5. Middleware 是否只做 Edge-safe 轻量校验。
6. API 是否执行最终严格认证。
7. Middleware 和 API 对过期 token 的处理是否一致。
8. 前端接口收到 401/403 后是否清理本地状态并引导重新验证。
9. 多个 `Set-Cookie` 是否分别返回。
10. 登录失败文案是否统一、无技术词。

推荐原则：

- 页面路由：Middleware 轻量保护。
- 数据接口：API 严格保护。
- 状态变化：认证格式变更时轮换 cookie 名并清理旧 cookie。

## 6. Supabase 依赖检查清单

每次改体验码、次数统计、访问日志时必须检查：

1. 核心验证和可选日志是否分离。
2. Supabase 查询失败时，是否有服务端日志。
3. 学生端是否只显示统一友好提示。
4. 是否查询了不存在或不稳定的固定字段。
5. 是否可以使用 `select("*")` 后做兼容归一化。
6. `access_logs` 写入失败是否不会阻断登录。
7. 次数统计失败是否不会误伤已授权用户。
8. fallback 是否足够收敛，不能变成任意码可登录。
9. 环境变量缺失时是否有明确服务端日志。
10. 是否避免把 service role key 暴露到前端。

## 7. Vercel Edge Middleware 规则

Middleware 中禁止：

1. Node `crypto`。
2. `fs` / 文件系统。
3. Node-only SDK。
4. 依赖服务端环境特性的复杂认证 helper。
5. 大型业务逻辑。

Middleware 中适合做：

1. 检查是否存在当前 cookie。
2. Edge-safe decode token payload。
3. 检查 `exp` 是否过期。
4. 路由跳转。
5. 清理明显过期或旧格式 cookie。

严格规则：

- Middleware 不是最终安全边界。
- API Route 才是最终认证边界。
- 如果 Middleware 无法安全校验签名，就不要假装已经完成严格认证。

## 8. Vercel / GitHub 部署检查清单

每次线上表现异常时按这个顺序查：

1. GitHub main 最新 commit 是什么。
2. Vercel production 当前部署 commit 是什么。
3. 最近一次 Vercel 构建是否成功。
4. 是否存在 Edge Function / Middleware runtime error。
5. 浏览器是否缓存旧页面。
6. 用户浏览器是否有旧 cookie。
7. API 日志中是否有 401、403、500、fetch failed。
8. 本地 mock、机构页、学生正式页是否访问错路由。
9. 是否有某次自动部署把中间状态发布到了生产。
10. 回滚或继续修复前，先记录当前 commit。

## 9. 学生端错误文案规则

学生端不要出现：

- OCR
- DeepSeek
- Gemini
- Qwen
- fallback
- API
- 503
- Base URL
- Supabase
- 模型
- 线路
- 环境变量

统一建议：

1. AI 诊断失败：`AI 服务繁忙，请稍后重试。`
2. 上传失败：`图片上传失败，请重新选择图片。`
3. 验证失败：`体验码验证失败，请检查后重试。`
4. 浏览器兼容提示：`如果无法正常使用，请复制链接到手机浏览器中打开。`

技术细节只写到服务端日志，不给学生端。

## 10. 机构白标与学生端隔离规则

1. `/report` 是学生端正式报告页，保留练会品牌和学生流程。
2. `/report/demo-org` 或后续 `/report/[id]` 是机构白标报告页，读取机构配置。
3. `/org/settings` 只是配置页，不是正式报告页。
4. 机构配置如果第一版用 localStorage，必须通过统一方法读取和保存。
5. 不要在学生端报告页强行套机构白标。
6. 打印页必须和白标报告页使用同一份机构配置。
7. mock 数据和真实学生流程要明确隔离。

## 11. AI 诊断链路稳定性规则

1. OCR 主流程、AI 诊断主流程、备用模型、备用线路、次数统计、同类题生成不要被无关需求牵连。
2. 选择题顶部答案只能来自稳定最终答案字段，不能从易错提醒或自由文本正则抓取。
3. common mistake 只能作为易错提醒，不能覆盖 final answer。
4. 图形理解只生成 `diagram_understanding`，不生成完整报告。
5. 图形理解失败时保留原图，并提示结合原图查看。
6. 诊断失败时学生端统一友好提示，服务端记录具体失败点。

## 12. 后续新项目可直接套用的最小规范

新项目一开始就建立以下文件或约定：

1. `docs/PROJECT_MASTER.md`：项目总说明和不可破坏边界。
2. `docs/DECISIONS.md`：关键技术决策记录。
3. `docs/CHANGELOG.md`：每次功能变更记录。
4. `docs/ENGINEERING_LESSONS_AUTH_DEPLOY.md`：认证和部署稳定性经验。
5. 统一 auth constants 文件，集中管理 cookie 名。
6. Edge middleware 和 Node API auth helper 分开实现。
7. 统一 error message map，区分学生端文案和服务端日志。
8. 统一 storage/config helper，避免多个页面各自写 localStorage key。
9. 每次上线后记录 commit SHA 和 Vercel deployment 状态。
10. 每个新增页面明确属于学生端、机构端、管理端还是 demo 页。

## 13. 上线前最终验收清单

上线前至少验证：

1. 首页能打开。
2. 验证码能登录。
3. 刷新页面后仍保持登录。
4. 上传错题不会跳回验证码页。
5. 提交诊断不会跳回验证码页。
6. 报告页能显示最新功能。
7. 退出或过期后能正常回到验证页。
8. Vercel production commit 与 GitHub main 最新 commit 一致。
9. 浏览器清空旧 cookie 后仍可正常登录。
10. 服务端日志有足够信息定位问题，学生端无技术词。

## 14. 一句话原则

后续遇到类似问题，先不要怀疑用户环境，也不要急着重构。先按顺序核对：

**当前线上 commit 是否正确，Middleware 是否 Edge-safe，cookie 是否过期或旧格式，API 是否和页面认证一致，Supabase 失败是否阻断主流程，学生端是否隐藏技术细节。**
