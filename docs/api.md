# JavaScript API

```ts
import { mount, mountAll, mountElement, defineElement, normalizeConfig, visualProgress, messages, defaultMessages, VERSION } from "openturb";
```

The CDN build exposes the same functions on `window.OpenTurb`.

## `mount(element, options): Promise<OpenTurbPlayer>`

Renders a player in `element`'s shadow root. Resolves when the player is interactive (after media metadata when `duration` is not given).

| Option | Type | |
|---|---|---|
| `id` | `string` | **Required.** Stable id of the video. |
| `src` | `string` | **Required.** HLS manifest or MP4/WebM URL. |
| `type` | `"hls" \| "file"` | Force the source type. |
| `title` | `string` | Accessible name of the video. |
| `duration` | `number` | Seconds. Read from the media when omitted. |
| `config` | `Partial<PlayerConfig>` | See [configuration](configuration.md). |
| `messages` | `Partial<Messages>` | Your own interface texts (button labels, status messages). |
| `tracking` | `{ endpoint, campaign?, source?, rememberVisitor? } \| false` | Send analytics to a collector. |
| `onEvent` | `(event: PlayerEvent) => void` | Every playback event, with or without a collector. |
| `preview` | `boolean` | For editors: no storage, no tracking, no page side effects. |

```ts
type OpenTurbPlayer = {
  video: HTMLVideoElement;   // the underlying element
  config: PlayerConfig;      // normalized configuration
  play(): void;
  pause(): void;
  seek(seconds: number): void; // allowed even when the timeline is locked
  destroy(): void;             // stops, flushes analytics, removes listeners
};
```

## Events

| Event (bubbles from the host element) | `detail` |
|---|---|
| `openturb:event` | `{ id, type, position }` for every playback event |
| `openturb:milestone` | `{ id, name, position }` when a `markers` point is crossed |
| `openturb:session` | `{ id, session }` when the collector opened a session |

`PlayerEvent.type` is one of `ready`, `play`, `resume`, `pause`, `seek`, `buffer`, `heartbeat`, `ratechange`, `ended`, `exit`, `hidden`, `visible`, `click`, `error`. Ranged events carry `from`/`to` (media seconds) and `elapsed` (seconds of real playback).

## Auto-mounting

- `mountAll(root = document)` mounts every `[data-openturb-player]` in `root`.
- `mountElement(el)` mounts one element from its attributes (idempotent).
- `defineElement(name = "openturb-player")` registers the web component.

The CDN script calls all three for you and watches the DOM for new players.

## Styling from outside

The shadow root exposes parts: `::part(player)`, `::part(controls)`, `::part(progress)`, `::part(cta)`.

```css
openturb-player::part(player) { box-shadow: 0 30px 60px -30px #0008; }
```

## Interface texts

The player ships with one set of English texts. It never picks texts from the visitor's browser language: everyone who opens your page sees the same player. To show it in another language, write the texts once in the embed:

```ts
await mount(el, {
  id: "launch-vsl",
  src: "/vsl/master.m3u8",
  messages: { watch: "Assistir ao vídeo", continueVideo: "Continuar vídeo", replay: "Assistir novamente" },
  config: { autoplayTitle: "Seu vídeo já começou", autoplaySubtitle: "Clique para ouvir" },
});
```

With the script tag, use `data-messages='{"watch":"Assistir ao vídeo"}'`. `defaultMessages` lists every key and its English text.
