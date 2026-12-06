import { useEffect, useState } from "react";
import { useI18n } from "../i18n/index.tsx";
import "./install-prompt.css";

/**
 * The install offer, shown only when the browser says the site can be installed.
 *
 * Nothing renders until Chrome, Edge or Samsung Internet fires `beforeinstallprompt`, so a browser
 * that cannot install the site never sees it, and a browser that can still only sees it when the
 * install criteria are actually met. Dismissing it is permanent (one localStorage flag), and the
 * strip stays out of the way: it sits in the page flow under the header, one line, and scrolls
 * away instead of covering the board or a game.
 */
const DISMISS_KEY = "naqla.install.dismissed";

/** The event Chrome fires with the deferred prompt attached. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function dismissedBefore(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDismissed() {
  try {
    window.localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    // Storage blocked: the offer comes back next visit instead of failing the page.
  }
}

/** Already opened from the home screen: there is nothing left to install. */
function runningStandalone(): boolean {
  try {
    return window.matchMedia("(display-mode: standalone)").matches
      || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

export function InstallPrompt() {
  const { t } = useI18n();
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState<boolean>(() => dismissedBefore() || runningStandalone());

  useEffect(() => {
    if (hidden) return;
    function onInstallable(fired: Event) {
      // Keeping the event lets the button open the browser's own prompt later, on a tap.
      fired.preventDefault();
      setEvent(fired as InstallPromptEvent);
    }
    function onInstalled() {
      setEvent(null);
      setHidden(true);
    }
    window.addEventListener("beforeinstallprompt", onInstallable);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [hidden]);

  if (hidden || !event) return null;

  async function install() {
    const prompt = event;
    if (!prompt) return;
    // A deferred prompt can be opened once; the strip goes away whatever the answer is.
    setEvent(null);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      // The browser withdrew the prompt: nothing to do, and nothing to tell the player.
    }
  }

  return (
    <div className="install-prompt" role="status">
      <div className="install-prompt-body">
        <b>{t("install.title")}</b>
        <p>{t("install.body")}</p>
      </div>
      <button type="button" className="primary-button install-prompt-accept" onClick={() => void install()}>
        {t("install.accept")}
      </button>
      <button
        type="button"
        className="install-prompt-close"
        aria-label={t("install.close")}
        onClick={() => {
          rememberDismissed();
          setHidden(true);
        }}
      >
        ×
      </button>
    </div>
  );
}
