// Browser entry of the admin UI. The start script serves this page with the token and config injected.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { AdminProviders } from "./Providers.tsx";
import { createApi, startLoad } from "./api.ts";
import { readToken, readUiConfig } from "./boot.ts";
import "./styles.css";

const root = document.getElementById("root");
if (root) {
  const api = startLoad(createApi({ token: readToken(document) }));
  createRoot(root).render(
    <StrictMode>
      <AdminProviders>
        <App
          api={api}
          config={readUiConfig(document)}
          cdnBase={import.meta.env.VITE_CDN_BASE_URL as string | undefined}
          placeholder={import.meta.env.VITE_PLACEHOLDER_IMAGES === "1"}
        />
      </AdminProviders>
    </StrictMode>,
  );
}
