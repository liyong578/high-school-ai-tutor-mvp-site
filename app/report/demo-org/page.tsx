import DemoOrgReportClient from "./DemoOrgReportClient";

export const dynamic = "force-dynamic";

export default function DemoOrgReportPage() {
  const generatedAt = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

  return <DemoOrgReportClient generatedAt={generatedAt} />;
}
