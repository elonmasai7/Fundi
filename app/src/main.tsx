/** React entry point for the Fundi progressive web application. */

import React from "react";
import ReactDOM from "react-dom/client";

import { App } from "./App";
import { initializeEngine } from "./engine";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element is missing");

// Load Rust WASM during application startup, before any offline verification interaction.
void initializeEngine().catch(() => undefined);

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
