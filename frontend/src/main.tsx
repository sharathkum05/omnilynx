import "@fontsource-variable/hanken-grotesk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { AiPage } from "./components/AiPage";
import "./styles.css";

// Tickets keep their address after the #. This page has its own, because only
// people who type it should find it.
const isAiPage = /^\/ai\/?$/i.test(location.pathname);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isAiPage ? <AiPage /> : <App />}
  </StrictMode>,
);
