// Browser entry of the admin UI. The start script serves this page with the token and config injected.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LanguageProvider, ThemeProvider, ToastProvider } from "@gallery/ui";
import { App } from "./App.tsx";
import { createApi } from "./api.ts";
import { readToken, readUiConfig } from "./boot.ts";
import "./styles.css";

const root = document.getElementById("root");
if (root) {
  const api = createApi({ token: readToken(document) });
  createRoot(root).render(
    <StrictMode>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <App
              api={api}
              config={readUiConfig(document)}
              cdnBase={import.meta.env.VITE_CDN_BASE_URL as string | undefined}
              placeholder={import.meta.env.VITE_PLACEHOLDER_IMAGES === "1"}
            />
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </StrictMode>,
  );
}
