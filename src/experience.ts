import { visualProgress, type PlayerConfig, type ProgressProfile } from "./config";
import type { Messages } from "./messages";
import { labelIcon, playerIcon } from "./icons";

type Experience = {
  target: HTMLElement;
  root: ShadowRoot;
  wrap: HTMLElement;
  stage: HTMLElement;
  video: HTMLVideoElement;
  controls: HTMLElement;
  start: HTMLButtonElement;
  config: PlayerConfig;
  t: Messages;
  progressProfile: () => ProgressProfile | null;
  id: string;
  duration: number;
  preview: boolean;
  play: () => void;
  seek: (position: number) => void;
  click: () => void;
};

const time = (n: number) => {
  const s = Math.floor(Math.max(0, n));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

/**
 * Conversion features layered over the core player: muted autoplay hook,
 * resume prompt, smart progress bar, timed content, chapters, captions,
 * milestones and page reveals. Returns a cleanup function.
 */
export function experience(o: Experience) {
  const { target, wrap, stage, video: v, controls, start, config: c, t, duration } = o;
  const cleanups: (() => void)[] = [];
  const on = (el: EventTarget, name: string, fn: EventListener) => {
    el.addEventListener(name, fn);
    cleanups.push(() => el.removeEventListener(name, fn));
  };
  const storageKey = `openturb-resume:${o.id}`;
  const read = (key: string) => {
    try {
      return o.preview ? null : localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (key: string, value: string) => {
    try {
      if (!o.preview) localStorage.setItem(key, value);
    } catch {
      /* Persistence is optional. */
    }
  };
  const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scroll = (el: Element) => el.scrollIntoView({ behavior: motion() ? "smooth" : "auto", block: "center" });
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) => {
    const el = document.createElement(tag);
    el.className = cls;
    parent.append(el);
    return el;
  };
  const action = (parent: HTMLElement, fn: () => void) => {
    const b = element("button", "", parent);
    b.type = "button";
    b.onclick = fn;
    return b;
  };
  const query = (selector: string): HTMLElement[] => {
    try {
      return selector ? [...document.querySelectorAll<HTMLElement>(selector)] : [];
    } catch {
      return []; // Invalid selector from configuration.
    }
  };

  const above = document.createElement("div");
  above.className = "above";
  wrap.before(above);
  const below = document.createElement("div");
  below.className = "below";
  wrap.after(below);
  if (c.poster && !c.autoplay) v.poster = c.poster;
  v.defaultPlaybackRate = v.playbackRate = c.playbackRate;
  v.disablePictureInPicture = !c.pip;
  start.hidden = !c.largePlay;

  let mutedPreview = false,
    promptOpen = false,
    hasStarted = false,
    autoPaused = false,
    savedPosition = 0,
    savedFinished = false;
  try {
    const saved = JSON.parse(read(storageKey) || "null");
    if (saved && Math.abs(saved.duration - duration) < 1 && Number.isFinite(saved.position)) {
      savedPosition = Math.max(0, Math.min(duration, saved.position));
      savedFinished = saved.finished === true;
    }
  } catch {
    /* Ignore corrupt storage. */
  }

  // Resume prompt
  const prompt = element("div", "overlay resume", stage);
  prompt.hidden = true;
  const card = element("div", "card", prompt);
  const message = element("p", "", card);
  const resumeActions = element("div", "resume-actions", card);
  const resumeAction = (text: string, restart: boolean) => {
    const button = action(resumeActions, () => begin(restart));
    element("span", "resume-icon", button).innerHTML = playerIcon(restart ? "restart" : "play");
    const label = element("span", "", button);
    label.textContent = text;
    return label;
  };
  const continueLabel = resumeAction(c.resumeContinue, false);
  resumeAction(c.resumeRestart, true);

  // Muted autoplay hook
  const autoplayOverlay = element("div", "overlay", stage);
  autoplayOverlay.hidden = true;
  const autoplayButton = action(autoplayOverlay, () => {
    mutedPreview = false;
    v.muted = false;
    o.seek(0);
    autoplayOverlay.hidden = true;
    o.play();
  });
  autoplayButton.className = "autoplay" + (c.autoplayPulse ? " pulse" : "");
  autoplayButton.setAttribute("aria-label", `${c.autoplayTitle}. ${c.autoplaySubtitle}`);
  if (c.autoplayImage) {
    const image = element("img", "", autoplayButton);
    image.src = c.autoplayImage;
    image.alt = c.autoplaySubtitle;
  } else {
    const title = element("strong", "", autoplayButton);
    title.textContent = c.autoplayTitle;
    const holder = document.createElement("span");
    holder.innerHTML = playerIcon("autoplay");
    const icon = holder.firstElementChild!;
    icon.classList.add("sound");
    autoplayButton.append(icon);
    const subtitle = element("span", "", autoplayButton);
    subtitle.textContent = c.autoplaySubtitle;
  }
  const activateAudio = () => {
    if (mutedPreview && !promptOpen && !v.paused) autoplayButton.click();
  };
  if (c.autoplay && c.autoplayInteraction) {
    const interaction: EventListener = (e) => {
      if (!e.isTrusted || (e.type === "keydown" && !["Enter", " "].includes((e as KeyboardEvent).key))) return;
      if (e.composedPath().includes(target)) return;
      activateAudio();
    };
    on(document, "click", interaction);
    on(document, "keydown", interaction);
  }
  function begin(restart: boolean) {
    promptOpen = false;
    prompt.hidden = true;
    mutedPreview = false;
    v.muted = false;
    o.seek(restart || savedFinished ? 0 : savedPosition);
    o.play();
  }
  if (c.resume && (savedPosition >= 2 || savedFinished)) {
    promptOpen = true;
    prompt.hidden = false;
    start.hidden = true;
    message.textContent = savedFinished ? c.resumeFinished : c.resumeMessage;
    continueLabel.textContent = savedFinished ? c.resumeReplay : c.resumeContinue;
  }
  const savePosition = (finished = false) => {
    if (c.resume && !mutedPreview && !promptOpen && hasStarted)
      write(storageKey, JSON.stringify({ position: v.currentTime, duration, finished }));
  };
  on(window, "pagehide", () => savePosition(v.ended));

  // Smart progress bar
  const progress = c.progress ? element("div", "progress", stage) : null;
  const fill = progress ? element("span", "", progress) : null;
  let playbackStarted = false;
  if (progress) {
    progress.hidden = true;
    progress.setAttribute("part", "progress");
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-label", t.progress);
    progress.setAttribute("aria-valuemin", "0");
    progress.setAttribute("aria-valuemax", "100");
  }

  // Extra controls
  const timeLabel = c.showTime ? element("span", "time", controls) : null;
  if (c.speedControl) {
    const select = element("select", "", controls);
    select.setAttribute("aria-label", t.speed);
    for (const rate of [...new Set([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, c.playbackRate])].sort((a, b) => a - b))
      select.add(new Option(`${rate}×`, String(rate)));
    select.value = String(c.playbackRate);
    select.onchange = () => {
      v.playbackRate = Number(select.value);
    };
  }
  if (c.chaptersEnabled && c.chapters.length) {
    const select = element("select", "", controls);
    select.setAttribute("aria-label", t.chapters);
    select.add(new Option(t.goToChapter, ""));
    c.chapters.forEach((chapter) => select.add(new Option(`${time(chapter.at)} · ${chapter.title}`, String(chapter.at))));
    select.onchange = () => {
      if (select.value !== "") o.seek(Number(select.value));
      select.value = "";
    };
  }
  if (c.pip && "requestPictureInPicture" in v) {
    const b = action(controls, () => {
      const request = document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture();
      void request.catch(() => {});
    });
    labelIcon(b, t.pip, "pip");
  }
  let captionUrl: string | undefined;
  if (c.captionsEnabled && (c.captionsVtt || c.captionsSrc)) {
    const track = document.createElement("track");
    track.kind = "subtitles";
    track.srclang = c.captionsLanguage;
    track.label = c.captionsLabel;
    track.default = c.captionsDefault;
    if (c.captionsVtt) {
      captionUrl = URL.createObjectURL(new Blob([c.captionsVtt], { type: "text/vtt" }));
      track.src = captionUrl;
    } else {
      track.src = c.captionsSrc;
      v.crossOrigin = "anonymous";
    }
    v.append(track);
    const b = action(controls, () => {
      if (!track.track) return;
      track.track.mode = track.track.mode === "showing" ? "disabled" : "showing";
      b.setAttribute("aria-pressed", String(track.track.mode === "showing"));
    });
    labelIcon(b, t.captions, "captions");
    b.setAttribute("aria-pressed", String(c.captionsDefault));
  }

  // Timed content
  const inside = element("div", "inside", stage);
  const entries = c.overlays.map((item) => {
    const parent = item.placement === "above" ? above : item.placement === "below" ? below : inside;
    const box = element("div", "content", parent);
    box.hidden = true;
    const content = item.kind === "cta" && item.url ? document.createElement("a") : document.createElement("div");
    Object.assign(content.style, {
      color: item.color,
      background: item.background,
      fontSize: `clamp(12px,4cqw,${item.fontSize}px)`,
      borderRadius: `${item.radius}px`,
      padding: `${item.padding}px`,
      boxShadow: item.shadow ? "0 6px 20px #0005" : "none",
    });
    if (item.pulse) content.classList.add("pulse");
    if (content instanceof HTMLAnchorElement) {
      content.href = item.url;
      content.target = item.newTab ? "_blank" : "_self";
      content.rel = "noopener noreferrer";
      content.setAttribute("part", "cta");
      content.onclick = () => o.click();
    }
    const label = document.createElement("span");
    label.textContent = item.text;
    if (item.image) {
      const img = document.createElement("img");
      img.src = item.image;
      img.alt = item.text;
      content.append(img);
    } else content.append(label);
    box.append(content);
    const key = `openturb-reveal:${o.id}:${item.id}`;
    return {
      item, box, label, key,
      persisted: item.persist && read(key) === "1",
      visible: false,
      revealed: [] as { el: HTMLElement; display: string; priority: string }[],
    };
  });
  const fired = new Set<number>();
  let lastSaved = 0;
  let frozenProfile: ProgressProfile | null | undefined;

  const update = () => {
    const position = v.currentTime;
    if (timeLabel) timeLabel.textContent = `${time(position)} / ${time(duration)}`;
    if (fill && progress) {
      const fraction = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
      // Freeze the audience profile at first playback so the bar never jumps.
      if (frozenProfile === undefined && playbackStarted && !mutedPreview && !promptOpen) frozenProfile = o.progressProfile();
      progress.hidden = !playbackStarted || mutedPreview || promptOpen;
      fill.style.width = `${visualProgress(c, position, duration, frozenProfile)}%`;
      progress.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
    }
    if (mutedPreview) {
      autoplayOverlay.hidden = false;
      if (c.autoplayEnd > c.autoplayStart && position >= c.autoplayEnd) o.seek(c.autoplayStart);
    }
    if (!mutedPreview && !promptOpen && hasStarted && !v.paused)
      c.markers.forEach((marker, index) => {
        if (position >= marker.at && !fired.has(index)) {
          fired.add(index);
          if (!o.preview)
            target.dispatchEvent(new CustomEvent("openturb:milestone", { bubbles: true, detail: { id: o.id, name: marker.name, position } }));
        }
      });
    for (const entry of entries) {
      const { item, box } = entry;
      const visible = !mutedPreview && !promptOpen && (hasStarted || entry.persisted)
        && (entry.persisted || (position >= item.start && (!item.end || position < item.end)));
      if (visible && item.persist && !entry.persisted) {
        entry.persisted = true;
        write(entry.key, "1");
      }
      if (item.kind === "hook")
        entry.label.textContent = item.text.replace(/\{(\d{1,3}):(\d{2})\}/g, (_, m, s) =>
          time(Math.max(0, Number(m) * 60 + Number(s) - (position - item.start))));
      box.hidden = item.kind === "reveal" || !visible;
      if (visible !== entry.visible) {
        if (item.kind === "reveal" && !o.preview) {
          if (visible)
            for (const el of query(item.selector)) {
              entry.revealed.push({ el, display: el.style.getPropertyValue("display"), priority: el.style.getPropertyPriority("display") });
              el.style.setProperty("display", "block", "important");
            }
          else {
            entry.revealed.forEach(({ el, display, priority }) => el.style.setProperty("display", display, priority));
            entry.revealed = [];
          }
        }
        if (visible && item.scroll && !o.preview) {
          const destination = item.kind === "reveal" ? entry.revealed[0]?.el : box;
          if (destination) scroll(destination);
        }
        entry.visible = visible;
      }
    }
    if (position - lastSaved >= 1 || position < lastSaved) {
      savePosition();
      lastSaved = position;
    }
  };

  const cover = (src: string, alt: string) => {
    const img = element("img", "cover", stage);
    img.src = src;
    img.alt = alt;
    img.hidden = true;
    return img;
  };
  const pauseImage = c.pause && c.pauseImage ? cover(c.pauseImage, t.paused) : null;
  const endImage = c.endImage ? cover(c.endImage, t.ended) : null;

  v.tabIndex = 0;
  const togglePlayback = () => {
    if (promptOpen) return;
    if (mutedPreview) return activateAudio();
    if (v.paused) o.play();
    else if (c.pause) v.pause();
  };
  on(v, "click", togglePlayback);
  on(v, "keydown", (event) => {
    const key = (event as KeyboardEvent).key;
    if (key === " " || key === "Enter" || key === "k") {
      event.preventDefault();
      togglePlayback();
    }
  });
  on(v, "playing", () => {
    playbackStarted = true;
    update();
  });
  on(v, "play", () => {
    if (pauseImage) pauseImage.hidden = true;
    if (endImage) endImage.hidden = true;
    hasStarted = true;
    start.hidden = true;
    if (c.expandOnPlay) wrap.classList.add("expanded");
    if (c.scrollOnPlay && !mutedPreview && !o.preview) {
      const destination = c.scrollTarget ? query(c.scrollTarget)[0] : target;
      if (destination) scroll(destination);
    }
    update();
  });
  on(v, "pause", () => {
    if (c.pause && playbackStarted && !mutedPreview && !promptOpen && !v.ended) {
      if (pauseImage) pauseImage.hidden = false;
      start.hidden = !c.largePlay;
      labelIcon(start, t.continueVideo, "play");
      start.onclick = () => o.play();
    }
    savePosition(v.ended);
    if (c.minimizeOnPause) wrap.classList.remove("expanded");
  });
  on(v, "timeupdate", update);
  on(v, "ended", () => {
    if (pauseImage) pauseImage.hidden = true;
    if (mutedPreview) {
      o.seek(c.autoplayStart);
      o.play();
      return;
    }
    savePosition(true);
    if (endImage) endImage.hidden = false;
    if (c.loop) {
      o.seek(0);
      o.play();
    } else {
      start.hidden = false;
      labelIcon(start, c.resumeReplay || t.replay, "restart");
      start.onclick = () => {
        o.seek(0);
        o.play();
      };
    }
  });
  if (c.smartPause)
    on(document, "visibilitychange", () => {
      if (document.hidden && !v.paused) {
        autoPaused = true;
        v.pause();
      } else if (!document.hidden && autoPaused) {
        autoPaused = false;
        o.play();
      }
    });
  update();
  if (c.autoplay && !promptOpen) {
    mutedPreview = true;
    v.muted = true;
    start.hidden = true;
    autoplayOverlay.hidden = false;
    if (c.autoplayStart) {
      if (v.readyState >= 1) o.seek(c.autoplayStart);
      else on(v, "loadedmetadata", () => o.seek(c.autoplayStart));
    }
    o.play();
  }
  return () => {
    savePosition(v.ended);
    cleanups.forEach((fn) => fn());
    entries.forEach((entry) => entry.revealed.forEach(({ el, display, priority }) => el.style.setProperty("display", display, priority)));
    if (captionUrl) URL.revokeObjectURL(captionUrl);
    above.remove();
    below.remove();
  };
}
