import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "@/App";
import ErrorScreen from "@/components/ErrorScreen";
import { startSync } from "@/lib/sync";
import "@/index.css";

startSync();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </StrictMode>,
);
