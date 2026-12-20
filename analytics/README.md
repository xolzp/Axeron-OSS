# Axeron Analytics

The Windows client in [src/analytics.ts](../src/analytics.ts) is opt-in. Only regular tabs can report. See [PRIVACY.md](../PRIVACY.md) for the fields, retention and user choices.

The [public website](https://xolzp.github.io/Axeron-OSS/) is served from the docs directory on GitHub Pages. It calls GET /online once per visible minute. GET /badge.svg returns a badge. Public responses may be cached for 30 seconds. Visitors to the website do not count as browser installations.

The [dashboard](https://axeron-analytics.axeron-xolzp.workers.dev/) has a public sign-in screen. GET /stats requires the ADMIN_KEY bearer secret. The dashboard keeps the key in memory only. The days parameter accepts 1, 7, 30 or 365. Daily, weekly and monthly counts are rolling unique installation counts. Charts show the maximum of ten-minute samples in each interval. The record is a sampled peak. Missing reports, repeat downloads and fabricated IDs affect accuracy. Do not use these estimates for billing.

## Deploy your own instance

Use a separate Cloudflare account or project and a recent Node.js installation. From the analytics directory run the following.

```powershell
npx wrangler@4 login
npx wrangler@4 d1 create my-browser-analytics
```

Change the worker name, D1 database name and database ID in wrangler.toml. Keep the binding DB. Change the allowed origin in worker.mjs and community.mjs and the repository ID in public/dashboard.js and docs/site.js. Replace the API host in src/analytics.ts, community.mjs and the README badge before building a fork. The Cloudflare account must have a workers.dev subdomain.

The website uses a separate read-only Worker. Set the service name in community.toml to match the main Worker. After deploying the main Worker, run `npx wrangler@4 deploy --config community.toml` and set the resulting public URL in docs/site.js. Only GET /online is available there. The Worker sends a fixed request to the counter service without copying visitor headers or query parameters.

```powershell
npx wrangler@4 d1 execute my-browser-analytics --remote --file=schema.sql --yes
npx wrangler@4 deploy
npx wrangler@4 secret put ADMIN_KEY
```

Use a unique random key of at least 32 characters from a password manager. Never put it in Git, the desktop app, a URL, or the public site. To rotate it, repeat the secret command and update your password manager. Check the response to unauthenticated /stats is 401. Sign in at the Worker root, then sign out when done. Use HTTPS only.

In GitHub Pages settings, publish the main branch's /docs directory. The public release filenames must match the download links. Enable the ten-minute scheduled trigger in the Worker config. It prunes inactive IDs and old samples, and records online counts. Check the Worker and D1 usage dashboards, especially rows read, writes and errors. The Worker rate limiter groups requests by the connecting IP at the edge. No IP is written to D1. The endpoint accepts anonymous reports, so rate limiting cannot guarantee accurate counts.

Run `node --test tests/analytics.cjs` from the built repository root to test without sending production reports. Use local Wrangler D1 for synthetic traffic. See [D1 setup](https://developers.cloudflare.com/d1/get-started/) and [Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/).
