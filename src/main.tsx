import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import { I18nProvider } from "./i18n/index.tsx";
import { ThemeProvider } from "./lib/theme.tsx";
import { BoardStyleProvider } from "./lib/boardStyle.tsx";
import { RouterProvider } from "./lib/router.tsx";
import { GameProvider } from "./features/game/GameProvider.tsx";
import { initExperience } from "./lib/experience.ts";
import { armSound } from "./lib/sound.ts";
import { installErrorReporting } from "./lib/errorReport.ts";
import "./styles.css";

initExperience();
armSound();
if (import.meta.env.PROD) installErrorReporting();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  // A new deploy must take over on the next visit: ask for the update explicitly, and reload once
  // when the fresh worker claims the page. Without this a phone can keep showing an old build.
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch(() => {
        // Offline support is optional; a failed registration never blocks the app.
      });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <BoardStyleProvider>
      <I18nProvider>
        <RouterProvider>
          <GameProvider>
            <App />
          </GameProvider>
        </RouterProvider>
      </I18nProvider>
      </BoardStyleProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
