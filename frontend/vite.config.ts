import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const backendOrigin = env.VITE_BACKEND_ORIGIN || "http://localhost:8001";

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
        "/backend": {
          target: backendOrigin,
          changeOrigin: true,
        },
      },
    },
  };
});
