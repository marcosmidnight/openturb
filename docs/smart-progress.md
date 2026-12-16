# The smart progress bar

Viewers leave a long video mostly in its first minute, and a progress bar that barely moves tells them exactly how much is left. OpenTurb's `surge` mode shows **real progress, front-loaded**: the bar moves quickly during a short window and then advances steadily to exactly 100% at the end. It never goes backwards and never lies about the ending.

## The curve

Let `D` be the duration, `S` the surge window (`progressSurgeSeconds`) and `T` the bar percentage at the end of the window (`progressSurgeTarget`). After the window the bar is linear:

```
p(t) = T + r · (t − S),        r = (100 − T) / (D − S),   for t ≥ S
```

Inside the window it is a cubic ease-out that lands on the line with the **same value, velocity and acceleration**:

```
u = t / S
p(t) = r·t + (T − r·S) · u · (3 − 3u + u²),   for t < S
```

At `u = 1` the cubic term's first derivative (`3 − 6u + 3u²`) and second derivative (`−6 + 6u`) are both zero, so the curve joins the line with C² continuity: there is no visible change of speed.

If `S ≥ D`, or if `T` is not ahead of real progress at `S`, the bar falls back to linear.

## Adaptive mode

With a collector, the session response may include a `progress_profile` computed from the last 30 days of real viewing (only visitors whose sessions have ended, each visitor counted once):

1. Coverage is measured at 16 points (5%, 10%, … 80% of the video).
2. The point after the largest drop in audience becomes the surge window (5–120 s, at most 40% of the video).
3. The target is `60% + min(15%, drop × 50)`.

The profile is blended with your settings by confidence `min(0.75, n / (n + 200))`, where `n` is the number of visitors (at least 100). Your configuration always keeps at least 25% of the weight, and the profile is frozen at the first playback so the bar never jumps mid-view.

Set `progressAdaptive: false` to always use your own numbers.
