import { Link } from "../lib/router.tsx";

/**
 * An empty surface has to do three things: say what it is for, say why it is empty right now,
 * and offer the one action that fills it. The page heading already says what the surface is for,
 * so this carries the reason and the action, and nothing else.
 */
export type EmptyStateAction = {
  label: string;
  /** A real destination, so the action works when someone taps it. */
  to?: string;
  onClick?: () => void;
};

export function EmptyState({ title, body, action }: { title?: string; body?: string; action?: EmptyStateAction }) {
  return (
    <div className="social-empty" role="status">
      {title ? <strong>{title}</strong> : null}
      {body ? <p>{body}</p> : null}
      {action?.to ? (
        <Link className="primary-button" to={action.to}>
          {action.label}
        </Link>
      ) : action?.onClick ? (
        <button type="button" className="primary-button" onClick={action.onClick}>
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
