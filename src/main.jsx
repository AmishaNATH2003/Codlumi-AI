
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";

import App from "./App.jsx";
import AuthGate from "./components/AuthGate.jsx";
import PublicPages from "./components/PublicPages.jsx";
const path = window.location.pathname.replace(/\/+$/, "") || "/";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {path === "/" ? <AuthGate><App /></AuthGate> : <PublicPages path={path} />}
  </StrictMode>
);
