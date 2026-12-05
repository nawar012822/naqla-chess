import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { requestExplanation, type ExplanationResult } from "../features/coach/ai.ts";
import type { CoachFacts } from "../features/coach/providers.ts";

/**
 * "Explain this position" for one reviewed move.
 *
 * The explanation is written by a language model from engine facts, and the panel says so. When
 * no provider is configured, or every free quota is used up, the panel says that plainly instead
 * of pretending: the engine review above it stands on its own.
 */
export function CoachExplain({ facts }: { facts: CoachFacts }) {
  const { t } = useI18n();
  const [state, setState] = useState<ExplanationResult | null>(null);
  const [loading, setLoading] = useState(false);

  async function explain() {
    setLoading(true);
    const result = await requestExplanation(facts);
    setState(result);
    setLoading(false);
  }

  return (
    <div className="coach-explain">
      {state === null || state.kind === "error" || state.kind === "limited" || state.kind === "signed-out" ? (
        <button type="button" className="text-button coach-explain-button" onClick={explain} disabled={loading}>
          {loading ? t("coach.ai.loading") : state === null ? `✎ ${t("coach.ai.button")}` : `↻ ${t("coach.ai.retry")}`}
        </button>
      ) : null}

      {state === null && !loading && <p className="coach-explain-note">{t("coach.ai.hint")}</p>}
      {loading && <p className="coach-explain-note" role="status">{t("coach.ai.loading")}</p>}

      {state?.kind === "ok" && (
        <div className="coach-explain-body" role="status">
          <p>{state.text}</p>
          <span className="coach-explain-source">
            {t("coach.ai.by", { provider: state.label })}
            {state.model ? ` · ${state.model}` : ""}
          </span>
          <span className="coach-explain-note">{t("coach.ai.disclaimer")}</span>
        </div>
      )}
      {state?.kind === "no-provider" && (
        <div className="coach-explain-body coach-explain-muted" role="status">
          <strong>{t("coach.ai.noProvider")}</strong>
          <span className="coach-explain-note">{t("coach.ai.noProviderHint")}</span>
        </div>
      )}
      {state?.kind === "limited" && (
        <div className="coach-explain-body coach-explain-muted" role="status">
          <strong>{t("coach.ai.limited")}</strong>
        </div>
      )}
      {state?.kind === "signed-out" && (
        <div className="coach-explain-body coach-explain-muted" role="status">
          <strong>{t("coach.ai.signedOut")}</strong>
        </div>
      )}
      {state?.kind === "error" && (
        <div className="coach-explain-body coach-explain-muted" role="status">
          <strong>{t("coach.ai.error")}</strong>
        </div>
      )}
    </div>
  );
}
