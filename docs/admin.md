# Admin panel

The collector serves a full admin panel at **`/admin/`**. Sign in with the `OPENTURB_ADMIN_TOKEN` (printed on start when unset). It has no build step and no dependencies: it is plain ES modules in `server/admin/`.

```bash
npx openturb-collector          # http://localhost:8787/admin
npm run panel:demo              # demo with 30 days of simulated data, token "demo"
```

## What it does

| Area | Functions |
| --- | --- |
| **Videos** | Library with folders, search, upload (stored in `OPENTURB_MEDIA`) or external URL (MP4/HLS), duplicate, move, trash with restore, top videos. Videos that report to the collector but are not registered are listed so you can register them. |
| **Editor** | Style, smart progress, smart autoplay, headlines, action buttons (CTA), page reveal, resume prompt, chapters, captions, poster, player texts, pixels, milestones, playback options. Preview updates live; `Cmd/Ctrl+S` saves; settings can be copied from another video. |
| **Embed** | `loader.js` snippet (with `<head>` preload), iframe at `/embed/:id`. Changes take effect without re-embedding. |
| **Analytics** | Retention curve with frame preview and pitch line; breakdowns by country, device, OS, browser, UTM and domain; comparison with another video or previous period; daily summary; funnel; best times heatmap; live viewers; CSV export; metric reset. |
| **A/B tests** | Split traffic between videos with weights, results per variant with statistical confidence, declare a winner (all traffic goes to it), pause and end. |
| **Conversions** | Webhook per platform (`/webhooks/conversions/:key?platform=name`), attribution by session ID (`sck` parameter by default) appended to checkout links, revenue per currency, sales list. Refunds and pending payments are ignored; duplicates are recorded once. |
| **Security** | Allowed domains (sessions from other origins are refused), detected origins, audit log. |
| **Settings** | Default currency, collector info, API reference. |

## Metrics

- **Views / unique views**: player loads (unique per device).
- **Plays / play rate**: started playback; unique plays ÷ unique views.
- **Engagement**: average share of the video watched by those who played.
- **Pitch retention**: share of players who reached the pitch time (set per video, or from the CTA start).
- **Clicks / click rate, conversions / conversion rate, revenue**.
- **Watch time, average watch time, completion rate**.

Country comes from CDN headers (`CF-IPCountry`, `CloudFront-Viewer-Country`, `X-Vercel-IP-Country`, `X-Country-Code`) and falls back to the region of the browser language.

## Embedding a registered video

```html
<div data-openturb-video="vsl-principal"></div>
<script src="https://collector.example/loader.js" defer></script>
```

For an A/B test use `data-openturb-ab="TEST_ID"`. Mark checkout links with `data-openturb-checkout` so the session ID and page UTMs are appended.

## Environment

| Variable | Default | |
| --- | --- | --- |
| `OPENTURB_MEDIA` | `<database dir>/media` | Where uploads are stored. |
| `OPENTURB_MAX_UPLOAD_MB` | `2048` | Upload size limit. |
| `OPENTURB_PUBLIC_URL` | request origin | Public URL used in embed snippets and webhook URLs. |
