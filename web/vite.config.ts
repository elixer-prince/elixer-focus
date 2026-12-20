/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig, loadEnv } from "vite";

const resolvePath = (str: string) => path.resolve(__dirname, str);

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const { VITE_BASE_API_URL = "http://localhost:8000" } = loadEnv(
    mode,
    __dirname,
    "",
  );

  return {
    base: "/",
    build: { outDir: "dist" },
    plugins: [tailwindcss(), react()],
    resolve: {
      alias: {
        react: resolvePath("../node_modules/react"),
        "react-dom": resolvePath("../node_modules/react-dom"),
        "@": resolvePath("./src"),
      },
    },
    server: {
      proxy: {
        "/api": { target: VITE_BASE_API_URL, changeOrigin: true },
        "/sanctum": { target: VITE_BASE_API_URL, changeOrigin: true },
      },
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: ["./src/testing/setup.ts"],
      exclude: ["e2e/**", "node_modules/**"],
      coverage: {
        enabled: true,
        reporter: ["html"],
      },
    },
  };
});
