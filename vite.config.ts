import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { cpSync } from "node:fs";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "local-excalidraw-fonts",
      closeBundle() {
        cpSync(
          resolve("node_modules/@excalidraw/excalidraw/dist/prod/fonts"),
          resolve("dist/fonts"),
          { recursive: true },
        );
        cpSync(resolve("THIRD_PARTY_NOTICES.md"), resolve("dist/THIRD_PARTY_NOTICES.txt"));
        cpSync(resolve("LICENSE"), resolve("dist/LICENSE.txt"));
      },
      configureServer(server) {
        server.middlewares.use("/fonts", async (req, res, next) => {
          const { default: sirv } = await import("sirv");
          sirv(resolve("node_modules/@excalidraw/excalidraw/dist/prod/fonts"))(req, res, next);
        });
      },
    },
  ],
  test: { environment: "node" },
});
