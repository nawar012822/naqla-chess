import { useState, type FormEvent } from "react";
import { useI18n } from "../../i18n/index.tsx";
import { isolate } from "../../lib/bidi.ts";
import {
  TIME_PRESETS,
  createChallenge,
  isolateLtr,
  socialMessageKey,
  timeControlLabel,
  type ChallengeCategory,
  type ColorChoice,
  type PublicProfile,
} from "../../features/social/api.ts";
import type { MessageKey } from "../../i18n/translate.ts";

const CATEGORY_KEY = {
  bullet: "social.categoryBullet",
  blitz: "social.categoryBlitz",
  rapid: "social.categoryRapid",
  classical: "social.categoryClassical",
  custom: "social.categoryCustom",
} as const;

/**
 * Send a friend a challenge: time control, colour, rated or friendly, and an optional line.
 * Creating the record is ours; the live game is created by the online-play layer on accept.
 */
export function ChallengeDialog({
  opponent,
  challengerId,
  onClose,
  onSent,
}: {
  opponent: PublicProfile;
  challengerId: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { t } = useI18n();
  const [preset, setPreset] = useState(3);
  const [rated, setRated] = useState(false);
  const [color, setColor] = useState<ColorChoice>("random");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);

  const chosen = TIME_PRESETS[preset];
  const category = chosen.category as ChallengeCategory;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorKey(null);
    try {
      await createChallenge({
        challengerId,
        opponentId: opponent.id,
        category,
        initialMs: chosen.initialMs,
        incrementMs: chosen.incrementMs,
        rated,
        colorChoice: color,
        message,
      });
      onSent();
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      setErrorKey(text === "accounts-not-configured" ? "social.errGeneric" : socialMessageKey(text));
    } finally {
      setBusy(false);
    }
  }

  const name = opponent.display_name?.trim() || t("social.unnamed");

  return (
    <div className="social-sheet-backdrop" role="dialog" aria-modal="true" aria-label={t("social.challengeTitle")}>
      <form className="social-sheet" onSubmit={submit}>
        <div className="social-sheet-head">
          <strong>{t("social.challengeTitle")}</strong>
          <button type="button" className="icon-button" onClick={onClose} aria-label={t("common.close")}>✕</button>
        </div>
        <p className="social-muted">{t("social.challengeTo", { name: isolate(name) })}</p>

        <label className="field">
          <span>{t("social.timeControl")}</span>
          <select value={preset} onChange={(event) => setPreset(Number(event.target.value))}>
            {TIME_PRESETS.map((option, index) => (
              <option key={`${option.category}-${option.initialMs}-${option.incrementMs}`} value={index}>
                {`${t(CATEGORY_KEY[option.category])} · ${isolateLtr(timeControlLabel(option.initialMs, option.incrementMs))}`}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="field">
          <legend>{t("social.color")}</legend>
          <div className="chip-row">
            {(["white", "black", "random"] as ColorChoice[]).map((value) => (
              <button
                key={value}
                type="button"
                className={color === value ? "chip active" : "chip"}
                aria-pressed={color === value}
                onClick={() => setColor(value)}
              >
                {t(value === "white" ? "social.colorWhite" : value === "black" ? "social.colorBlack" : "social.colorRandom")}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>{t("social.gameType")}</legend>
          <div className="chip-row">
            <button type="button" className={rated ? "chip active" : "chip"} aria-pressed={rated} onClick={() => setRated(true)}>
              {t("social.rated")}
            </button>
            <button type="button" className={!rated ? "chip active" : "chip"} aria-pressed={!rated} onClick={() => setRated(false)}>
              {t("social.casual")}
            </button>
          </div>
        </fieldset>

        <label className="field">
          <span>{t("social.challengeMessage")}</span>
          <input
            type="text"
            value={message}
            maxLength={200}
            placeholder={t("social.challengeMessageHint")}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>

        {errorKey ? <p className="error-message" role="alert">{t(errorKey)}</p> : null}

        <div className="social-sheet-actions">
          <button type="button" className="ghost-button" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? t("social.sending") : t("social.challengeSend")}
          </button>
        </div>
      </form>
    </div>
  );
}
