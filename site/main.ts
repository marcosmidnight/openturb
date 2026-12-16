import { mount, visualProgress, VERSION, type OpenTurbPlayer, type PlayerConfig } from "../src/index";
import { applyLang, currentLang, setLang, t as tr } from "./i18n";
import { mountMetrics } from "./metrics";

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
const media = new URL("media/", document.baseURI).href;
const HLS = media + "hls/index.m3u8";
const POSTER = media + "poster.jpg";
$("#version").textContent = "v" + VERSION;

// Language follows the system unless the visitor picks one on the toggle.
applyLang();
const lang = currentLang();
$("#lang").addEventListener("click", () => {
  setLang(currentLang() === "pt-BR" ? "en" : "pt-BR");
  location.reload();
});
addEventListener("languagechange", () => {
  if (!localStorage.getItem("openturb-site-lang")) location.reload();
});
void mountMetrics();

// The player itself has one fixed set of texts. The landing page simply writes
// them in the page's own language, like any site owner would.
const pt = lang === "pt-BR";
const playerTexts = pt
  ? {
      messages: { watch: "Assistir ao vídeo", continueVideo: "Continuar vídeo", replay: "Assistir novamente", play: "Reproduzir", pause: "Pausar", mute: "Silenciar", unmute: "Ativar som", fullscreen: "Tela cheia", chapters: "Capítulos", goToChapter: "Ir para capítulo", quality: "Qualidade", automatic: "Automática", speed: "Velocidade" },
      config: { autoplayTitle: "Seu vídeo já começou", autoplaySubtitle: "Clique para ouvir", resumeMessage: "Você já começou a assistir este vídeo", resumeContinue: "Continuar assistindo?", resumeRestart: "Assistir do início?", resumeFinished: "Você já assistiu a este vídeo!", resumeReplay: "Assistir novamente" },
    }
  : { messages: {}, config: {} };

const cta = (text: string, url = "#install") => ({
  id: "cta", kind: "cta" as const, placement: "below" as const, text, url, start: 12,
  background: "#C4F542", color: "#0A0A0B", fontSize: 20, radius: 12, padding: 16, pulse: true, shadow: true,
});

// Hero: the full VSL experience, with a live event log.
const log = $("#event-log");
void mount($("#hero-player"), {
  id: "hero",
  src: HLS,
  title: "OpenTurb demo",
  messages: playerTexts.messages,
  config: {
    ...playerTexts.config,
    autoplay: true,
    autoplayInteraction: false,
    poster: POSTER,
    progressSurgeSeconds: 4,
    progressSurgeTarget: 55,
    radius: 16,
    chaptersEnabled: true,
    chapters: [
      { title: tr("metrics.ch.hook"), at: 3 }, { title: tr("metrics.ch.problem"), at: 6 },
      { title: tr("metrics.ch.solution"), at: 9 }, { title: tr("metrics.ch.offer"), at: 12 },
    ],
    overlays: [{ id: "reveal", kind: "reveal", placement: "below", selector: "#hero-cta", start: 12, persist: true }],
    markers: [{ name: "offer", at: 12 }],
  },
  onEvent(event) {
    if (event.type === "heartbeat") return;
    const li = document.createElement("li");
    li.innerHTML = `<b>${event.type}</b><span>${event.position.toFixed(1)} s</span>`;
    log.prepend(li);
    while (log.children.length > 4) log.lastElementChild!.remove();
  },
});

// Smart progress explainer chart.
const W = 640, H = 300, P = { l: 44, r: 20, t: 16, b: 34 };
const D = 600;
function drawCurve() {
  const seconds = Number($<HTMLInputElement>("#pv-s").value);
  const target = Number($<HTMLInputElement>("#pv-t").value);
  $("#pv-s-out").textContent = `${seconds} s`;
  $("#pv-t-out").textContent = `${target}%`;
  $("#pv-seconds").textContent = `${seconds} s`;
  $("#pv-target").textContent = `${target}%`;
  const cfg = { progressMode: "surge" as const, progressSurgeSeconds: seconds, progressSurgeTarget: target, progressAdaptive: false };
  const x = (t: number) => P.l + (t / D) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / 100) * (H - P.t - P.b);
  const samples = Array.from({ length: 241 }, (_, i) => (i * D) / 240);
  const path = (f: (t: number) => number) => samples.map((t, i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(f(t)).toFixed(1)}`).join("");
  const grid = [0, 25, 50, 75, 100].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join("");
  const xs = [0, 2, 4, 6, 8, 10].map((m) => `<text x="${x(m * 60)}" y="${H - 10}" text-anchor="middle">${m}:00</text>`).join("");
  $("#curve").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Surge versus linear progress">
    ${grid}${xs}
    <path d="${path((t) => (100 * t) / D)}" class="linear"/>
    <path d="${path((t) => visualProgress(cfg, t, D))}" class="surge"/>
    <line class="cross" y1="${P.t}" y2="${H - P.b}" visibility="hidden"/>
    <circle class="dot-s" r="5" visibility="hidden"/><circle class="dot-l" r="5" visibility="hidden"/>
    <rect class="hit" x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}"/>
  </svg><div class="tip" hidden></div>`;
  const svg = $("#curve svg"), tip = $("#curve .tip");
  const hit = svg.querySelector(".hit")!, cross = svg.querySelector(".cross")!, ds = svg.querySelector(".dot-s")!, dl = svg.querySelector(".dot-l")!;
  hit.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    const t = Math.max(0, Math.min(D, ((((e as PointerEvent).clientX - box.left) * W) / box.width - P.l) / (W - P.l - P.r) * D));
    const s = visualProgress(cfg, t, D), l = (100 * t) / D;
    for (const [el, v] of [[ds, s], [dl, l]] as const) {
      el.setAttribute("cx", String(x(t)));
      el.setAttribute("cy", String(y(v)));
      el.setAttribute("visibility", "visible");
    }
    cross.setAttribute("x1", String(x(t)));
    cross.setAttribute("x2", String(x(t)));
    cross.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.innerHTML = `<b>${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}</b><br><i class="surge"></i>${tr("chart.surge")} ${s.toFixed(0)}%<br><i class="linear"></i>${tr("chart.linear")} ${l.toFixed(0)}%`;
    tip.style.left = `${(x(t) / W) * box.width}px`;
    tip.style.top = `${(y(s) / H) * box.height}px`;
  });
  hit.addEventListener("pointerleave", () => {
    tip.hidden = true;
    [cross, ds, dl].forEach((el) => el.setAttribute("visibility", "hidden"));
  });
}
$("#pv-s").addEventListener("input", drawCurve);
$("#pv-t").addEventListener("input", drawCurve);
drawCurve();

// Playground
const form = $<HTMLFormElement>("#pg-form");
let preview: OpenTurbPlayer | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const defaultsForPage: Partial<PlayerConfig> = { poster: POSTER, ...playerTexts.config };
function readForm() {
  const data = new FormData(form);
  const on = (k: string) => data.get(k) === "on";
  const config: Partial<PlayerConfig> = {
    color: String(data.get("color")).toUpperCase(),
    radius: Number(data.get("radius")),
    aspectRatio: data.get("aspectRatio") as PlayerConfig["aspectRatio"],
    autoplay: on("autoplay"),
    progress: on("progress"),
    progressMode: data.get("progressMode") as PlayerConfig["progressMode"],
    resume: on("resume"),
    pause: on("pause"),
    smallPlay: on("smallPlay"),
    timeline: on("timeline"),
    showTime: on("showTime"),
    volume: on("volume"),
    fullscreen: on("fullscreen"),
    speedControl: on("speedControl"),
    pip: on("pip"),
    smartPause: on("smartPause"),
  };
  if (on("cta")) config.overlays = [cta(pt ? "Quero agora →" : "Get instant access →", "https://example.com/checkout")];
  return { config };
}
// Show only options that differ from the defaults in the generated code.
const baseline: Record<string, unknown> = {
  color: "#C4F542", radius: 12, aspectRatio: "16/9", autoplay: false, progress: true, progressMode: "surge", resume: false,
  pause: true, smallPlay: true, timeline: false, showTime: false, volume: true, fullscreen: true, speedControl: false,
  pip: false, smartPause: false,
};
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
function render() {
  const { config } = readForm();
  const changed = Object.fromEntries(Object.entries(config).filter(([k, v]) => k === "overlays" || baseline[k] !== v));
  const ratio = config.aspectRatio || "16/9";
  const code = `<script src="https://cdn.jsdelivr.net/npm/openturb/dist/openturb.min.js" defer></script>
<div data-openturb-player="my-vsl"
     data-src="https://cdn.example.com/my-vsl/master.m3u8"
     data-config='${JSON.stringify(changed, null, 2).replace(/'/g, "&#39;").replace(/\n/g, "\n     ")}'
     style="aspect-ratio:${ratio}"></div>`;
  $("#pg-code").innerHTML = escapeHtml(code);
  clearTimeout(timer);
  timer = setTimeout(async () => {
    preview?.destroy();
    const el = $("#pg-player");
    el.style.aspectRatio = ratio;
    el.style.maxWidth = ratio === "9/16" ? "360px" : ratio === "1/1" ? "520px" : "";
    el.style.marginInline = "auto";
    preview = await mount(el, { id: "playground", src: HLS, messages: playerTexts.messages, preview: true, config: { ...defaultsForPage, ...config } });
  }, 150);
}
form.addEventListener("input", render);
render();
$("#copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("#pg-code").textContent || "");
  $("#copy").textContent = tr("pg.copied");
  setTimeout(() => ($("#copy").textContent = tr("pg.copy")), 1500);
});
