import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const backendOrigin = (
    env.VITE_BACKEND_ORIGIN?.trim() || "http://127.0.0.1:8001"
  ).replace(/\/+$/, "");

  return {
    plugins: [tailwindcss(), reactRouter()],
    resolve: {
      tsconfigPaths: true,
    },
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      // This proxy is dev-only; production bundles use VITE_API_BASE_URL.
      proxy: {
        "/backend/api": {
          target: backendOrigin,
          changeOrigin: true,
        },
      },
    },
  };
});
