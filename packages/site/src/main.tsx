import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import siteConfig from "virtual:site-config";
import { SiteApp } from "./App.tsx";
import { routerBasename } from "./base-path.ts";
import { restoreRedirect } from "./build/redirect.ts";
import { fetchSource } from "./data/source.ts";
import { basePath } from "./env.ts";
import "./styles.css";

const base = basePath();
// A deep link reloaded on GitHub Pages arrives here through 404.html as ?p=<path>: put the path back.
const restored = restoreRedirect(window.location, base);
if (restored !== undefined) window.history.replaceState(null, "", restored);

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <BrowserRouter basename={routerBasename(base)}>
        <SiteApp source={fetchSource(`${base}data/`)} config={siteConfig} />
      </BrowserRouter>
    </StrictMode>,
  );
}
