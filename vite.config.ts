import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  resolve: {
    dedupe: [
      "react",
      "react-dom",
      "@tanstack/react-router",
      "@tanstack/react-query",
    ],
  },
  plugins: [
    tsConfigPaths(),
    // Eigen server-ingang met een nette foutpagina (src/server.ts).
    tanstackStart({ server: { entry: "server" } }),
    viteReact(),
    tailwindcss(),
    // Node-server voor in de container: `node .output/server/index.mjs`.
    nitro({ preset: "node-server" }),
  ],
});
