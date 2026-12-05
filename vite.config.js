import { Readable } from 'node:stream';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@lezer/')) return 'editor-parsers';
          if (/\/node_modules\/(?:@codemirror|codemirror)\//.test(id)) return 'editor-core';
        },
      },
    },
  },
  plugins: [react(), {
    name: 'studio-api',
    configureServer(server) {
      const env = { ...loadEnv(mode, server.config.root, 'STUDIO_'), ...process.env };
      server.middlewares.use('/api/studio', async (req, res) => {
        try {
          const { handleStudio } = await import('./server/studio.js');
          const url = new URL(req.url, 'http://localhost');
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
          const request = new Request(url, {
            method: req.method,
            headers: req.headers,
            ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
          });
          const response = await handleStudio(request, env);
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Studio could not start. Check the server dependencies.' }));
        }
      });
    },
  }],
}));
