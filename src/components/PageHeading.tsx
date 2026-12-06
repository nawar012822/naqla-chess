import type { ReactNode } from "react";

export function PageHeading({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: string; children?: ReactNode }) {
  return (
    <div className="content-heading">
      <span className="eyebrow"><span className="eyebrow-dot" /> {eyebrow}</span>
      <h1>{title}</h1>
      {intro ? <p>{intro}</p> : null}
      {children}
    </div>
  );
}
