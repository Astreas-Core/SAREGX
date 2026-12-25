import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { searchJioSaavn, resolveJioSaavnTrack, getJioSaavnById, decryptJioSaavnUrl } from './api/_saavn.js';

function attachSaavnMiddleware(middlewares) {
  middlewares.use('/api/saavn-search', async (req, res, next) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const q = url.searchParams.get('q') || '';
      const count = Number(url.searchParams.get('n') || 25);
      const quality = url.searchParams.get('quality') || 'high';
      if (!q.trim()) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Missing query' }));
        return;
      }
      const tracks = await searchJioSaavn(q, count, quality);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(tracks));
    } catch (err) {
      next(err);
    }
  });

  middlewares.use('/api/saavn-stream', async (req, res, next) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const quality = url.searchParams.get('quality') || 'high';
      const id = url.searchParams.get('id');
      if (id) {
        const track = await getJioSaavnById(id, quality);
        res.statusCode = track ? 200 : 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(track || { error: 'Track ID not found on JioSaavn' }));
        return;
      }
      const encrypted = url.searchParams.get('encrypted');
      if (encrypted) {
        const streamUrl = decryptJioSaavnUrl(encrypted, quality);
        res.statusCode = streamUrl ? 200 : 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(streamUrl ? { streamUrl } : { error: 'Invalid encrypted media URL' }));
        return;
      }
      const title = url.searchParams.get('title') || '';
      const artist = url.searchParams.get('artist') || '';
      if (!title.trim()) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Missing title' }));
        return;
      }
      const track = await resolveJioSaavnTrack(title, artist, quality);
      res.statusCode = track ? 200 : 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(track || { error: 'Track not found on JioSaavn' }));
    } catch (err) {
      next(err);
    }
  });
}

function localSaavnPlugin() {
  return {
    name: 'local-saavn-api',
    configureServer(server) {
      attachSaavnMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachSaavnMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), localSaavnPlugin()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/ },
            { name: 'firebase-core', test: /[\\/]node_modules[\\/]@?firebase[\\/](app|auth|util|component|logger)[\\/]/ },
            { name: 'firebase-firestore', test: /[\\/]node_modules[\\/]@?firebase[\\/]firestore[\\/]/ },
            { name: 'icons', test: /[\\/]node_modules[\\/]lucide-react[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://saregx.vercel.app',
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
