import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { explainMove, type ExplainInput } from "../features/coach/explain.ts";
import { factsFromInput } from "../features/coach/model.ts";
import { requestExplanation } from "../features/coach/ai.ts";
import "../styles/coach-explain.css";

/**
 * "Explain this move" for one reviewed move.
 *
 * Two sources, in a fixed order. The engine's explanation is built from the engine's own numbers
 * and from facts that can be read off the board, so it is on screen the moment the panel opens,
 * with no key, no account and no network. If a model is configured, the panel asks it once for the
 * same facts and lets it write the sentence instead; the engine's lines stay as the fallback and
 * are what a reader sees when there is no model, when the call fails, or when it is slow.
 *
 * The model never decides anything here: it is handed the position, the played move, the engine's
 * move and the engine's label, and its answer only replaces the prose. The engine's label stays as
 * the headline either way.
 */
export function CoachExplain({ input }: { input: ExplainInput }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const explanation = useMemo(() => explainMove(input, t), [input, t]);
  const facts = useMemo(
    () => factsFromInput(input, locale),
    // The parent builds this object inline, so the request is keyed on the facts themselves and
    // not on an object identity that changes on every render.
    [input.fenBefore, input.played.from, input.played.to, input.played.san, input.bestSan, input.lossCp, input.mateLoss, input.category, locale],
  );
  const factsKey = useMemo(() => (facts ? JSON.stringify(facts) : ""), [facts]);
  const [written, setWritten] = useState<{ key: string; text: string; label: string } | null>(null);

  useEffect(() => {
    if (!open || !facts || !factsKey) return;
    if (written?.key === factsKey) return;
    let cancelled = false;
    requestExplanation(facts).then((result) => {
      // A failure of any kind leaves the engine's explanation in place: nothing to show, no error
      // to show, and nothing to retry on its own.
      if (cancelled || result.kind !== "ok") return;
      setWritten({ key: factsKey, text: result.text, label: result.label || result.model || "AI" });
    });
    return () => {
      cancelled = true;
    };
  }, [open, facts, factsKey, written?.key]);

  const modelText = written && written.key === factsKey ? written : null;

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
          {modelText ? (
            <p className="coach-explain-written">{modelText.text}</p>
          ) : explanation.lines.length === 0 ? (
            <p>{t("explain.nothing")}</p>
          ) : (
            <ul className="coach-explain-points">
              {explanation.lines.map((line, index) => (
                <li key={line.key + index}>{t(line.key, line.vars)}</li>
              ))}
            </ul>
          )}
          <span className="coach-explain-note">
            {modelText ? t("explain.modelNote", { model: modelText.label }) : t("explain.source")}
          </span>
        </div>
      )}
    </div>
  );
}
