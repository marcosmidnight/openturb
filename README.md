<div align="center">

<img src="brand/readme/hero.svg" alt="OpenTurb: the open-source video sales letter player" width="100%">

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js ≥ 22.13](https://img.shields.io/badge/node-%E2%89%A5%2022.13-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Runtime dependencies: 1](https://img.shields.io/badge/runtime%20deps-1%20(hls.js)-brightgreen)](package.json)
[![Live demo](https://img.shields.io/badge/demo-live-ff5a1f)](https://marcos-midnight.github.io/openturb/)

**[Live demo](https://marcos-midnight.github.io/openturb/)** ·
[Options](docs/configuration.md) ·
[API](docs/api.md) ·
[Analytics](docs/analytics.md) ·
[Admin panel](docs/admin.md)

</div>

---

Your offer can be great. But if people leave in the first minute, they never hear it.

A video sales letter is a long video that sells. Generic players are built for watching: a seek bar that shows how long the pitch is, autoplay that browsers block, a viewer who skips straight to the price. Every one of those leaks money you already paid for in traffic.

OpenTurb is a player built for **keeping people watching until the offer**. It packs the techniques direct-response marketers rely on into one dependency-light script you own: no monthly fee, no vendor lock-in, no third party reading your audience data.

```html
<script src="https://cdn.jsdelivr.net/npm/openturb/dist/openturb.min.js" defer></script>

<div data-openturb-player="launch-vsl"
     data-src="https://cdn.example.com/launch/master.m3u8"
     data-config='{"autoplay": true}'></div>
```

> [!TIP]
> That's it. HLS or MP4, any CDN, any page builder that accepts HTML (WordPress, Webflow, Framer, Elementor…).

<p align="center"><img src="brand/readme/player.png" alt="OpenTurb landing page with the player showing the muted autoplay hook" width="820"></p>

---

## How it works

**Built around attention, not playback**
Every default is chosen for one job: getting the viewer from the first second to the offer.

**You own everything**
The player is a script on your page. The analytics run on your server. The video stays on your CDN.

**Measured honestly**
Watch time counts only media that actually played. You see where people really leave, and the player can adapt to it.

---

## Features

<img src="brand/readme/feature-01-progress.svg" alt="01 · Smart Progress Bar: Feels short at the start, lands exactly at 100%." width="100%">

Most viewers decide to stay or leave in the first seconds. The progress bar fills fast while they decide, then glides to exactly 100%, and the join is mathematically invisible ([how it works](docs/smart-progress.md)). With the collector, the curve **adapts to where your real audience drops**.

<img src="brand/readme/feature-02-hook.svg" alt="02 · Muted Autoplay Hook: Starts silent. One click to listen." width="100%">

Browsers block autoplay with sound, so the video starts muted behind a pulsing *"Your video has started, click to listen"* card. One click restarts from 0:00 with sound, so nobody misses the opening. You can also unmute on any page interaction, or loop a short teaser window.

<img src="brand/readme/feature-03-resume.svg" alt="03 · Resume Prompt: Returning visitors pick up where they left off." width="100%">

Returning visitors choose *continue* or *start over*. People who already finished are offered a replay.

<img src="brand/readme/feature-04-timed.svg" alt="04 · Timed Content: CTAs and headlines on the exact second." width="100%">

Headlines, countdown hooks (`Offer ends in {5:00}`), images and CTA buttons at exact seconds, above, over or below the video. **Reveal** your page's own checkout section when the pitch begins, and keep it revealed on later visits.

<img src="brand/readme/feature-05-locked.svg" alt="05 · Locked Narrative: Nobody skips to the price." width="100%">

Every control is optional. Hide the seek bar and OpenTurb also undoes skip-ahead attempts from keyboards, media keys and OS controls. The story plays in the order you wrote it.

<img src="brand/readme/feature-06-analytics.svg" alt="06 · Honest Analytics: Real watch time. Your server. No cookies." width="100%">

Seeks are not views, replays don't inflate retention, and tab throttling is detected. A self-hosted collector with a dashboard and zero dependencies gives you sessions, play rate, watch time, completion, CTA clicks and a second-by-second retention curve, broken down by source and campaign.

<img src="brand/readme/feature-07-streaming.svg" alt="07 · Streaming Done Right: HLS that starts fast on any connection." width="100%">

hls.js with a bandwidth-seeded first segment, resolution capping and a quality menu; native HLS on iOS; plain MP4/WebM anywhere. hls.js is only loaded for HLS sources.

<img src="brand/readme/feature-08-dropin.svg" alt="08 · Drop-in & Isolated: One tag. Your CSS stays out of the player." width="100%">

Script tag, `<openturb-player>` web component or ES module. Shadow DOM keeps your page's CSS out and the player's CSS in. Multiple players per page, including ones added later by SPA routers or popups.

<img src="brand/readme/feature-09-a11y.svg" alt="09 · Accessible by Default: Keyboard, captions, chapters, reduced motion." width="100%">

Keyboard operable, labelled controls and `prefers-reduced-motion` support. Captions from inline WebVTT or a URL, a chapter menu, picture-in-picture, a speed menu and ±10 s buttons, each one optional. Controls hide themselves while the video plays and the pointer rests.

<img src="brand/readme/feature-10-events.svg" alt="10 · Conversion Events: Fire your pixel at the moments that matter." width="100%">

`openturb:event`, `openturb:milestone` and `onEvent` let you fire Meta Pixel, GA4 or any tag at the moments you choose: play, 50% watched, CTA click, completion. Add `data-openturb-cta` to any button on your page and its clicks count as conversions in the dashboard.

<img src="brand/readme/feature-11-delivery.svg" alt="11 · No Lost Views: Closed tabs and flaky networks don't erase data." width="100%">

Events go out in batches while the page is open and with `sendBeacon` when it hides or closes. Anything that could not be delivered is kept in `localStorage` and replayed on the visitor's next page view. The collector deduplicates by sequence number, requests skip the CORS preflight, and failed sessions retry with backoff.

<img src="brand/readme/feature-12-safe.svg" alt="12 · Safe Configuration: Options from any CMS can't break your page." width="100%">

Every option is validated: numbers are clamped, unknown values fall back to defaults, and `javascript:` URLs are dropped. Load options from a JSON file with `data-config-url`, use `preview: true` in page editors (no storage, no tracking, no side effects) and style the player from outside with `::part()`.

### Also included

| | |
|---|---|
| **Pause and end screens** | Cover the video with your own image when it is paused or finished, for example the offer. |
| **Countdown hooks** | `"Offer ends in {5:00}"` counts down while the video plays. |
| **Persistent reveals** | A section revealed by the video stays visible on later visits, and can scroll into view. |
| **Teaser loop** | Loop a short window of the video while it is muted (`autoplayStart` / `autoplayEnd`), or use your own image as the autoplay card. |
| **Smart pause** | Pause while the tab is hidden and continue when the visitor comes back. |
| **Expand on play** | Grow the player to full width on play and shrink it again on pause, or scroll it into view. |
| **Any format** | 16:9, 9:16 for vertical video, 4:3, 3:4 and 1:1, with a solid or gradient accent color. |
| **Safe resume** | Saved positions are ignored if you replace the video with one of a different length. |
| **Stable progress** | The adaptive curve is fixed when playback starts, so the bar never jumps, and it never trusts the audience more than 75%. |
| **Your own texts** | The player has one set of interface texts that you can rewrite per embed. It never changes them by visitor. |

---

## Works with

HLS · MP4 · WebM · Bunny · Cloudflare Stream · S3 + CloudFront · Mux · your own server · any page builder that accepts HTML

---

## Install

### Script tag (CDN)

```html
<script src="https://cdn.jsdelivr.net/npm/openturb/dist/openturb.min.js" defer></script>
<div data-openturb-player="my-vsl" data-src="/vsl/master.m3u8" style="aspect-ratio:16/9"></div>
```

Every `[data-openturb-player]` element is mounted automatically, including ones added later.

<details>
<summary><b>All <code>data-*</code> attributes</b></summary>

| Attribute | |
|---|---|
| `data-openturb-player` | Stable id of the video (scopes resume, reveals and analytics). |
| `data-src` | HLS manifest (`.m3u8`) or MP4/WebM URL. |
| `data-type` | `hls` or `file` when the URL has no extension. |
| `data-config` | JSON [options](docs/configuration.md). |
| `data-config-url` | URL of a JSON file with options (merged under `data-config`). |
| `data-messages` | JSON with your own interface texts, e.g. `{"watch":"Assistir ao vídeo"}`. |
| `data-tracking` | Collector URL, e.g. `https://stats.example.com`. |
| `data-campaign`, `data-source` | Labels stored with each session (default: `utm_campaign`, `utm_source`). |
| `data-duration` | Duration in seconds, if you want to skip waiting for metadata. |

</details>

### Web component

```html
<openturb-player video-id="my-vsl" src="/vsl/master.m3u8" config='{"resume":true}'></openturb-player>
```

### npm

```sh
npm install openturb
```

```ts
import { mount } from "openturb";

const player = await mount(document.querySelector("#vsl")!, {
  id: "launch-vsl",
  src: "https://cdn.example.com/launch/master.m3u8",
  config: {
    autoplay: true,
    timeline: false,
    progressSurgeSeconds: 40,
    overlays: [
      { id: "buy", kind: "cta", text: "Get instant access", url: "/checkout", start: 612, placement: "below", pulse: true },
    ],
  },
  tracking: { endpoint: "https://stats.example.com" },
  onEvent: (e) => e.type === "click" && fbq("track", "InitiateCheckout"),
});

player.seek(30);   // also: play(), pause(), destroy(), video, config
```

Full reference: [JavaScript API](docs/api.md) · [all options](docs/configuration.md).

---

## Analytics

The collector is a single Node.js file (≥ 22.13) with **no dependencies**. It stores sessions in SQLite, serves the dashboard and computes the adaptive progress profile.

```mermaid
flowchart LR
    page["Your page<br/>OpenTurb player"] -- "POST /sessions<br/>POST /events" --> collector["Collector<br/>(Node.js)"]
    collector --> db[("SQLite")]
    collector -- "adaptive progress profile" --> page
    collector --> ui["/dashboard<br/>/admin"]
```

```sh
npx openturb-collector                   # http://localhost:8787/dashboard
# or, from a clone
docker compose -f docker/compose.yaml up -d
```

Then add `data-tracking="https://your-collector"` to the player.

**What you get:** sessions and unique visitors, play rate, average watch time and percent watched, completion, early exits (under 10 s), CTA clicks and click rate, a second-by-second retention curve, a daily series, and breakdowns by source and campaign. UTM parameters (`utm_source`, `utm_campaign`, `utm_medium`, `utm_content`, `utm_term`, `utm_id`) are read from the page automatically.

> [!IMPORTANT]
> Without `OPENTURB_ORIGINS`, any page can report to your collector. Set it in production.

<details>
<summary><b>Environment variables</b></summary>

| Setting | |
|---|---|
| `OPENTURB_ADMIN_TOKEN` | Bearer token for the dashboard and `/api` (generated and printed when unset). |
| `OPENTURB_ORIGINS` | Pages allowed to report, e.g. `https://offer.example.com`. |
| `OPENTURB_SECRET` | Signs session tokens (HMAC), so events can't be injected into other sessions. |
| `OPENTURB_RETENTION_DAYS` | Delete sessions older than N days automatically. |
| `OPENTURB_BASE` | Serve under a path prefix, e.g. `/ot`. |
| `OPENTURB_TRUST_PROXY` | Read the client IP from `X-Forwarded-For`. It is used for rate limiting only and never stored. |

All options: [docs/analytics.md](docs/analytics.md).

</details>

The collector also serves the player script at `/openturb.min.js` and a `/health` endpoint for uptime checks.

<p align="center"><img src="site/public/dashboard.png" alt="OpenTurb dashboard with sample data" width="820"></p>

> [!NOTE]
> Try it without installing anything: the [metrics demo](https://marcos-midnight.github.io/openturb/metrics/) shows the real dashboard with simulated visits to the example VSL (`npm run metrics` regenerates it).

See [analytics](docs/analytics.md) and the [wire protocol](docs/tracking-protocol.md) if you want to write your own backend.

### Admin panel

The collector also serves a full admin panel at **`/admin/`**, signed in with `OPENTURB_ADMIN_TOKEN`: a video library with uploads and folders, a visual player editor with live preview, a one-line embed loader (`/loader.js`) so changes apply without re-embedding, analytics broken down by country, device, browser and UTM, A/B tests with statistical confidence, conversion webhooks with revenue, and allowed domains with an audit log.

```sh
npm run panel:demo     # http://localhost:8787/admin with 30 days of simulated data
```

> [!TIP]
> The demo panel signs in with the token `demo`.

Full guide: [docs/admin.md](docs/admin.md).

---

## What it doesn't do

**It doesn't track people.** No cookies, no IP addresses stored, no fingerprinting. A random visitor id lives in `localStorage` so returning visitors count once; turn it off with `tracking.rememberVisitor: false`.

**It doesn't host your video.** OpenTurb is the player and the analytics. You bring the file, on any CDN.

**It doesn't lock you in.** MIT licensed, self-hosted, and the [tracking protocol](docs/tracking-protocol.md) is documented. OpenTurb is not affiliated with any commercial VSL platform.

---

## Browser support

| <img src="https://cdn.jsdelivr.net/gh/alrra/browser-logos@main/src/chrome/chrome_48x48.png" width="24" alt=""><br>Chrome | <img src="https://cdn.jsdelivr.net/gh/alrra/browser-logos@main/src/edge/edge_48x48.png" width="24" alt=""><br>Edge | <img src="https://cdn.jsdelivr.net/gh/alrra/browser-logos@main/src/firefox/firefox_48x48.png" width="24" alt=""><br>Firefox | <img src="https://cdn.jsdelivr.net/gh/alrra/browser-logos@main/src/safari/safari_48x48.png" width="24" alt=""><br>Safari |
|:---:|:---:|:---:|:---:|
| 90+ | 90+ | 90+ | 14+ (iOS included) |

HLS uses Media Source Extensions where available and native playback on iOS.

## Documentation

| Guide | |
|---|---|
| [Configuration](docs/configuration.md) | Every player option, its range and default. |
| [JavaScript API](docs/api.md) | `mount()`, the player instance, events and the web component. |
| [Smart progress](docs/smart-progress.md) | How the progress curve works and adapts to your audience. |
| [Analytics](docs/analytics.md) | Running the collector and reading the dashboard. |
| [Admin panel](docs/admin.md) | Video library, editor, embeds, A/B tests and conversions. |
| [Tracking protocol](docs/tracking-protocol.md) | The wire format, to write your own backend. |

## Project structure

<details>
<summary><b>Folders and files</b></summary>

```
src/        player source (TypeScript)
server/     collector (Node.js, no dependencies), dashboard and admin/ panel
site/       demo site and metrics page (deployed to GitHub Pages)
docs/       documentation, changelog and third-party notices
examples/   minimal HTML pages using the build
tests/      unit and collector tests; e2e/ browser tests
scripts/    demo media, metrics, panel demo and brand image generators
brand/      logo, banners and README images
docker/     Dockerfile and compose.yaml for the collector
.github/    CI, contributing guide, security policy, code of conduct
vite.config.ts   all builds: site (default), --mode lib, --mode embed
```

Build output (`dist/`, `site-dist/`) and local demo data (`data/`) are generated and not committed.

</details>

## Development

```sh
npm install
npm run dev          # site + playground with hot reload
npm run typecheck    # TypeScript checks
npm test             # unit and collector tests
npm run test:e2e     # browser tests (needs: npx playwright install chromium)
npm run build        # dist/openturb.js, dist/openturb.min.js, types
npm run build:site   # site-dist/ (the GitHub Pages site)
npm run collector    # run the collector from the clone
npm run panel:demo   # admin panel with simulated data
```

<details>
<summary><b>Regenerating demo assets</b></summary>

```sh
npm run media        # demo video (needs ffmpeg; SRC=clip.mp4 to use your own)
npm run metrics      # metrics demo page
npm run banners      # README banners (brand/readme/*.svg)
npm run build:site && npm run brand   # PNG banners and screenshots (after npm run metrics)
```

</details>

## Contributing

Bug reports, docs and code are welcome. Read [CONTRIBUTING.md](.github/CONTRIBUTING.md) before opening a pull request, and see the [changelog](docs/CHANGELOG.md) for what changed.

> [!CAUTION]
> Please don't report security issues in public issues. Follow [SECURITY.md](.github/SECURITY.md) instead.

---

<div align="center">

**OpenTurb** · Keep them watching until the offer.

[MIT](LICENSE) · Created by [MarcosMidnight.com](https://marcosmidnight.com)

[marsantosandr@icloud.com](mailto:marsantosandr@icloud.com) · [WhatsApp +55 82 9908-3115](https://wa.me/558299083115)
<br><sub>The CDN build bundles <a href="https://github.com/video-dev/hls.js">hls.js</a> (Apache-2.0), see <a href="docs/THIRD_PARTY_NOTICES.md">THIRD_PARTY_NOTICES.md</a>.</sub>

</div>
