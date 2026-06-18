"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  clearOrgBrandConfig,
  defaultOrgWhiteLabelSettings,
  getOrgBrandConfig,
  saveOrgBrandConfig,
  type OrgWhiteLabelSettings
} from "@/lib/orgWhiteLabel";
import styles from "./org-settings.module.css";

export default function OrgSettingsClient() {
  const [settings, setSettings] = useState<OrgWhiteLabelSettings>(defaultOrgWhiteLabelSettings);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setSettings(getOrgBrandConfig());
  }, []);

  function updateField<K extends keyof OrgWhiteLabelSettings>(key: K, value: OrgWhiteLabelSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
    setStatus("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = saveOrgBrandConfig(settings);
    setSettings(normalized);
    setStatus("机构报告信息已保存");
  }

  function handleReset() {
    setSettings(clearOrgBrandConfig());
    setStatus("已恢复默认样例信息");
  }

  return (
    <main className={styles.pageShell}>
      <section className={styles.settingsCard}>
        <div className={styles.headerRow}>
          <div>
            <p>机构白标设置</p>
            <h1>报告展示信息</h1>
          </div>
          <Link href="/report/demo-org">查看样例报告</Link>
        </div>

        <form className={styles.formGrid} onSubmit={handleSubmit}>
          <label>
            <span>机构名称</span>
            <input value={settings.institutionName} onChange={(event) => updateField("institutionName", event.target.value)} placeholder="例如：XX教育" />
          </label>

          <label>
            <span>机构 Logo URL</span>
            <input value={settings.institutionLogoUrl} onChange={(event) => updateField("institutionLogoUrl", event.target.value)} placeholder="https://.../logo.png" />
          </label>

          <label>
            <span>老师名称</span>
            <input value={settings.teacherName} onChange={(event) => updateField("teacherName", event.target.value)} placeholder="例如：李老师" />
          </label>

          <label>
            <span>联系电话</span>
            <input value={settings.contactPhone} onChange={(event) => updateField("contactPhone", event.target.value)} placeholder="例如：13800000000" />
          </label>

          <label>
            <span>品牌主色</span>
            <div className={styles.colorRow}>
              <input aria-label="品牌主色选择" type="color" value={settings.brandColor} onChange={(event) => updateField("brandColor", event.target.value)} />
              <input value={settings.brandColor} onChange={(event) => updateField("brandColor", event.target.value)} placeholder="#2563eb" />
            </div>
          </label>

          <label className={styles.fullWidth}>
            <span>报告底部说明</span>
            <textarea value={settings.reportFooterText} onChange={(event) => updateField("reportFooterText", event.target.value)} placeholder="写给家长看的报告说明" />
          </label>

          <div className={styles.previewBox}>
            <div className={styles.logoPreview} style={{ borderColor: settings.brandColor, color: settings.brandColor }}>
              {settings.institutionLogoUrl ? <img alt="机构 Logo 预览" src={settings.institutionLogoUrl} /> : "LOGO"}
            </div>
            <div>
              <strong style={{ color: settings.brandColor }}>{settings.institutionName || "XX教育"}</strong>
              <p>老师：{settings.teacherName || "李老师"}　联系电话：{settings.contactPhone || "13800000000"}</p>
              <small>{settings.reportFooterText || defaultOrgWhiteLabelSettings.reportFooterText}</small>
            </div>
          </div>

          <div className={styles.actions}>
            <button type="submit">保存设置</button>
            <button onClick={handleReset} type="button">恢复默认</button>
            {status ? <span>{status}</span> : null}
          </div>
        </form>
      </section>
    </main>
  );
}
