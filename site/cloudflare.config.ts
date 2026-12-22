// Cloudflare's settings for this folder. README.md, "Put it online", has the commands.
export default {
  worker: {
    name: 'plato-website',
    compatibilityDate: '2026-12-22',
    assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: '404-page' },
  },
};
