import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const APP_BRIDGE_SCRIPT_TAG =
  '<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>';

function shopifyAppBridgePlugin(apiKey) {
  const cleanKey = (apiKey || '').trim();
  return {
    name: 'shopify-app-bridge-inject',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!cleanKey) {
          return html.replace('<!--shopify-app-bridge-->', '');
        }
        const metaTag = `<meta name="shopify-api-key" content="${cleanKey.replace(/"/g, '&quot;')}" />`;
        const isEmbeddedDevRequest = Boolean(
          ctx?.server &&
            typeof ctx.originalUrl === 'string' &&
            /[?&]embedded=1(?:&|$)/.test(ctx.originalUrl)
        );

        // In production builds, emit a placeholder so backend/src/app.js injects
        // the synchronous first <script> tag ONLY for iframe / ?embedded=1 requests.
        if (!ctx?.server) {
          return html.replace(
            '<!--shopify-app-bridge-->',
            `${metaTag}\n    <!--shopify-app-bridge-script-->`
          );
        }

        // In Vite dev mode, only inject App Bridge when ?embedded=1 is present,
        // placing it as the very first <script> tag (before @vite/client).
        let nextHtml = html.replace('<!--shopify-app-bridge-->', metaTag);
        if (isEmbeddedDevRequest) {
          nextHtml = nextHtml.replace(
            /<head([^>]*)>/i,
            `<head$1>\n    ${metaTag}\n    ${APP_BRIDGE_SCRIPT_TAG}`
          );
          // Remove duplicate metaTag emitted by the placeholder replacement
          nextHtml = nextHtml.replace(`\n    ${metaTag}`, '');
          const firstMetaIdx = nextHtml.indexOf(metaTag);
          const secondMetaIdx = nextHtml.indexOf(metaTag, firstMetaIdx + 1);
          if (secondMetaIdx !== -1) {
            nextHtml =
              nextHtml.slice(0, secondMetaIdx) +
              nextHtml.slice(secondMetaIdx + metaTag.length);
          }
        }
        return nextHtml;
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), shopifyAppBridgePlugin(env.VITE_SHOPIFY_API_KEY)],
    server: {
      port: 5173,
      strictPort: true,
      headers: {
        'Content-Security-Policy':
          'frame-ancestors https://admin.shopify.com https://*.myshopify.com;',
      },
      proxy: {
        '/api': {
          target: env.VITE_DEV_PROXY_TARGET || 'http://localhost:4000',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
