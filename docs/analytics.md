# Analytics

The collector (`server/collector.mjs`) is a reference backend: one file, no dependencies, SQLite through `node:sqlite` (Node ≥ 22.13).

## Run it

```sh
npx openturb-collector
```

or with Docker, from a clone of the repository:

```sh
OPENTURB_ADMIN_TOKEN=$(openssl rand -hex 24) docker compose -f docker/compose.yaml up -d
```

Open `http://localhost:8787/dashboard` and sign in with the admin token (printed on first start when you don't set one). Put the collector behind HTTPS (Caddy, nginx, a platform load balancer) and point players at it:

```html
<div data-openturb-player="launch-vsl" data-src="…" data-tracking="https://stats.example.com"></div>
```

The collector also serves the player bundle at `/openturb.min.js`, so a single host can provide both.

## Environment

| Variable | Default | |
|---|---|---|
| `PORT` / `HOST` | `8787` / `0.0.0.0` | Listen address. |
| `OPENTURB_DB` | `data/openturb.sqlite` | Database file. |
| `OPENTURB_ORIGINS` | *(any)* | Comma-separated page origins allowed to report, e.g. `https://shop.example,https://lp.example`. **Set this in production.** |
| `OPENTURB_ADMIN_TOKEN` | generated | Bearer token for the dashboard and `/api`. |
| `OPENTURB_SECRET` | generated | HMAC key for session tokens. |
| `OPENTURB_TRUST_PROXY` | `0` | `1` to read the client IP from `X-Forwarded-For` (used for rate limiting only, never stored). |
| `OPENTURB_RETENTION_DAYS` | `0` | Delete sessions older than N days. |
| `OPENTURB_BASE` | | Path prefix when sharing a host, e.g. `/ot`. |

Generated secrets are stored in the database, so they survive restarts.

## Embed in your own server

```js
import http from "node:http";
import { createCollector } from "openturb/collector";

const collector = createCollector({ database: "stats.sqlite", base: "/ot", origins: ["https://shop.example"] });
http.createServer((req, res) => {
  if (req.url.startsWith("/ot/")) return collector.handle(req, res);
  // … your routes
}).listen(3000);
```

`collector.stats({ vsl, from, to, source, campaign })` returns the same object as `GET /api/stats`.

## Metrics

| Metric | Definition |
|---|---|
| Sessions | Page views with a mounted player. |
| Visitors | Distinct visitor ids (or sessions when the visitor is anonymous). |
| Plays / play rate | Sessions with any playback, and their share of sessions. Muted autoplay counts as a play once media advances. |
| Watch time | Seconds of media that actually advanced, divided by the playback rate. Seeking, buffering and throttled background tabs add nothing. |
| Avg. watched | Mean share of the video's 100 slices that each play covered. |
| Retention | For each slice, the share of plays whose watched ranges covered it. A replay covers a slice once. |
| Completion | Plays that watched the 95% slice. |
| Early exits | Plays with less than 10 s of watch time. |
| CTA clicks | Sessions with a `click` event (overlay CTAs or `[data-openturb-cta]` elements). |

These are browser signals: ad blockers, abrupt closes and automation can affect them. They are measurements of playback, not proof of human attention.

## Privacy

- No cookies. No IP address is stored. The `User-Agent` header is stored for debugging.
- A random visitor id is kept in `localStorage` (`openturb-device`) unless `tracking.rememberVisitor` is `false`.
- Undelivered event batches are journaled in `localStorage` for up to 23 hours and retried on the next visit.

Depending on your jurisdiction (GDPR, LGPD, ePrivacy), storing a visitor id may require consent; set `rememberVisitor: false` until consent is given, or mount the player only after it.

## Security notes

- Session tokens are HMAC-bound to the session id; events can only be appended to a session by the page that opened it.
- Events are deduplicated by `(session, seq)`, capped at 60 per request and 20,000 per session; bodies are capped at 64 KB; public endpoints are rate limited per IP.
- Without `OPENTURB_ORIGINS`, any page can report to your collector. Anyone can still forge plausible events from a script — treat analytics as directional data, not as billing evidence.
