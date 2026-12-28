/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

import viteReact from "@vitejs/plugin-react";
import viteTsConfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";

const config = defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const tunnelHost = env.VITE_TUNNEL_URL
    ? new URL(env.VITE_TUNNEL_URL).hostname
    : undefined;

  return {
    plugins: [
      devtools({
        eventBusConfig: {
          port: Number(env.TANSTACK_DEVTOOLS_PORT ?? 42069),
        },
      }),
      viteTsConfigPaths({
        projects: ["./tsconfig.json"],
      }),
      tailwindcss(),
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
      }),
      viteReact(),
    ],
    server: {
      allowedHosts: tunnelHost ? [tunnelHost] : [],
      proxy: {
        "/api": {
          target: env.VITE_API_URL || "http://localhost:3000",
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: "jsdom",
    },
  };
});

export default config;
