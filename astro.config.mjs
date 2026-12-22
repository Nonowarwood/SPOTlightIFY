// @ts-check
import { defineConfig } from 'astro/config';

/** /api/now-playing is a Cloudflare Pages Function, which `astro dev` can't
 *  run: in dev, forward it to the live site. Not used by `astro build`. */
/** @type {import('astro').AstroIntegration} */
const nowPlayingDevRelay = {
  name: 'now-playing-dev-relay',
  hooks: {
    'astro:server:setup': ({ server }) => {
      /** @type {import('vite').Connect.NextHandleFunction} */
      const handle = async (_req, res) => {
        try {
          const upstream = await fetch('https://spotlightify.pages.dev/api/now-playing', { cache: 'no-store' });
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store');
          res.end(await upstream.text());
        } catch {
          res.statusCode = 502;
          res.end('{"isPlaying":false}');
        }
      };
      // Astro's trailingSlash: 'always' check answers the slash-less path
      // before any middleware, so in dev the player calls /api/now-playing/.
      server.middlewares.use('/api/now-playing/', handle);
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://spotlightify.pages.dev',
  output: 'static',
  trailingSlash: 'always',
  server: { port: 5182 },
  // Its pill sits on top of the player bar; the mockup reads better without.
  devToolbar: { enabled: false },
  integrations: [nowPlayingDevRelay],
});
