import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function withBackendProxyDiagnostics(target: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    configure(proxy) {
      proxy.on('error', (_err, _req, res) => {
        if ('writeHead' in res && !res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              detail: `INVARIA backend at ${target} is unreachable. Start FastAPI on port 8000 (cd backend && uvicorn app.main:app --host 127.0.0.1 --port 8000).`,
            }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': withBackendProxyDiagnostics('http://127.0.0.1:8000'),
      '/health': withBackendProxyDiagnostics('http://127.0.0.1:8000'),
    },
  },
});
