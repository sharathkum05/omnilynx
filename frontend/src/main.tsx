import "@fontsource-variable/hanken-grotesk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { isLargePage } from "./api";
import { AiPage } from "./components/AiPage";
import { LargePage } from "./components/LargePage";
import "./styles.css";

// Tickets keep their address after the #. These pages have their own, because
// only people who type it should find them.
const isAiPage = /^\/ai\/?$/i.test(location.pathname);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isAiPage ? <AiPage /> : isLargePage ? <LargePage /> : <App />}
  </StrictMode>,
);
