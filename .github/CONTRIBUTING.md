# Contributing

Thanks for helping make OpenTurb better! Bug reports, translations, docs and code are all welcome.

## Setup

```sh
git clone https://github.com/marcos-midnight/openturb && cd openturb
npm install
npm run dev        # site + playground at http://localhost:5173
```

Node.js 22.13+ is required (the collector uses `node:sqlite`).

## Before opening a pull request

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium && npm run test:e2e
```

- Keep the core dependency-free (hls.js is the only runtime dependency) and the ES build small; check `dist/` sizes in the build output.
- Every config option must be validated in `normalizeConfig` and documented in `docs/configuration.md`.
- User-facing strings go in `src/messages.ts` (one English set; site owners override them per embed).
- Respect `prefers-reduced-motion` and keyboard users for anything interactive.
- Analytics changes must keep the [tracking protocol](../docs/tracking-protocol.md) backwards compatible, or bump it clearly in the changelog.
- Add a test for bug fixes. Unit tests live in `tests/`, browser tests in `tests/e2e/`.

## Commit style

Short imperative subject (`Fix resume prompt on finished videos`), details in the body if needed. Add an entry under *Unreleased* in [`docs/CHANGELOG.md`](../docs/CHANGELOG.md) for user-visible changes.

By contributing you agree that your contributions are licensed under the MIT License.
