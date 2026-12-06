import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { explainMove, type ExplainInput } from "../features/coach/explain.ts";
import "../styles/coach-explain.css";

/**
 * "Explain this move" for one reviewed move.
 *
 * The explanation is built from the engine's own numbers and from facts that can be read off the
 * board, so it works with no key, no account and no network. When the position supports nothing
 * certain, it says exactly that instead of filling the space.
 *
 * This is the seam for a language model: `explainMove` returns the grounded lines, and a model
 * that is configured later can be asked to rewrite them in its own words. Nothing here calls out
 * to a provider, so the panel behaves the same on a plane and on a server.
 */
export function CoachExplain({ input }: { input: ExplainInput }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const explanation = explainMove(input, t);

  return (
    <div className="coach-explain">
      <button
        type="button"
        className="text-button coach-explain-button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        {open ? `▴ ${t("explain.hide")}` : `✎ ${t("explain.show")}`}
      </button>

      {open && (
        <div className="coach-explain-body" role="status">
          <strong className="coach-explain-headline">{t(explanation.headline.key)}</strong>
          {explanation.lines.length === 0 ? (
            <p>{t("explain.nothing")}</p>
          ) : (
            <ul className="coach-explain-points">
              {explanation.lines.map((line, index) => (
                <li key={line.key + index}>{t(line.key, line.vars)}</li>
              ))}
            </ul>
          )}
          <span className="coach-explain-note">{t("explain.source")}</span>
        </div>
      )}
    </div>
  );
}
