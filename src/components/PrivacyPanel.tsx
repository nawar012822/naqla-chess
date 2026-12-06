import { useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import { saveMyProfile, type ProfileRow } from "../lib/supabase.ts";
import { publicProfilePath, readPrivacy, type Privacy } from "../features/account/profile.ts";

type SwitchDef = { key: keyof Privacy; labelKey: "profile.privacyPublic" | "profile.privacyBio" | "profile.privacyJoined" | "profile.privacyLearning" | "profile.privacyAchievements" | "profile.privacyGames" | "profile.privacyStats" | "profile.privacyRatings" | "profile.privacyTournaments"; hintKey?: "profile.privacyPublicHint"; needsPublic?: boolean };

const SWITCHES: SwitchDef[] = [
  { key: "public", labelKey: "profile.privacyPublic", hintKey: "profile.privacyPublicHint" },
  { key: "showBio", labelKey: "profile.privacyBio", needsPublic: true },
  { key: "showJoined", labelKey: "profile.privacyJoined", needsPublic: true },
  { key: "showLearning", labelKey: "profile.privacyLearning", needsPublic: true },
  { key: "showAchievements", labelKey: "profile.privacyAchievements", needsPublic: true },
  { key: "showStats", labelKey: "profile.privacyStats", needsPublic: true },
  { key: "showGames", labelKey: "profile.privacyGames", needsPublic: true },
  { key: "showRatings", labelKey: "profile.privacyRatings", needsPublic: true },
  { key: "showTournaments", labelKey: "profile.privacyTournaments", needsPublic: true },
];

/**
 * The privacy switches. Each tap saves immediately, because a switch that only takes effect on
 * a later save is a switch people think is on when it is not.
 */
export function PrivacyPanel({ profile, onSaved }: { profile: ProfileRow; onSaved: (next: ProfileRow) => void }) {
  const { t } = useI18n();
  const [privacy, setPrivacy] = useState<Privacy>(() => readPrivacy(profile.privacy));
  const [busy, setBusy] = useState<keyof Privacy | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const link = publicProfilePath(profile.handle);

  async function toggle(key: keyof Privacy) {
    const next = { ...privacy, [key]: !privacy[key] };
    setPrivacy(next);
    setBusy(key);
    setMessage(null);
    try {
      const saved = await saveMyProfile({ privacy: next as unknown as Record<string, boolean> });
      if (saved) onSaved(saved);
      setMessage({ kind: "ok", text: t("profile.privacySaved") });
    } catch {
      setPrivacy(privacy);
      setMessage({ kind: "error", text: t("profile.privacyFailed") });
    } finally {
      setBusy(null);
    }
  }

  async function copyLink() {
    if (!link) return;
    const url = window.location.origin + link;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="privacy-panel" aria-labelledby="privacy-title">
      <div className="card-heading">
        <div>
          <span className="card-kicker">{t("kicker.privacy")}</span>
          <h2 id="privacy-title">{t("profile.privacyTitle")}</h2>
        </div>
      </div>
      <p className="panel-intro">{t("profile.privacyIntro")}</p>

      <ul className="privacy-list">
        {SWITCHES.map((item) => {
          const disabled = item.needsPublic && !privacy.public;
          return (
            <li key={item.key} className={disabled ? "privacy-row disabled" : "privacy-row"}>
              <div>
                <strong>{t(item.labelKey)}</strong>
                {item.hintKey && <small>{t(item.hintKey)}</small>}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={privacy[item.key]}
                aria-label={t(item.labelKey)}
                className={privacy[item.key] ? "switch on" : "switch"}
                disabled={disabled || busy === item.key}
                onClick={() => void toggle(item.key)}
              >
                <span aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      <div className="privacy-link">
        {!privacy.public ? (
          <p className="panel-empty">{t("profile.privacyNeedPublic")}</p>
        ) : !link ? (
          <p className="panel-empty">{t("profile.needHandle")}</p>
        ) : (
          <>
            <code className="privacy-url" dir="ltr">{window.location.origin + link}</code>
            <div className="account-actions">
              <button type="button" className="secondary-button" onClick={() => void copyLink()}>
                {copied ? t("profile.linkCopied") : t("profile.copyLink")}
              </button>
              <a className="text-button" href={link} target="_blank" rel="noreferrer">{t("profile.openPublic")}</a>
            </div>
          </>
        )}
      </div>
      {message && (
        <p className={message.kind === "ok" ? "account-notice" : "coach-error"} role="status">{message.text}</p>
      )}
    </section>
  );
}
