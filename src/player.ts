import { localizedKeys, normalizeConfig, type PlayerConfig, type ProgressProfile } from "./config";
import { experience } from "./experience";
import { messages, type Messages } from "./messages";
import { labelIcon, type PlayerIcon } from "./icons";
import { playerStyles } from "./styles";
import { Tracker, type EventType, type PlayerEvent, type TrackingOptions } from "./tracker";
import { trafficParameters } from "./traffic";
import { WatchClock } from "./watch-clock";

export const VERSION: string = typeof __OPENTURB_VERSION__ === "string" ? __OPENTURB_VERSION__ : "dev";

export type MountOptions = {
  /** Stable identifier of this video. Scopes resume/reveal storage and analytics. */
  id: string;
  /** HLS manifest (`.m3u8`) or a progressive file (MP4, WebM…). */
  src: string;
  /** Force the source type when the URL has no recognizable extension. */
  type?: "hls" | "file";
  /** Accessible name of the video. */
  title?: string;
  /** Duration in seconds. Read from the media when omitted. */
  duration?: number;
  /** Player options. See `docs/configuration.md`. */
  config?: Partial<PlayerConfig>;
  /** Your own interface texts. Every visitor sees the same ones; nothing is chosen by the browser. */
  messages?: Partial<Messages>;
  /** Send sessions and events to a collector. */
  tracking?: TrackingOptions | false;
  /** Called for every playback event, with or without a collector. */
  onEvent?: (event: PlayerEvent) => void;
  /** Editor previews: no storage, no tracking, no page side effects. */
  preview?: boolean;
};

export type OpenTurbPlayer = {
  readonly video: HTMLVideoElement;
  readonly config: PlayerConfig;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  destroy(): void;
};

const isHls = (o: MountOptions) => o.type ? o.type === "hls" : /\.m3u8(?:[?#]|$)/i.test(o.src);

/** Mount a player inside `target`. Resolves once the player is interactive. */
export async function mount(target: HTMLElement, o: MountOptions): Promise<OpenTurbPlayer> {
  if (!(target instanceof HTMLElement)) throw TypeError("OpenTurb: mount target must be an element");
  if (!o || typeof o.id !== "string" || !o.id || typeof o.src !== "string" || !o.src)
    throw TypeError("OpenTurb: `id` and `src` are required");
  const t = messages(o.messages);
  const c = normalizeConfig(o.config);
  for (const key of localizedKeys) if (!c[key]) c[key] = t[key];
  const preview = !!o.preview;
  target.dataset.openturb = VERSION;
  target.setAttribute("data-openturb-mounted", o.id);

  let deviceId: string = crypto.randomUUID();
  try {
    if (preview || (o.tracking && o.tracking.rememberVisitor === false)) throw Error("anonymous");
    deviceId = localStorage.getItem("openturb-device") || deviceId;
    localStorage.setItem("openturb-device", deviceId);
  } catch {
    /* Without storage every page view is a new visitor. */
  }

  const root = target.shadowRoot || target.attachShadow({ mode: "open" });
  root.replaceChildren();
  const style = document.createElement("style");
  style.textContent = playerStyles(c);
  const wrap = document.createElement("div"),
    stage = document.createElement("div"),
    v = document.createElement("video"),
    controls = document.createElement("div"),
    status = document.createElement("div"),
    start = document.createElement("button");
  wrap.className = "wrap";
  wrap.setAttribute("part", "player");
  stage.className = "stage";
  controls.className = "controls";
  controls.setAttribute("part", "controls");
  status.className = "status";
  status.setAttribute("role", "status");
  start.className = "start";
  start.type = "button";
  labelIcon(start, t.watch, "play");
  v.playsInline = true;
  v.preload = "auto";
  v.disablePictureInPicture = true;
  v.setAttribute("disableRemotePlayback", "");
  v.setAttribute("aria-label", o.title || t.watch);
  stage.append(v, start, controls, status);
  wrap.append(stage);
  root.append(style, wrap);

  let duration = o.duration && o.duration > 0 ? o.duration : 0;
  const getDuration = () => duration || (Number.isFinite(v.duration) ? v.duration : 0);
  const clock = new WatchClock(duration);
  clock.reset(v.currentTime, performance.now(), v.playbackRate);

  const tracker = o.tracking && o.tracking.endpoint && !preview
    ? new Tracker(o.tracking, () => {
        const params = new URLSearchParams(location.search);
        return {
          vsl: o.id,
          duration: getDuration() || undefined,
          traffic: trafficParameters(location.search),
          campaign: (o.tracking as TrackingOptions).campaign || params.get("utm_campaign") || "",
          source: (o.tracking as TrackingOptions).source || params.get("utm_source") || "",
          device_id: deviceId,
          referrer: document.referrer,
          page_url: location.origin + location.pathname,
          screen_width: screen.width,
          screen_height: screen.height,
          pixel_ratio: window.devicePixelRatio || 1,
          language: navigator.language,
          player_version: VERSION,
        };
      }, true, VERSION, o.id)
    : undefined;
  let progressProfile: ProgressProfile | null = null;

  let seq = 0,
    hasPlayed = false,
    completed = false,
    restoring = false,
    disposed = false;
  const sampleClock = (now = performance.now()) => {
    if (clock.sample(v.currentTime, now)) emit("heartbeat");
  };
  /** Record an event, splitting long watched ranges into ≤15 s heartbeats. */
  const emit = (type: EventType, sample = false) => {
    if (preview) return;
    const now = performance.now();
    if (sample) sampleClock(now);
    const range = clock.take();
    const chunks = Math.max(1, Math.ceil(range.elapsed / 15));
    for (let i = 0; i < chunks; i++) {
      let interval: { from?: number; to?: number; elapsed: number } = { elapsed: 0 };
      let rate = v.playbackRate;
      if ("to" in range) {
        const from = range.from + ((range.to - range.from) * i) / chunks;
        const to = range.from + ((range.to - range.from) * (i + 1)) / chunks;
        interval = { from, to, elapsed: range.elapsed / chunks };
        rate = Math.max(0.25, Math.min(4, (to - from) / interval.elapsed));
      }
      const event = {
        seq: seq++,
        type: i === chunks - 1 ? type : ("heartbeat" as const),
        position: Math.min(getDuration() || Infinity, Math.max(0, v.currentTime)),
        ...interval,
        playback_rate: rate,
        occurred: now,
      };
      tracker?.push(event);
      if (o.onEvent) {
        const { occurred, ...rest } = event;
        try {
          o.onEvent({ ...rest, at: tracker ? tracker.timestamp(occurred) : new Date().toISOString() });
        } catch (error) {
          console.error(error);
        }
      }
      target.dispatchEvent(new CustomEvent("openturb:event", { bubbles: true, detail: { id: o.id, type: event.type, position: event.position } }));
    }
    clock.reset(v.currentTime, now, v.playbackRate);
  };
  const flush = (beacon = false) => tracker?.flush(beacon);

  const button = (label: string, fn: () => void, icon: PlayerIcon) => {
    const b = document.createElement("button");
    b.type = "button";
    labelIcon(b, label, icon);
    b.onclick = fn;
    controls.append(b);
    return b;
  };
  const play = () => {
    void v.play().catch(() => {
      status.textContent = t.clickToPlay;
    });
  };
  start.onclick = play;
  let pauseButton: HTMLButtonElement | undefined;
  if (c.smallPlay)
    pauseButton = button(t.play, () => {
      if (v.paused) play();
      else if (c.pause) v.pause();
    }, "play");
  let allowedPosition = 0;
  const seekBy = (offset: number) => {
    if (!c.pause && v.paused) return;
    v.currentTime = Math.max(0, Math.min(getDuration(), v.currentTime + offset));
  };
  if (c.backward) button(t.backward, () => seekBy(-10), "backward");
  if (c.forward) button(t.forward, () => seekBy(10), "forward");
  if (c.volume) {
    const sound = button(t.mute, () => {
      v.muted = !v.muted;
    }, "sound");
    const volume = document.createElement("input");
    volume.type = "range";
    volume.className = "volume";
    volume.min = "0";
    volume.max = "1";
    volume.step = "0.05";
    volume.value = "1";
    volume.setAttribute("aria-label", t.volume);
    volume.oninput = () => {
      v.volume = Number(volume.value);
      v.muted = false;
    };
    v.addEventListener("volumechange", () => {
      const silent = v.muted || !v.volume;
      labelIcon(sound, silent ? t.unmute : t.mute, silent ? "muted" : "sound");
      sound.setAttribute("aria-pressed", String(silent));
      volume.value = String(v.muted ? 0 : v.volume);
    });
    controls.append(volume);
  }
  let timeline: HTMLInputElement | undefined;
  if (c.timeline) {
    timeline = document.createElement("input");
    timeline.type = "range";
    timeline.className = "timeline";
    timeline.min = "0";
    timeline.max = String(getDuration() || 0);
    timeline.step = "0.1";
    timeline.value = "0";
    timeline.setAttribute("aria-label", t.position);
    timeline.oninput = () => {
      v.currentTime = Number(timeline!.value);
    };
    controls.append(timeline);
  }
  if (c.fullscreen)
    button(t.fullscreen, () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else if (wrap.requestFullscreen) void wrap.requestFullscreen().catch(() => (status.textContent = t.fullscreenUnavailable));
      else (v as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.();
    }, "fullscreen");

  /** Programmatic seek that is allowed even when the timeline is locked. */
  const seekTo = (position: number) => {
    emit("seek", true);
    clock.active = false;
    restoring = true;
    allowedPosition = Math.max(0, Math.min(getDuration() || position, position));
    v.currentTime = allowedPosition;
    clock.reset(v.currentTime, performance.now(), v.playbackRate);
  };

  // Source attachment: hls.js where MSE exists, native HLS on iOS Safari,
  // and plain progressive playback for MP4/WebM.
  type HlsInstance = import("hls.js").default;
  let hls: HlsInstance | undefined;
  const stopClock = (type: EventType) => {
    emit(type, true);
    clock.active = false;
  };
  const fail = () => {
    stopClock("error");
    status.textContent = t.playbackFailed;
  };
  if (isHls(o)) {
    const { default: Hls } = await import("hls.js/light");
    if (Hls.isSupported()) {
      const connection = (navigator as Navigator & { connection?: { downlink?: number; saveData?: boolean; effectiveType?: string } }).connection;
      hls = new Hls({
        capLevelToPlayerSize: true,
        capLevelOnFPSDrop: true,
        maxDevicePixelRatio: connection?.saveData ? 1 : 2,
        // Seed the bandwidth estimate from the Network Information API so the
        // first segment is neither blurry on fast links nor stalled on slow ones.
        abrEwmaDefaultEstimate: Math.max(64000, Math.min(5000000, connection?.downlink
          ? connection.downlink * 700000
          : /(^|-)2g$/.test(connection?.effectiveType || "") ? 150000 : 500000)),
        startLevel: -1,
      });
      const h = hls;
      h.loadSource(o.src);
      h.attachMedia(v);
      h.on(Hls.Events.MANIFEST_PARSED, () => {
        if (c.initialQuality !== "auto") {
          const levels = h.levels.map((level, index) => ({ height: level.height, index })).sort((a, b) => a.height - b.height);
          const selected = c.initialQuality === "low" ? levels[0] : c.initialQuality === "high" ? levels.at(-1) : levels[Math.floor(levels.length / 2)];
          if (selected) h.startLevel = selected.index;
        }
        if (c.quality && h.levels.length > 1) {
          const select = document.createElement("select");
          select.setAttribute("aria-label", t.quality);
          select.add(new Option(t.automatic, "-1"));
          h.levels.forEach((level, i) => select.add(new Option(`${level.height}p`, String(i))));
          select.onchange = () => {
            h.currentLevel = Number(select.value);
          };
          controls.append(select);
        }
      });
      h.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) fail();
      });
    } else if (v.canPlayType("application/vnd.apple.mpegurl")) v.src = o.src;
    else status.textContent = t.unsupported;
  } else {
    v.src = o.src;
    v.addEventListener("error", fail);
  }

  // Without a known duration, wait for metadata before deciding on resume
  // prompts and the progress curve.
  if (!duration)
    await new Promise<void>((resolve) => {
      if (v.readyState >= 1) return resolve();
      const done = () => resolve();
      v.addEventListener("loadedmetadata", done, { once: true });
      v.addEventListener("error", done, { once: true });
      setTimeout(done, 10000);
    });
  if (!duration && Number.isFinite(v.duration)) duration = v.duration;
  clock.duration = duration;
  if (timeline) timeline.max = String(duration);

  v.addEventListener("loadedmetadata", () => emit("ready"));
  if (v.readyState >= 1) emit("ready");
  v.addEventListener("play", () => {
    emit(!hasPlayed || completed ? "play" : "resume");
    completed = false;
    hasPlayed = true;
    start.hidden = true;
    if (pauseButton) {
      labelIcon(pauseButton, c.pause ? t.pause : t.playing, "pause");
      pauseButton.disabled = !c.pause;
    }
    status.textContent = "";
  });
  v.addEventListener("pause", () => {
    if (v.ended) return;
    stopClock("pause");
    void flush();
    if (pauseButton) {
      labelIcon(pauseButton, t.play, "play");
      pauseButton.disabled = false;
    } else if (hasPlayed && c.largePlay) {
      start.hidden = false;
      labelIcon(start, t.continueVideo, "play");
    }
  });
  v.addEventListener("timeupdate", () => {
    if (!v.seeking) {
      sampleClock();
      allowedPosition = v.currentTime;
      if (timeline) timeline.value = String(v.currentTime);
    }
  });
  v.addEventListener("seeking", () => {
    if (restoring) return;
    const delta = v.currentTime - allowedPosition;
    emit("seek");
    clock.active = false;
    // Locked timeline: undo seeks the configuration does not allow (keyboard,
    // media keys, OS controls).
    if (!c.timeline && ((delta > 0 && !c.forward) || (delta < 0 && !c.backward))) {
      restoring = true;
      v.currentTime = allowedPosition;
    }
  });
  v.addEventListener("seeked", () => {
    restoring = false;
    clock.reset(v.currentTime, performance.now(), v.playbackRate);
    clock.active = !v.paused && !v.ended && v.readyState >= 3;
  });
  v.addEventListener("waiting", () => stopClock("buffer"));
  v.addEventListener("stalled", () => {
    // A network stall may still have buffered frames; `waiting` is the real stop.
    if (clock.active) emit("heartbeat", true);
  });
  v.addEventListener("ratechange", () => emit("ratechange", true));
  v.addEventListener("playing", () => {
    clock.reset(v.currentTime, performance.now(), v.playbackRate);
    clock.active = !v.paused && !v.ended && v.readyState >= 3;
  });
  v.addEventListener("ended", () => {
    stopClock("ended");
    completed = true;
    void flush();
  });

  // Auto-hide controls while the video plays and the pointer rests.
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const wake = () => {
    stage.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!v.paused && !stage.matches(":focus-within")) stage.classList.add("idle");
    }, 2500);
  };
  stage.addEventListener("pointermove", wake);
  stage.addEventListener("pointerdown", wake);
  stage.addEventListener("focusin", wake);
  v.addEventListener("play", wake);
  v.addEventListener("pause", () => stage.classList.remove("idle"));

  const visibility = () => {
    emit(document.hidden ? "hidden" : "visible", !v.paused);
    void flush(true);
  };
  const exit = () => {
    stopClock("exit");
    void flush(true);
  };
  const ctaClick = () => {
    emit("click", !v.paused);
    void flush(true);
  };
  // Any page element with `data-openturb-cta` counts as a conversion click.
  // With several players on a page, set the attribute to the player id.
  const documentClick = (event: MouseEvent) => {
    const el = event.target instanceof Element ? event.target.closest("[data-openturb-cta]") : null;
    if (!el) return;
    const owner = el.getAttribute("data-openturb-cta");
    if (owner === o.id || (!owner && document.querySelectorAll("[data-openturb-mounted]").length === 1)) ctaClick();
  };
  let announced = false;
  const connect = async () => {
    if (!tracker) return;
    await tracker.start();
    if (tracker.session && !announced) {
      announced = true;
      progressProfile = tracker.session.progress_profile || null;
      target.dispatchEvent(new CustomEvent("openturb:session", { bubbles: true, detail: { id: o.id, session: tracker.session.session } }));
    }
    await tracker.flush();
  };
  void connect();
  document.addEventListener("click", documentClick);
  document.addEventListener("visibilitychange", visibility);
  const restorePage = () => {
    clock.reset(v.currentTime, performance.now(), v.playbackRate);
    clock.active = !v.paused && !v.ended && v.readyState >= 3;
  };
  window.addEventListener("pageshow", restorePage);
  window.addEventListener("pagehide", exit);

  // Frame-accurate sampling where supported, timer sampling everywhere.
  let frameId: number | undefined;
  const sampleFrame = () => {
    if (disposed) return;
    if (!v.seeking) sampleClock();
    frameId = v.requestVideoFrameCallback(sampleFrame);
  };
  if ("requestVideoFrameCallback" in v) frameId = v.requestVideoFrameCallback(sampleFrame);
  const sampler = setInterval(() => {
    if (!v.seeking) sampleClock();
  }, 250);
  const timer = setInterval(() => {
    if (clock.active && !v.paused && !v.seeking) emit("heartbeat", true);
    void connect();
    if (!target.isConnected) destroy();
  }, 5000);

  const cleanupExperience = experience({
    target, root, wrap, stage, video: v, controls, start, config: c, t,
    progressProfile: () => progressProfile, id: o.id, duration, preview, play, seek: seekTo, click: ctaClick,
  });

  const destroy = () => {
    if (disposed) return;
    disposed = true;
    exit();
    cleanupExperience();
    clearInterval(timer);
    clearInterval(sampler);
    clearTimeout(idleTimer);
    if (frameId !== undefined) v.cancelVideoFrameCallback(frameId);
    v.pause();
    hls?.destroy();
    v.removeAttribute("src");
    v.load();
    document.removeEventListener("click", documentClick);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", exit);
    window.removeEventListener("pageshow", restorePage);
    target.removeAttribute("data-openturb-mounted");
    root.replaceChildren();
  };

  return {
    video: v,
    config: c,
    play,
    pause: () => v.pause(),
    seek: seekTo,
    destroy,
  };
}
