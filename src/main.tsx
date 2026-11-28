import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@excalidraw/excalidraw/index.css";
import "./styles.css";
import "./tools.css";

window.EXCALIDRAW_ASSET_PATH = "/";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
