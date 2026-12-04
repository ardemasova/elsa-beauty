import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./styles.css";
import App from "./App.jsx";
import { installSessionHandling } from "./auth/session";
import { I18nProvider } from "./i18n";
import "./branding";

installSessionHandling();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </React.StrictMode>
);
