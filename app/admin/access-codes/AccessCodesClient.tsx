"use client";

import { useState } from "react";

type LookupResult = {
  code: string;
  phone?: string;
  organizationName: string;
  codeMaxUses: number;
  codeUsedCount: number;
  codeRemainingUses: number;
  defaultPerPhoneLimit: number;
  phoneOverrideLimit?: number | null;
  effectivePhoneLimit?: number;
  phoneUsedCount?: number;
  phoneRemainingUses?: number;
  expiresAt: string | null;
  isActive: boolean;
};

export default function AccessCodesClient() {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("LH2026");
  const [phone, setPhone] = useState("");
  const [defaultLimit, setDefaultLimit] = useState("10");
  const [newLimit, setNewLimit] = useState("10");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(action: "lookup" | "set" | "setCodeDefault") {
    setMessage("");

    if (!password.trim()) {
      setMessage("请先输入管理员密码。");
      return;
    }

    if (!code.trim()) {
      setMessage("请填写体验码。");
      return;
    }

    if ((action === "lookup" || action === "set") && !phone.trim()) {
      setMessage("请填写手机号。");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/admin/access-quota", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          action,
          code,
          phone,
          defaultPerPhoneLimit: Number(defaultLimit),
          maxUses: Number(newLimit),
          note
        })
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "操作失败，请稍后再试。");
      }

      setResult(data.result);
      if (action === "setCodeDefault") {
        setMessage("已更新该体验码的默认单人次数。");
      } else {
        setMessage(action === "set" ? "已更新该手机号的可用次数。" : "查询完成。");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "操作失败，请稍后再试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="form-wrap">
      <form className="card panel" onSubmit={(event) => { event.preventDefault(); void submit("lookup"); }}>
        <div className="field">
          <label htmlFor="adminPassword">管理员密码</label>
          <input className="input" id="adminPassword" onChange={(event) => setPassword(event.target.value)} type="password" value={password} />
        </div>

        <div className="field">
          <label htmlFor="accessCode">体验码</label>
          <input className="input" id="accessCode" onChange={(event) => setCode(event.target.value.toUpperCase())} value={code} />
        </div>

        <div className="field">
          <label htmlFor="defaultLimit">这个体验码默认每个手机号可用次数</label>
          <input className="input" id="defaultLimit" inputMode="numeric" min={0} onChange={(event) => setDefaultLimit(event.target.value)} type="number" value={defaultLimit} />
        </div>

        <button className="button secondary" disabled={loading} onClick={() => void submit("setCodeDefault")} type="button">保存默认单人次数</button>

        <hr style={{ border: 0, borderTop: "1px solid #dbe7f5", margin: "18px 0" }} />

        <div className="field">
          <label htmlFor="phone">手机号</label>
          <input className="input" id="phone" inputMode="numeric" maxLength={11} onChange={(event) => setPhone(event.target.value)} placeholder="输入学生手机号" value={phone} />
        </div>

        <div className="field">
          <label htmlFor="newLimit">给这个手机号单独设置可用次数上限</label>
          <input className="input" id="newLimit" inputMode="numeric" min={0} onChange={(event) => setNewLimit(event.target.value)} type="number" value={newLimit} />
        </div>

        <div className="field">
          <label htmlFor="note">备注，可选</label>
          <input className="input" id="note" onChange={(event) => setNote(event.target.value)} placeholder="例如：续加体验次数" value={note} />
        </div>

        {message ? <p className={message.includes("失败") || message.includes("请") || message.includes("不存在") ? "mistake" : "formula"}>{message}</p> : null}

        <div className="tag-list">
          <button className="button secondary" disabled={loading} type="submit">查询手机号次数</button>
          <button className="button" disabled={loading} onClick={() => void submit("set")} type="button">保存手机号次数</button>
        </div>
      </form>

      <div className="report-grid">
        <article className="card report-card">
          <h2>当前额度</h2>
          {result ? (
            <div className="flow-list">
              <div className="kv-grid">
                <div className="kv"><span>体验码</span><strong>{result.code}</strong></div>
                <div className="kv"><span>机构</span><strong>{result.organizationName || "-"}</strong></div>
                <div className="kv"><span>默认单人上限</span><strong>{result.defaultPerPhoneLimit}</strong></div>
                <div className="kv"><span>体验码总剩余</span><strong>{result.codeRemainingUses}</strong></div>
                <div className="kv"><span>手机号已用</span><strong>{result.phoneUsedCount ?? "-"}</strong></div>
                <div className="kv"><span>手机号剩余</span><strong>{result.phoneRemainingUses ?? "-"}</strong></div>
                <div className="kv"><span>单独设置上限</span><strong>{result.phoneOverrideLimit ?? "未设置"}</strong></div>
                <div className="kv"><span>实际生效上限</span><strong>{result.effectivePhoneLimit ?? result.defaultPerPhoneLimit}</strong></div>
              </div>
              <p className="hint-box">默认单人上限适用于新手机号和没有单独设置的手机号。某个学生需要额外加次数时，再给该手机号单独设置更高上限。</p>
            </div>
          ) : (
            <p className="lead">先设置体验码默认单人次数，例如 10。之后输入手机号，可以查询该手机号已用次数并单独加次数。</p>
          )}
        </article>
      </div>
    </section>
  );
}
