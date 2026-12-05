import type { ReactNode } from "react";

/** Honest "not available yet" block: states what is planned and what it depends on. Never pretends to be a feature. */
export function DevelopmentNotice({ title, body, items, dependsOn, badge }: { title: string; body: string; items: string[]; dependsOn?: string; badge: string }) {
  return (
    <section className="dev-notice" aria-live="polite">
      <div className="dev-notice-head">
        <span className="dev-notice-icon" aria-hidden="true">◌</span>
        <div>
          <strong>{title}</strong>
          <p>{body}</p>
        </div>
        <span className="coming-tag">{badge}</span>
      </div>
      <ul className="check-list">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
      {dependsOn ? <p className="dev-depends">{dependsOn}</p> : null}
    </section>
  );
}

export function FeatureCard({ index, icon, title, body }: { index: string; icon: ReactNode; title: string; body: string }) {
  return (
    <article className="principle-card">
      <div className="principle-top"><span>{index}</span><b>{icon}</b></div>
      <h2>{title}</h2>
      <p>{body}</p>
    </article>
  );
}
