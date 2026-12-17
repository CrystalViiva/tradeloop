import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet" | "danger";
};

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return <button className={`button button--${variant} ${className}`.trim()} {...props} />;
}

export function Card({ className = "", ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={`card ${className}`.trim()} {...props} />;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  titleId,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
  titleId?: string;
}) {
  return <div className="page-header">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={titleId}>{title}</h2>
      {description && <p className="page-header__description">{description}</p>}
    </div>
    {action}
  </div>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone = status === "verified" || status === "approved" ? "success"
    : status === "pending" || status === "action_required" ? "pending"
      : status === "rejected" ? "rejected" : "neutral";
  const label = status === "verified" ? "Internally reviewed"
    : status === "action_required" ? "Changes requested" : status;
  return <span className={`status-badge status-badge--${tone}`}>{label}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return <div className="empty-state">
    <span className="empty-state__mark" aria-hidden="true">—</span>
    <div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  </div>;
}
