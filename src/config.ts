/**
 * Player configuration: defaults, validation and the smart progress curve.
 *
 * Every option is optional. `normalizeConfig` merges user input over the
 * defaults, clamps numbers to their documented ranges and drops values of the
 * wrong type, so a config coming from a CMS, a data attribute or a database is
 * always safe to render.
 */

export type TimedContent = {
  /** Stable identifier, used to remember persisted reveals. */
  id: string;
  /** `headline`/`image` show content, `cta` renders a link, `hook` renders a countdown, `reveal` un-hides page elements. */
  kind: "headline" | "hook" | "cta" | "image" | "reveal";
  /** Where the content is rendered relative to the video. */
  placement: "above" | "inside" | "below";
  /** Text. In a `hook`, `{m:ss}` tokens count down while the video plays. */
  text: string;
  /** Destination of a `cta`. */
  url: string;
  /** Optional image URL that replaces the text. */
  image: string;
  /** CSS selector of the page elements a `reveal` shows. */
  selector: string;
  /** Seconds into the video when the content appears. */
  start: number;
  /** Seconds into the video when it disappears (0 = never). */
  end: number;
  newTab: boolean;
  /** Keep the content visible on later visits once revealed. */
  persist: boolean;
  /** Scroll the content into view when it appears. */
  scroll: boolean;
  pulse: boolean;
  shadow: boolean;
  color: string;
  background: string;
  fontSize: number;
  radius: number;
  padding: number;
};

export type Chapter = { title: string; at: number };
export type Marker = { name: string; at: number };

export type AspectRatio = "16/9" | "9/16" | "3/4" | "4/3" | "1/1";

export type PlayerConfig = {
  // Appearance
  color: string;
  colorEnd: string;
  colorMode: "solid" | "gradient";
  textColor: string;
  background: string;
  radius: number;
  maxWidth: number;
  aspectRatio: AspectRatio;
  poster: string;
  pauseImage: string;
  endImage: string;

  // Controls
  pause: boolean;
  largePlay: boolean;
  smallPlay: boolean;
  backward: boolean;
  forward: boolean;
  timeline: boolean;
  showTime: boolean;
  volume: boolean;
  fullscreen: boolean;
  quality: boolean;
  speedControl: boolean;
  pip: boolean;

  // Smart progress bar
  progress: boolean;
  progressMode: "surge" | "linear";
  /** Empty string = use `color`. */
  progressColor: string;
  progressHeight: number;
  /** Opacity of the progress track, 0–100. */
  progressTrackOpacity: number;
  /** Length of the initial acceleration window, in seconds. */
  progressSurgeSeconds: number;
  /** Percent of the bar filled at the end of the surge window. */
  progressSurgeTarget: number;
  /** Blend in the retention profile returned by a tracking server. */
  progressAdaptive: boolean;

  // Muted autoplay hook
  autoplay: boolean;
  autoplayTitle: string;
  autoplaySubtitle: string;
  autoplayColor: string;
  autoplayBackground: string;
  autoplayBorderWidth: number;
  autoplayFontSize: number;
  autoplayPulse: boolean;
  autoplayPulseSeconds: number;
  /** Unmute when the visitor interacts anywhere on the page. */
  autoplayInteraction: boolean;
  autoplayImage: string;
  /** Muted preview loop window, in seconds (end 0 = whole video). */
  autoplayStart: number;
  autoplayEnd: number;

  // Resume
  resume: boolean;
  resumeMessage: string;
  resumeContinue: string;
  resumeRestart: string;
  resumeFinished: string;
  resumeReplay: string;
  resumeColor: string;
  resumeBackground: string;

  // Behaviour
  playbackRate: number;
  initialQuality: "auto" | "low" | "medium" | "high";
  /** Pause while the tab is hidden and resume when it comes back. */
  smartPause: boolean;
  loop: boolean;
  expandOnPlay: boolean;
  minimizeOnPause: boolean;
  scrollOnPlay: boolean;
  scrollTarget: string;

  // Captions & navigation
  captionsEnabled: boolean;
  captionsDefault: boolean;
  captionsLanguage: string;
  captionsLabel: string;
  /** Inline WebVTT text. */
  captionsVtt: string;
  /** WebVTT URL, used when `captionsVtt` is empty. */
  captionsSrc: string;
  chaptersEnabled: boolean;
  chapters: Chapter[];
  overlays: TimedContent[];
  markers: Marker[];
};

/** Text options that fall back to the player texts (`messages`) when left empty. */
export const localizedKeys = [
  "autoplayTitle", "autoplaySubtitle", "resumeMessage", "resumeContinue",
  "resumeRestart", "resumeFinished", "resumeReplay", "captionsLabel",
] as const;

export const defaults: PlayerConfig = {
  color: "#C4F542",
  colorEnd: "#A3E635",
  colorMode: "solid",
  textColor: "#0A0A0B",
  background: "#000000",
  radius: 12,
  maxWidth: 0,
  aspectRatio: "16/9",
  poster: "",
  pauseImage: "",
  endImage: "",

  pause: true,
  largePlay: true,
  smallPlay: true,
  backward: false,
  forward: false,
  timeline: false,
  showTime: false,
  volume: true,
  fullscreen: true,
  quality: true,
  speedControl: false,
  pip: false,

  progress: true,
  progressMode: "surge",
  progressColor: "",
  progressHeight: 8,
  progressTrackOpacity: 20,
  progressSurgeSeconds: 30,
  progressSurgeTarget: 60,
  progressAdaptive: true,

  autoplay: false,
  autoplayTitle: "",
  autoplaySubtitle: "",
  autoplayColor: "#0A0A0B",
  autoplayBackground: "#C4F542",
  autoplayBorderWidth: 1,
  autoplayFontSize: 24,
  autoplayPulse: true,
  autoplayPulseSeconds: 3,
  autoplayInteraction: false,
  autoplayImage: "",
  autoplayStart: 0,
  autoplayEnd: 0,

  resume: false,
  resumeMessage: "",
  resumeContinue: "",
  resumeRestart: "",
  resumeFinished: "",
  resumeReplay: "",
  resumeColor: "#0A0A0B",
  resumeBackground: "#C4F542",

  playbackRate: 1,
  initialQuality: "auto",
  smartPause: false,
  loop: false,
  expandOnPlay: false,
  minimizeOnPause: false,
  scrollOnPlay: false,
  scrollTarget: "",

  captionsEnabled: false,
  captionsDefault: true,
  captionsLanguage: "en",
  captionsLabel: "",
  captionsVtt: "",
  captionsSrc: "",
  chaptersEnabled: false,
  chapters: [],
  overlays: [],
  markers: [],
};

export const ranges: Partial<Record<keyof PlayerConfig, [number, number]>> = {
  radius: [0, 40],
  maxWidth: [0, 4000],
  progressHeight: [2, 30],
  progressTrackOpacity: [0, 100],
  progressSurgeSeconds: [1, 600],
  progressSurgeTarget: [1, 99],
  autoplayBorderWidth: [0, 12],
  autoplayFontSize: [12, 64],
  autoplayPulseSeconds: [0.5, 10],
  autoplayStart: [0, 86400],
  autoplayEnd: [0, 86400],
  playbackRate: [0.25, 4],
};

export const choices: Partial<Record<keyof PlayerConfig, readonly string[]>> = {
  colorMode: ["solid", "gradient"],
  aspectRatio: ["16/9", "9/16", "3/4", "4/3", "1/1"],
  progressMode: ["surge", "linear"],
  initialQuality: ["auto", "low", "medium", "high"],
};

const color = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const colorKeys = new Set<keyof PlayerConfig>([
  "color", "colorEnd", "textColor", "background", "progressColor",
  "autoplayColor", "autoplayBackground", "resumeColor", "resumeBackground",
]);
const urlKeys = new Set<keyof PlayerConfig>(["poster", "pauseImage", "endImage", "autoplayImage", "captionsSrc"]);

/** Accepts http(s), relative and data:image URLs; rejects `javascript:` and friends. */
export function safeUrl(value: unknown, allowData = true): string {
  if (typeof value !== "string" || !value.trim()) return "";
  const text = value.trim();
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml)[;,]/i.test(text)) return allowData ? text : "";
  try {
    const url = new URL(text, "https://relative.invalid/");
    return url.protocol === "https:" || url.protocol === "http:" ? text : "";
  } catch {
    return "";
  }
}

const num = (value: unknown, fallback: number, range?: [number, number]) => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return fallback;
  return range ? Math.min(range[1], Math.max(range[0], n)) : n;
};
const str = (value: unknown, fallback = "", max = 500) =>
  typeof value === "string" ? value.slice(0, max) : fallback;
const bool = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : value === "true" ? true : value === "false" ? false : fallback;

function overlay(value: unknown, index: number): TimedContent | null {
  if (!value || typeof value !== "object") return null;
  const o = value as Record<string, unknown>;
  const kind = ["headline", "hook", "cta", "image", "reveal"].includes(o.kind as string) ? (o.kind as TimedContent["kind"]) : "headline";
  const placement = ["above", "inside", "below"].includes(o.placement as string) ? (o.placement as TimedContent["placement"]) : "below";
  return {
    id: str(o.id, "", 80) || `overlay-${index}`,
    kind,
    placement,
    text: str(o.text, "", 2000),
    url: safeUrl(o.url, false),
    image: safeUrl(o.image),
    selector: str(o.selector, "", 300),
    start: num(o.start, 0, [0, 86400]),
    end: num(o.end, 0, [0, 86400]),
    newTab: bool(o.newTab, false),
    persist: bool(o.persist, false),
    scroll: bool(o.scroll, false),
    pulse: bool(o.pulse, false),
    shadow: bool(o.shadow, false),
    color: color.test(String(o.color)) ? String(o.color) : kind === "cta" ? "#0A0A0B" : "#FFFFFF",
    background: color.test(String(o.background)) ? String(o.background) : kind === "cta" ? "#C4F542" : "#00000000",
    fontSize: num(o.fontSize, 20, [10, 72]),
    radius: num(o.radius, 8, [0, 60]),
    padding: num(o.padding, kind === "cta" ? 16 : 8, [0, 80]),
  };
}

/** Merge `input` over the defaults, validating every field. */
export function normalizeConfig(input: unknown = {}): PlayerConfig {
  const value = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out = structuredClone(defaults) as Record<string, unknown>;
  for (const key of Object.keys(defaults) as (keyof PlayerConfig)[]) {
    if (!(key in value)) continue;
    const fallback = defaults[key];
    const raw = value[key];
    if (key === "chapters")
      out.chapters = Array.isArray(raw)
        ? raw.flatMap((c) => (c && typeof c === "object" && typeof (c as Chapter).title === "string"
            ? [{ title: str((c as Chapter).title, "", 120), at: num((c as Chapter).at, 0, [0, 86400]) }] : []))
            .sort((a, b) => a.at - b.at).slice(0, 100)
        : [];
    else if (key === "markers")
      out.markers = Array.isArray(raw)
        ? raw.flatMap((m) => (m && typeof m === "object" && typeof (m as Marker).name === "string"
            ? [{ name: str((m as Marker).name, "", 120), at: num((m as Marker).at, 0, [0, 86400]) }] : [])).slice(0, 100)
        : [];
    else if (key === "overlays")
      out.overlays = Array.isArray(raw) ? raw.slice(0, 50).map(overlay).filter(Boolean) : [];
    else if (typeof fallback === "boolean") out[key] = bool(raw, fallback);
    else if (typeof fallback === "number") out[key] = num(raw, fallback, ranges[key]);
    else if (choices[key]) out[key] = choices[key]!.includes(raw as string) ? raw : fallback;
    else if (colorKeys.has(key)) out[key] = typeof raw === "string" && (color.test(raw) || (key === "progressColor" && raw === "")) ? raw : fallback;
    else if (urlKeys.has(key)) out[key] = safeUrl(raw);
    else out[key] = str(raw, fallback as string, key === "captionsVtt" ? 200000 : 300);
  }
  return out as PlayerConfig;
}

/**
 * Retention profile computed by a tracking server from real audience data.
 * `surgeSeconds`/`targetPercent` replace the configured surge in proportion to
 * how many visitors (`samples`) back the estimate.
 */
export type ProgressProfile = {
  surgeSeconds: number;
  targetPercent: number;
  samples: number;
  duration: number;
};

/**
 * Visual progress, in percent, for a media `position`.
 *
 * In `surge` mode the bar moves fast during the first `progressSurgeSeconds`
 * (where most viewers drop off) and then advances linearly at the remaining
 * rate. The surge is a cubic ease-out whose velocity and acceleration match
 * the linear tail at the join, so the transition is invisible (C2 continuity).
 * The bar always reaches exactly 100% at the end of the media.
 */
export function visualProgress(
  config: Pick<PlayerConfig, "progressMode" | "progressSurgeSeconds" | "progressSurgeTarget" | "progressAdaptive">,
  position: number,
  duration: number,
  profile?: ProgressProfile | null,
): number {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return 0;
  const elapsed = Math.max(0, Math.min(duration, position));
  if (elapsed === duration) return 100;
  if (config.progressMode === "linear") return (100 * elapsed) / duration;
  const adaptive = config.progressAdaptive && profile && Math.abs(profile.duration - duration) < 1 && profile.samples >= 100
    && Number.isFinite(profile.surgeSeconds) && Number.isFinite(profile.targetPercent) ? profile : null;
  // Never trust the audience more than 75%: the configured curve stays an anchor.
  const confidence = adaptive ? Math.min(0.75, adaptive.samples / (adaptive.samples + 200)) : 0;
  const seconds = adaptive ? config.progressSurgeSeconds * (1 - confidence) + adaptive.surgeSeconds * confidence : config.progressSurgeSeconds;
  const endpoint = adaptive ? config.progressSurgeTarget * (1 - confidence) + adaptive.targetPercent * confidence : config.progressSurgeTarget;
  const surge = Math.max(1, Math.min(600, Number(seconds) || 30));
  const target = Math.max(1, Math.min(99, Number(endpoint) || 60));
  if (surge >= duration || target <= (100 * surge) / duration) return (100 * elapsed) / duration;
  const rate = (100 - target) / (duration - surge);
  if (elapsed >= surge) return target + rate * (elapsed - surge);
  const u = elapsed / surge;
  return rate * elapsed + (target - rate * surge) * u * (3 - 3 * u + u * u);
}
