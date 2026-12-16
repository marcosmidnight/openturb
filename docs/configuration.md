# Configuration

Every option is optional. Pass them as `config` to `mount()`, as JSON in `data-config`, or from a JSON file with `data-config-url`. Invalid values are ignored and numbers are clamped to the ranges below, so configuration coming from a CMS or a database is always safe to render. Colors are hex (`#RGB`, `#RRGGBB` or `#RRGGBBAA`).

Texts marked *default text* fall back to the player's English texts when left empty. The player never switches texts by visitor language: write yours once and every visitor sees the same player.

## Appearance

| Option | Default | |
|---|---|---|
| `color` | `#C4F542` | Buttons, menus, CTA fallback and progress bar. |
| `colorEnd` | `#A3E635` | Second stop when `colorMode` is `gradient`. |
| `colorMode` | `solid` | `solid` or `gradient`. |
| `textColor` | `#0A0A0B` | Icons and labels on buttons. |
| `background` | `#000000` | Letterbox color behind the video. |
| `radius` | `12` | Corner radius, 0–40 px. |
| `maxWidth` | `0` | Max width in px (0 = fill the container). |
| `aspectRatio` | `16/9` | `16/9`, `9/16`, `4/3`, `3/4`, `1/1`. |
| `poster` | | Image shown before playback (not with `autoplay`). |
| `pauseImage` | | Image covering the video while paused. |
| `endImage` | | Image shown when the video ends. |

## Controls

| Option | Default | |
|---|---|---|
| `largePlay` | `true` | Big round play button in the middle. |
| `smallPlay` | `true` | Play/pause button in the control bar. |
| `pause` | `true` | Allow pausing at all. |
| `timeline` | `false` | Seek bar. When `false`, skip attempts from keyboards and media keys are undone. |
| `backward` / `forward` | `false` | ±10 s buttons (and allow seeking in that direction). |
| `showTime` | `false` | `1:23 / 12:00` label. |
| `volume` | `true` | Mute button and volume slider. |
| `fullscreen` | `true` | Fullscreen button. |
| `quality` | `true` | Quality menu (HLS with more than one rendition). |
| `speedControl` | `false` | Playback speed menu. |
| `pip` | `false` | Picture-in-picture button. |

## Smart progress bar

| Option | Default | |
|---|---|---|
| `progress` | `true` | Show the bar under the video. |
| `progressMode` | `surge` | `surge` (fast start, then linear) or `linear` (media time). |
| `progressSurgeSeconds` | `30` | Length of the fast window, 1–600 s. |
| `progressSurgeTarget` | `60` | Percent of the bar filled when the window ends, 1–99. |
| `progressAdaptive` | `true` | Blend in the audience profile sent by the collector. |
| `progressColor` | `""` | Bar color (empty = `color`). |
| `progressHeight` | `8` | 2–30 px. |
| `progressTrackOpacity` | `20` | Track opacity, 0–100. |

See [smart-progress.md](smart-progress.md) for the math.

## Muted autoplay hook

| Option | Default | |
|---|---|---|
| `autoplay` | `false` | Start muted with the “click to listen” card. |
| `autoplayTitle` / `autoplaySubtitle` | *default text* | Card texts. |
| `autoplayImage` | | Replace the card with your own image. |
| `autoplayColor` | `#0A0A0B` | Card text color. |
| `autoplayBackground` | `#C4F542` | Card background (alpha allowed). |
| `autoplayBorderWidth` | `1` | 0–12 px. |
| `autoplayFontSize` | `24` | 12–64 px (scales down on small players). |
| `autoplayPulse` / `autoplayPulseSeconds` | `true` / `3` | Gentle pulse animation and its period. |
| `autoplayInteraction` | `false` | Unmute on the first click or Enter/Space anywhere on the page. |
| `autoplayStart` / `autoplayEnd` | `0` / `0` | Loop the muted preview between these seconds (end 0 = full video). |

## Resume

| Option | Default | |
|---|---|---|
| `resume` | `false` | Ask returning visitors to continue or restart (after ≥ 2 s watched). |
| `resumeMessage`, `resumeContinue`, `resumeRestart`, `resumeFinished`, `resumeReplay` | *default text* | Prompt texts. |
| `resumeColor` / `resumeBackground` | `#0A0A0B` / `#C4F542` | Prompt colors. |

## Behaviour

| Option | Default | |
|---|---|---|
| `playbackRate` | `1` | Initial speed, 0.25–4. |
| `initialQuality` | `auto` | `auto`, `low`, `medium`, `high` (HLS start level). |
| `smartPause` | `false` | Pause while the tab is hidden, resume when it returns. |
| `loop` | `false` | Restart at the end. |
| `expandOnPlay` / `minimizeOnPause` | `false` | Remove `maxWidth` while playing. |
| `scrollOnPlay` / `scrollTarget` | `false` / `""` | Scroll the player (or a CSS selector) into view on play. |

## Captions and chapters

| Option | Default | |
|---|---|---|
| `captionsEnabled` | `false` | Add a captions track and toggle button. |
| `captionsVtt` | | Inline WebVTT text. |
| `captionsSrc` | | WebVTT URL (used when `captionsVtt` is empty; needs CORS). |
| `captionsLanguage` / `captionsLabel` | `en` / *default text* | Language tag and label of the single captions track. |
| `captionsDefault` | `true` | Show captions by default. |
| `chaptersEnabled` / `chapters` | `false` / `[]` | `[{ "title": "Offer", "at": 612 }]` adds a chapter menu. |

## Milestones

`markers: [{ "name": "pitch", "at": 540 }]` dispatches `openturb:milestone` once per page view when playback crosses each point. Use it to fire tracking pixels:

```js
document.addEventListener("openturb:milestone", (e) => {
  if (e.detail.name === "pitch") fbq("trackCustom", "ReachedPitch");
});
```

## Timed content

`overlays` is a list of items shown while `start ≤ position < end` (`end: 0` = until the end):

```json
{
  "id": "buy",
  "kind": "cta",
  "placement": "below",
  "text": "Get instant access",
  "url": "https://example.com/checkout",
  "start": 612,
  "end": 0,
  "newTab": false,
  "persist": true,
  "scroll": true,
  "pulse": true,
  "shadow": true,
  "color": "#0A0A0B",
  "background": "#C4F542",
  "fontSize": 20,
  "radius": 12,
  "padding": 16
}
```

| `kind` | |
|---|---|
| `headline` | Text block. |
| `hook` | Text with countdowns: `{5:00}` counts down from five minutes as the video plays. |
| `image` | Image (`image` URL), with `text` as alt text. |
| `cta` | Link button. Clicks are recorded as `click` events. |
| `reveal` | Shows page elements matching `selector` (e.g. your hidden checkout section). |

`placement` is `above`, `inside` (over the video) or `below`. `persist: true` keeps the item visible on later visits once revealed — useful so returning buyers don't have to re-watch to reach the button.

Any element on your page with `data-openturb-cta` also counts as a CTA click. With more than one player on the page, set its value to the player id: `<a data-openturb-cta="launch-vsl" href="/checkout">`.
