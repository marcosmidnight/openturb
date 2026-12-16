// Analytics section: the collector's own stats for the demo VSL (built by
// scripts/demo-metrics.mjs into public/metrics/data.json), drawn natively.
import { t } from "./i18n";

type Totals = { sessions: number; visitors: number; plays: number; play_rate: number; avg_watch_time: number; avg_percent_watched: number; completion_rate: number; clicks: number; click_rate: number };
type Row = Totals & { name: string };
type Stats = { duration: number; totals: Totals; retention: { at: number; share: number }[]; daily: { day: string; sessions: number; plays: number; clicks: number }[]; sources: Row[] };
type Data = { stats: Record<string, Stats> };

const CHAPTERS = [{ at: 0, key: "metrics.ch.intro" }, { at: 3, key: "metrics.ch.hook" }, { at: 6, key: "metrics.ch.problem" }, { at: 9, key: "metrics.ch.solution" }, { at: 12, key: "metrics.ch.offer" }];
const PERIODS = [[7, "metrics.p7"], [30, "metrics.p30"], [90, "metrics.p90"]] as const;
const SOURCES = ["", "meta", "google", "youtube"];
const NAMES: Record<string, string> = { meta: "Meta", google: "Google", youtube: "YouTube" };

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const nf = () => new Intl.NumberFormat(document.documentElement.lang);
const pct = (v: number) => (v * 100).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + "%";
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export async function mountMetrics() {
  const root = $("#metrics");
  if (!root) return;
  let data: Data;
  try {
    data = await (await fetch(new URL("metrics/data.json", document.baseURI))).json();
  } catch {
    root.hidden = true;
    return;
  }
  const state = { days: 30, source: "" };
  const seg = (el: HTMLElement, items: [string, string][], current: () => string, pick: (v: string) => void) => {
    el.innerHTML = items.map(([v, label]) => `<button type="button" data-v="${v}">${label}</button>`).join("");
    const sync = () => el.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === current())));
    el.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button");
      if (!b) return;
      pick(b.dataset.v!);
      sync();
      draw();
    });
    sync();
  };
  seg($("#m-period"), PERIODS.map(([d, k]) => [String(d), t(k)]), () => String(state.days), (v) => (state.days = Number(v)));
  seg($("#m-source"), SOURCES.map((s) => [s, s ? NAMES[s] : t("metrics.all")]), () => state.source, (v) => (state.source = v));

  function draw() {
    const s = data.stats[`${state.days}|${state.source}`] || data.stats[`${state.days}|`];
    const n = nf(), k = s.totals;
    $("#m-kpis").innerHTML = ([
      ["metrics.k.sessions", n.format(k.sessions), `${n.format(k.visitors)} ${t("metrics.k.visitors")}`],
      ["metrics.k.playRate", pct(k.play_rate), `${n.format(k.plays)} ${t("metrics.k.plays")}`],
      ["metrics.k.watch", time(k.avg_watch_time), t("metrics.k.perPlay")],
      ["metrics.k.watched", pct(k.avg_percent_watched), `${t("metrics.k.of")} ${time(s.duration)}`],
      ["metrics.k.completion", pct(k.completion_rate), t("metrics.k.reached")],
      ["metrics.k.clicks", n.format(k.clicks), `${pct(k.click_rate)} ${t("metrics.k.ofPlays")}`],
    ] as const).map(([key, v, d]) => `<div class="kpi glass"><small>${t(key)}</small><b>${v}</b><span>${d}</span></div>`).join("");
    retention(s);
    daily(s);
    $("#m-sources").innerHTML = `<table class="m-table"><tr><th>${t("metrics.t.source")}</th><th>${t("metrics.k.sessions")}</th><th>${t("metrics.k.watch")}</th><th>${t("metrics.k.clicks")}</th></tr>
      ${s.sources.map((r) => `<tr><td>${r.name === "(none)" ? t("metrics.direct") : NAMES[r.name] || r.name}<span class="bar" style="width:${(100 * r.sessions) / Math.max(1, s.totals.sessions)}%"></span></td><td>${n.format(r.sessions)}</td><td>${time(r.avg_watch_time)}</td><td>${n.format(r.clicks)}</td></tr>`).join("")}</table>`;
  }

  const W = 1000, H = 320, P = { l: 44, r: 12, t: 34, b: 30 };
  function retention(s: Stats) {
    const el = $("#m-retention");
    const x = (at: number) => P.l + (at / s.duration) * (W - P.l - P.r), y = (v: number) => P.t + (1 - v) * (H - P.t - P.b);
    const line = s.retention.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)},${y(p.share).toFixed(1)}`).join("");
    const grid = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${P.l - 10}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join("");
    const chapters = CHAPTERS.map((c, i) => {
      const end = CHAPTERS[i + 1]?.at ?? s.duration;
      return `<g class="chapter"><rect x="${x(c.at)}" y="${P.t}" width="${x(end) - x(c.at)}" height="${H - P.t - P.b}" fill="${i % 2 ? "rgba(10,10,11,.018)" : "transparent"}"/>
        ${c.at ? `<line x1="${x(c.at)}" x2="${x(c.at)}" y1="${P.t - 14}" y2="${H - P.b}" stroke="var(--line)" stroke-dasharray="2 4"/>` : ""}
        <text x="${(x(c.at) + x(end)) / 2}" y="${P.t - 16}" text-anchor="middle">${t(c.key)}</text></g>`;
    }).join("");
    const xs = [0, 4, 8, 12, s.duration].map((v) => `<text x="${x(v)}" y="${H - 8}" text-anchor="middle">${time(v)}</text>`).join("");
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("metrics.retention")}">
      <defs><linearGradient id="m-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#C4F542" stop-opacity=".7"/><stop offset="1" stop-color="#C4F542" stop-opacity="0"/></linearGradient></defs>
      ${chapters}${grid}${xs}
      <path d="${line}L${x(s.retention.at(-1)!.at)},${y(0)}L${x(s.retention[0].at)},${y(0)}Z" fill="url(#m-fill)"/>
      <path d="${line}" fill="none" stroke="var(--accent-2)" stroke-width="2.5" stroke-linejoin="round"/>
      <line class="cross" y1="${P.t}" y2="${H - P.b}" visibility="hidden"/><circle class="pt" r="5" fill="var(--accent-2)" stroke="#fff" stroke-width="2" visibility="hidden"/>
      <rect class="hit" x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}"/></svg><div class="tip" hidden></div>`;
    hover(el, s.retention.length, (i) => x(s.retention[i].at), (i) => y(s.retention[i].share), (i) => {
      const p = s.retention[i], ch = [...CHAPTERS].reverse().find((c) => p.at >= c.at)!;
      return `<b>${time(p.at)}</b> · ${t(ch.key)}<br><i class="surge"></i>${pct(p.share)} ${t("metrics.watching")}`;
    });
  }

  function daily(s: Stats) {
    const el = $("#m-daily"), d = s.daily, Hd = 300, Wd = 600;
    if (!d.length) return void (el.innerHTML = "");
    const max = Math.max(1, ...d.map((v) => v.sessions));
    const x = (i: number) => P.l + (d.length === 1 ? 0.5 : i / (d.length - 1)) * (Wd - P.l - P.r), y = (v: number) => 14 + (1 - v / max) * (Hd - 14 - P.b);
    const path = (key: "sessions" | "plays") => d.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v[key]).toFixed(1)}`).join("");
    const grid = [0, 0.5, 1].map((f) => `<line class="grid" x1="${P.l}" x2="${Wd - P.r}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${P.l - 10}" y="${y(max * f) + 4}" text-anchor="end">${nf().format(Math.round(max * f))}</text>`).join("");
    const every = Math.ceil(d.length / 5);
    const xs = d.map((v, i) => (i % every ? "" : `<text x="${x(i)}" y="${Hd - 8}" text-anchor="middle">${v.day.slice(5).replace("-", "/")}</text>`)).join("");
    el.innerHTML = `<svg viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="${t("metrics.daily")}">${grid}${xs}
      <path d="${path("sessions")}" fill="none" stroke="#A1A1AA" stroke-width="2" stroke-linejoin="round"/>
      <path d="${path("plays")}" fill="none" stroke="var(--accent-2)" stroke-width="2.5" stroke-linejoin="round"/>
      <line class="cross" y1="14" y2="${Hd - P.b}" visibility="hidden"/><circle class="pt" r="5" fill="var(--accent-2)" stroke="#fff" stroke-width="2" visibility="hidden"/>
      <rect class="hit" x="${P.l}" y="0" width="${Wd - P.l - P.r}" height="${Hd}"/></svg><div class="tip" hidden></div>`;
    hover(el, d.length, x, (i) => y(d[i].plays), (i) => `<b>${d[i].day}</b><br><i class="sessions"></i>${nf().format(d[i].sessions)} ${t("metrics.k.sessions").toLowerCase()}<br><i class="plays"></i>${nf().format(d[i].plays)} ${t("metrics.k.plays")}`, Hd, Wd);
  }

  function hover(el: HTMLElement, count: number, xOf: (i: number) => number, yOf: (i: number) => number, html: (i: number) => string, h = H, w = W) {
    const svg = el.querySelector("svg")!, tip = el.querySelector<HTMLElement>(".tip")!;
    const cross = svg.querySelector(".cross")!, pt = svg.querySelector(".pt")!;
    svg.querySelector(".hit")!.addEventListener("pointermove", (e) => {
      const box = svg.getBoundingClientRect(), px = (((e as PointerEvent).clientX - box.left) * w) / box.width;
      let i = 0, best = Infinity;
      for (let k = 0; k < count; k++) { const dist = Math.abs(xOf(k) - px); if (dist < best) [best, i] = [dist, k]; }
      for (const [a, v] of [["x1", xOf(i)], ["x2", xOf(i)]] as const) cross.setAttribute(a, String(v));
      pt.setAttribute("cx", String(xOf(i)));
      pt.setAttribute("cy", String(yOf(i)));
      cross.setAttribute("visibility", "visible");
      pt.setAttribute("visibility", "visible");
      tip.hidden = false;
      tip.innerHTML = html(i);
      const left = (xOf(i) / w) * box.width;
      tip.style.left = `${left}px`;
      tip.style.top = `${(yOf(i) / h) * box.height}px`;
      tip.style.transform = left > box.width * 0.7 ? "translate(calc(-100% - 14px),-50%)" : "translate(14px,-50%)";
    });
    svg.querySelector(".hit")!.addEventListener("pointerleave", () => {
      tip.hidden = true;
      cross.setAttribute("visibility", "hidden");
      pt.setAttribute("visibility", "hidden");
    });
  }

  draw();
}
