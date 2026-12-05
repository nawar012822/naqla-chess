import { useState } from "react";

type Props = {
  /** The stored picture, or null for the initial-letter fallback. */
  url?: string | null;
  /** Used for the fallback letter and for the alt text. */
  name?: string | null;
  /** Extra class for size and shape; the base class carries the shared behaviour. */
  className?: string;
  /** Decorative avatars sit next to a visible name, so they are hidden from screen readers. */
  decorative?: boolean;
};

/**
 * One avatar everywhere: the picture when there is one, the first letter when there is not, and
 * the letter again if the picture fails to load (a deleted file, a blocked request). The fallback
 * is drawn by CSS, so a broken image never leaves a hole in the layout.
 */
export function Avatar({ url, name, className = "", decorative = true }: Props) {
  const [failed, setFailed] = useState(false);
  const letter = (name ?? "").trim().charAt(0).toUpperCase() || "؟";
  const classes = `user-avatar ${className}`.trim();

  if (url && !failed) {
    return (
      <span className={classes}>
        <img
          src={url}
          alt={decorative ? "" : (name ?? "")}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return (
    <span className={`${classes} initial`} aria-hidden={decorative ? "true" : undefined}>
      {letter}
    </span>
  );
}
