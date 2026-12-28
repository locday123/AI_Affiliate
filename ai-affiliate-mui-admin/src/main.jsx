import React from "react";
import ReactDOM from "react-dom/client";
import DesktopApp from "./desktop/DesktopApp.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary name="AI Affiliate Desktop" fullScreen>
      <DesktopApp />
    </ErrorBoundary>
  </React.StrictMode>
);
