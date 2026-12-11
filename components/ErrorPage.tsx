// 403, 404, 429 and 500 pages (03 9.5, Feedback-States board).
import Link from "next/link";
import { Icon, type IconName } from "./Icon";

export function ErrorPage(props: {
  code: string; tone: "red" | "slate" | "yellow"; icon: IconName; title: string; children: React.ReactNode; action?: React.ReactNode;
}) {
  const color = props.tone === "red" ? "#DC2626" : props.tone === "yellow" ? "#A16207" : "#1E293B";
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#F8FAFC", padding: 24 }}>
      <div className="ep" style={{ width: "100%", maxWidth: 420 }}>
        <span className={`ico ico-${props.tone}`} style={{ width: 56, height: 56, borderRadius: "50%" }}><Icon name={props.icon} size="lg" /></span>
        <div className="code" style={{ color }}>{props.code}</div>
        <h3>{props.title}</h3>
        <p className="small muted">{props.children}</p>
        {props.action}
      </div>
    </div>
  );
}

export function DashboardButton({ href, label, primary }: { href: string; label: string; primary?: boolean }) {
  return <Link className={`btn ${primary ? "btn-primary" : "btn-secondary"} btn-sm`} href={href}>{label}</Link>;
}
