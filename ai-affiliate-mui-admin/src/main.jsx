import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import DesktopApp from "./desktop/DesktopApp.jsx";

function isDesktopMode() {
  try {
    const p = window.location.pathname.replace(/\/+$/, "");
    const sp = new URLSearchParams(window.location.search);
    return (
      sp.get("mode") === "desktop" ||
      p === "/desktop" ||
      p === "/ai-affiliate-desktop-ui" ||
      p.endsWith("/desktop")
    );
  } catch {
    return false;
  }
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {isDesktopMode() ? <DesktopApp /> : <App />}
  </React.StrictMode>
);
