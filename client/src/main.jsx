import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import ResearchAgents from "./ResearchAgents.jsx";

createRoot(
  document.getElementById("root")
).render(
  <StrictMode>
    <ResearchAgents />
  </StrictMode>
);
