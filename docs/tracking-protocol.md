# Tracking protocol

Write your own backend (serverless function, PHP, your data warehouse) by implementing two endpoints. All requests are `POST` with a JSON body sent as `Content-Type: text/plain;charset=UTF-8` so browsers skip the CORS preflight; parse the body as JSON regardless of the header. Respond with `Access-Control-Allow-Origin` for the page origin.

## `POST {endpoint}/sessions`

Sent once per page view, after media metadata is known.

```json
{
  "vsl": "launch-vsl",
  "duration": 612.4,
  "traffic": { "utm_source": "meta", "utm_campaign": "bf" },
  "campaign": "bf",
  "source": "meta",
  "device_id": "3f0c…",
  "referrer": "https://l.facebook.com/",
  "page_url": "https://shop.example/offer",
  "screen_width": 390, "screen_height": 844, "pixel_ratio": 3,
  "language": "pt-BR",
  "player_version": "0.1.0"
}
```

Respond `200`:

```json
{
  "session": "b3c1…",
  "token": "opaque string",
  "started_at": "2026-12-09T17:00:00.000Z",
  "progress_profile": { "surgeSeconds": 42, "targetPercent": 66.5, "samples": 840, "duration": 612.4 }
}
```

`progress_profile` is optional (`null` to disable). `started_at` aligns event timestamps with your clock. On any non-2xx response the player retries with exponential backoff (1 s … 60 s) and keeps events queued.

## `POST {endpoint}/events`

Batches of at most 60 events, sent with `fetch(keepalive)` while the page is open and with `navigator.sendBeacon` when it is hidden or closed. **The same events may arrive more than once** (beacons are never acknowledged, and undelivered batches are replayed on the next visit): deduplicate by `(session, seq)`.

```json
{
  "session": "b3c1…",
  "token": "opaque string",
  "attempt_id": "uuid",
  "delivery_mode": "fetch | beacon | recovery",
  "player_version": "0.1.0",
  "events": [
    { "seq": 0, "type": "ready", "position": 0, "elapsed": 0, "playback_rate": 1, "at": "2026-12-09T17:00:00.120Z" },
    { "seq": 1, "type": "play", "position": 0, "elapsed": 0, "playback_rate": 1, "at": "…" },
    { "seq": 2, "type": "heartbeat", "position": 15, "from": 0, "to": 15, "elapsed": 15, "playback_rate": 1, "at": "…" }
  ]
}
```

| Field | |
|---|---|
| `seq` | Per-session sequence, starts at 0. |
| `type` | `ready`, `play`, `resume`, `pause`, `seek`, `buffer`, `heartbeat`, `ratechange`, `ended`, `exit`, `hidden`, `visible`, `click`, `error`. |
| `position` | Media position at the event, seconds. |
| `from`, `to` | Media range actually played since the previous event (absent when nothing played). Ranges longer than 15 s of playback are split into heartbeats. |
| `elapsed` | Wall-clock seconds of playback behind that range. |
| `playback_rate` | Effective rate over the range. |
| `at` | ISO time, aligned to `started_at`. |

To compute retention, union the `from`–`to` ranges of each session and count, per slice of the video, the sessions that covered it.
