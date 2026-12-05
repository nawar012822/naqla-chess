import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";
import { I18nProvider } from "./i18n/index.tsx";
import { ThemeProvider } from "./lib/theme.tsx";
import { BoardStyleProvider } from "./lib/boardStyle.tsx";
import { RouterProvider } from "./lib/router.tsx";
import { GameProvider } from "./features/game/GameProvider.tsx";
import "./styles.css";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is optional; a failed registration never blocks the app.
    });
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
