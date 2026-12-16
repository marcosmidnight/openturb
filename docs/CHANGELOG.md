# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Admin panel at `/admin/`: video library with folders and uploads, visual player editor, embed loader (`/loader.js`), analytics with pitch retention, breakdowns by country/device/OS/browser/UTM/domain, funnel, best times and live viewers, A/B tests with confidence, conversion webhooks with revenue, allowed domains and audit log. See [admin.md](admin.md).
- `npm run panel:demo` starts the panel with simulated data.

### Removed
- Built-in interface languages and the `locale` option / `data-locale` attribute. The player no longer changes its texts based on the visitor's browser language; every visitor of a page sees the same player. Write your own texts with `messages` (or `data-messages`) and the text options in `config`.

## [0.1.0] - 2026-12-09

First public release.

### Player
- HLS (hls.js light, lazily loaded; native on iOS) and progressive MP4/WebM sources.
- Smart progress bar with C²-continuous surge curve and adaptive audience profile.
- Muted autoplay hook with optional teaser loop and page-interaction unmute.
- Resume prompt, timed content (headline, countdown hook, image, CTA, page reveal), chapters, captions, milestones.
- Locked timeline that undoes skips from keyboards and media keys.
- Script tag auto-mount, `<openturb-player>` web component and ES module API; Shadow DOM isolation; `::part` styling.

### Collector
- Zero-dependency Node.js collector on `node:sqlite` with dashboard, origin allow-list, HMAC session tokens, idempotent batches and rate limiting.
- Retention, play rate, watch time, completion, CTA clicks, daily series and source/campaign breakdowns.
