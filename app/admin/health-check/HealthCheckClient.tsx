"use client";

import { useMemo, useState } from "react";

type ErrorType =
  | "missing_env"
  | "invalid_base_url"
  | "network_fetch_failed"
  | "timeout_error"
  | "upstream_status_error"
  | "auth_error"
  | "model_not_found"
  | "unsupported_image_input"
  | "json_parse_error"
  | "unknown_error";

type EnvCheck = {
  key: string;
  label: string;
  exists: boolean;
};

type UrlCheck = {
  success: boolean;
  baseUrlConfigured: boolean;
  startsWithHttps: boolean;
  hasDuplicatedChatPath: boolean;
  finalUrl: string;
  errorType?: ErrorType;
  message: string;
};

type DiagnosisRoutingHealth = {
  primaryModel: string;
  primaryBaseUrl: string;
  secondaryModel: string;
  secondaryBaseUrl: string;
  secondaryConfigured: boolean;
  circuitOpen: boolean;
  circuitOpenUntil: string | null;
  consecutivePrimaryFailures: number;
  lastRunAt: string | null;
  lastFallbackUsed: boolean;
  lastFallbackReason: string;
  lastFinalProvider: "primary" | "secondary" | "none";
  lastFinalModel: string;
  lastPrimaryStatus: number | null;
  lastSecondaryStatus: number | null;
  lastTotalDurationMs: number | null;
  sampleSize: number;
  recentSuccessRate: number | null;
  recentFailureRate: number | null;
};

type HealthTest = {
  name: string;
  label: string;
  provider: string;
  model?: string;
  finalUrl?: string;
  success: boolean;
  status?: number;
  durationMs?: number;
  responseSnippet?: string;
  errorType?: ErrorType;
  message: string;
  suggestion: string;
};

type HealthResult = {
  success: boolean;
  generatedAt: string;
  envChecks: EnvCheck[];
  urlCheck: UrlCheck;
  diagnosisRouting: DiagnosisRoutingHealth;
  textModel: HealthTest;
  visionTextModel: HealthTest;
  visionImageInput: HealthTest;
  recommendations: string[];
};

export default function HealthCheckClient() {
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<HealthResult | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const missingEnvCount = useMemo(() => result?.envChecks.filter((item) => !item.exists).length || 0, [result]);

  async function runCheck(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!password.trim()) {
      setMessage("请输入内部访问密码。");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/health/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "健康检查失败。");
      }

      setResult(data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "健康检查失败。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="form-wrap">
      <form className="card panel" onSubmit={runCheck}>
        <div className="field">
          <label htmlFor="healthPassword">访问密码</label>
          <input
            className="input"
            id="healthPassword"
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            value={password}
          />
        </div>
        <p className="lead" style={{ fontSize: 15 }}>
          只检查后端环境变量和 AI API 连通性，不显示 API Key，不改变现有诊断和图片识题流程。
        </p>
        {message ? <p className="mistake">{message}</p> : null}
        <button className="button" disabled={loading} type="submit">
          {loading ? "正在检查..." : "开始健康检查"}
        </button>
      </form>

      <div className="report-grid">
        {result ? (
          <>
            <article className="card report-card">
              <h2>环境变量检查</h2>
              <p className={missingEnvCount > 0 ? "mistake" : "formula"}>
                {missingEnvCount > 0 ? `有 ${missingEnvCount} 个变量缺失。` : "关键环境变量均已配置。"}
              </p>
              <div className="kv-grid">
                {result.envChecks.map((item) => (
                  <div className="kv" key={item.key}>
                    <span>{item.label}</span>
                    <strong>{item.exists ? "存在" : "缺失"}</strong>
                  </div>
                ))}
              </div>
            </article>

            <article className="card report-card">
              <h2>Base URL 格式检查</h2>
              <StatusLine success={result.urlCheck.success} />
              <div className="flow-list">
                <p><strong>最终请求 URL：</strong>{result.urlCheck.finalUrl || "未生成"}</p>
                <p><strong>HTTPS：</strong>{result.urlCheck.startsWithHttps ? "是" : "否"}</p>
                <p><strong>重复 chat/completions：</strong>{result.urlCheck.hasDuplicatedChatPath ? "是" : "否"}</p>
                <p><strong>说明：</strong>{result.urlCheck.message}</p>
              </div>
            </article>

            <DiagnosisRoutingCard routing={result.diagnosisRouting} />
            <HealthCard test={result.textModel} title="文字模型连通性" />
            <HealthCard test={result.visionTextModel} title="视觉模型连通性" />
            <HealthCard test={result.visionImageInput} title="图片输入兼容性" />

            <article className="card report-card">
              <h2>诊断建议</h2>
              <div className="flow-list">
                {result.recommendations.map((item) => (
                  <p className="hint-box" key={item}>{item}</p>
                ))}
              </div>
              <p className="lead" style={{ fontSize: 14, marginTop: 16 }}>
                图片输入兼容性使用 1x1 内置测试图，只验证 base64 image_url 格式是否可用；真实题图仍可能受图片大小、清晰度和模型速度影响。
              </p>
            </article>
          </>
        ) : (
          <article className="card report-card">
            <h2>等待检查</h2>
            <p className="lead">输入内部密码后，系统会依次检查环境变量、Base URL、诊断线路状态、文字模型、视觉模型和图片输入兼容性。</p>
          </article>
        )}
      </div>
    </section>
  );
}

function DiagnosisRoutingCard({ routing }: { routing: DiagnosisRoutingHealth }) {
  return (
    <article className="card report-card">
      <h2>诊断线路状态</h2>
      <StatusLine success={!routing.circuitOpen} />
      <div className="kv-grid">
        <div className="kv"><span>主模型</span><strong>{routing.primaryModel}</strong></div>
        <div className="kv"><span>备用模型</span><strong>{routing.secondaryModel}</strong></div>
        <div className="kv"><span>备用配置</span><strong>{routing.secondaryConfigured ? "已配置" : "未配置"}</strong></div>
        <div className="kv"><span>主线路熔断</span><strong>{routing.circuitOpen ? "开启" : "关闭"}</strong></div>
        <div className="kv"><span>连续主线路失败</span><strong>{routing.consecutivePrimaryFailures}</strong></div>
        <div className="kv"><span>最近成功率</span><strong>{routing.recentSuccessRate === null ? "暂无" : `${routing.recentSuccessRate}%`}</strong></div>
        <div className="kv"><span>最近失败率</span><strong>{routing.recentFailureRate === null ? "暂无" : `${routing.recentFailureRate}%`}</strong></div>
        <div className="kv"><span>样本数</span><strong>{routing.sampleSize}</strong></div>
      </div>
      <div className="flow-list">
        <p><strong>主线路：</strong>{routing.primaryBaseUrl}</p>
        <p><strong>备用线路：</strong>{routing.secondaryBaseUrl}</p>
        <p><strong>最近是否切换：</strong>{routing.lastFallbackUsed ? "是" : "否"}</p>
        <p><strong>最近切换原因：</strong>{routing.lastFallbackReason}</p>
        <p><strong>最近最终线路：</strong>{routing.lastFinalProvider}</p>
        <p><strong>最近最终模型：</strong>{routing.lastFinalModel}</p>
        <p><strong>最近主线路状态：</strong>{routing.lastPrimaryStatus || "暂无"}</p>
        <p><strong>最近备用线路状态：</strong>{routing.lastSecondaryStatus || "暂无"}</p>
        <p><strong>最近耗时：</strong>{routing.lastTotalDurationMs === null ? "暂无" : `${routing.lastTotalDurationMs} ms`}</p>
        {routing.circuitOpenUntil ? <p><strong>熔断结束时间：</strong>{routing.circuitOpenUntil}</p> : null}
      </div>
    </article>
  );
}

function HealthCard({ test, title }: { test: HealthTest; title: string }) {
  return (
    <article className="card report-card">
      <h2>{title}</h2>
      <StatusLine success={test.success} />
      <div className="kv-grid">
        <div className="kv"><span>模型</span><strong>{test.model || "未配置"}</strong></div>
        <div className="kv"><span>耗时</span><strong>{typeof test.durationMs === "number" ? `${test.durationMs} ms` : "-"}</strong></div>
        <div className="kv"><span>HTTP Status</span><strong>{test.status || "-"}</strong></div>
        <div className="kv"><span>错误类型</span><strong>{test.errorType || "无"}</strong></div>
      </div>
      <div className="flow-list">
        <p><strong>请求地址：</strong>{test.finalUrl || "未生成"}</p>
        <p><strong>结果：</strong>{test.message}</p>
        <p className={test.success ? "formula" : "mistake"}>{test.suggestion}</p>
        {test.responseSnippet ? (
          <details>
            <summary>查看响应片段</summary>
            <pre style={{ whiteSpace: "pre-wrap" }}>{test.responseSnippet}</pre>
          </details>
        ) : null}
      </div>
    </article>
  );
}

function StatusLine({ success }: { success: boolean }) {
  return <p className={success ? "formula" : "mistake"}>{success ? "成功" : "失败"}</p>;
}
