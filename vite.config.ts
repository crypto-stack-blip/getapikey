import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const PROXY_TARGET = 'http://127.0.0.1:8789';

/* Some clients join the base URL and path with two slashes (http://host//v1/models). */
function normalizeSlashes(): Plugin {
  return {
    name: 'arc-normalize-slashes',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          const [pathPart, ...rest] = req.url.split('?');
          const clean = pathPart.replace(/\/{2,}/g, '/');
          req.url = [clean, ...rest].join('?');
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [normalizeSlashes(), react()],
  server: {
    host: '127.0.0.1',
    port: 8788,
    proxy: {
      '/api': PROXY_TARGET,
      '/v1': PROXY_TARGET,
      '/models': PROXY_TARGET,
      '/chat/completions': PROXY_TARGET,
    },
  },
});
