import type { PlayerConfig } from "./config";
import { mount, type MountOptions, type OpenTurbPlayer } from "./player";

const players = new WeakMap<HTMLElement, Promise<OpenTurbPlayer>>();

async function readConfig(el: HTMLElement): Promise<Partial<PlayerConfig>> {
  const inline = el.getAttribute("data-config") ?? el.getAttribute("config");
  const url = el.getAttribute("data-config-url") ?? el.getAttribute("config-url");
  let config: Partial<PlayerConfig> = {};
  if (url) {
    const response = await fetch(new URL(url, location.href), { credentials: "omit" });
    if (!response.ok) throw Error(`OpenTurb: could not load ${url}`);
    config = await response.json();
  }
  if (inline) config = { ...config, ...JSON.parse(inline) };
  return config;
}

const readJson = (text?: string) => {
  if (!text) return undefined;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" ? value : undefined;
  } catch {
    console.error("OpenTurb: data-messages is not valid JSON");
    return undefined;
  }
};

/** Build mount options from `data-*` attributes (or plain attributes on `<openturb-player>`). */
export async function optionsFromElement(el: HTMLElement): Promise<MountOptions> {
  const attr = (name: string) => el.getAttribute(`data-${name}`) ?? el.getAttribute(name) ?? undefined;
  const endpoint = attr("tracking");
  const duration = Number(attr("duration"));
  return {
    id: attr("openturb-player") || attr("video-id") || attr("id") || attr("src") || "video",
    src: attr("src") || "",
    type: attr("type") === "hls" ? "hls" : attr("type") === "file" ? "file" : undefined,
    title: attr("title"),
    duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
    messages: readJson(attr("messages")),
    config: await readConfig(el),
    tracking: endpoint ? { endpoint, campaign: attr("campaign"), source: attr("source") } : false,
  };
}

/** Mount one element declared with attributes. Mounting twice returns the same player. */
export function mountElement(el: HTMLElement): Promise<OpenTurbPlayer> {
  let player = players.get(el);
  if (!player) {
    player = optionsFromElement(el).then((options) => mount(el, options));
    player.catch((error) => console.error(error));
    players.set(el, player);
  }
  return player;
}

/** Mount every `[data-openturb-player]` element in `root`. */
export function mountAll(root: ParentNode = document) {
  return Promise.allSettled([...root.querySelectorAll<HTMLElement>("[data-openturb-player]")].map(mountElement));
}

/** `<openturb-player src="…" video-id="…" config='{…}'>` */
export function defineElement(name = "openturb-player") {
  if (typeof customElements === "undefined" || customElements.get(name)) return;
  customElements.define(name, class extends HTMLElement {
    player?: Promise<OpenTurbPlayer>;
    connectedCallback() {
      if (!this.style.display) this.style.display = "block";
      this.player ||= mountElement(this);
    }
    disconnectedCallback() {
      // Moving the element re-connects it synchronously; only destroy on real removal.
      queueMicrotask(() => {
        if (!this.isConnected) {
          void this.player?.then((p) => p.destroy());
          players.delete(this);
          this.player = undefined;
        }
      });
    }
  });
}
