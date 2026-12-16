// Dependency-free SVG charts for the panel.
import { esc, fmt, mediaUrl } from "./lib.js";

const NS = "http://www.w3.org/2000/svg";

/** Re-render `draw(width)` whenever the container is resized. Returns a disposer. */
function responsive(el, draw) {
  let last = 0;
  const run = () => {
    const w = Math.round(el.clientWidth);
    if (w && w !== last) {
      last = w;
      draw(w);
    }
  };
  const ro = new ResizeObserver(run);
  ro.observe(el);
  run();
  return () => ro.disconnect();
}

/**
 * Retention curve(s): share of plays still watching at each point of the video.
 *   series: [{ name, color, data: number[] (0–1, equal bins), dashed? }]
 *   duration: seconds (x axis), pitch: seconds or 0, src: video URL for frame previews.
 *   percentAxis: label x as % of the video instead of time.
 */
export function retentionChart(el, { series, duration, pitch = 0, src = "", poster = "", percentAxis = false, height = 340 }) {
  el.classList.add("chart");
  el.innerHTML = "";
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  const frame = document.createElement("div");
  frame.className = "frame";
  frame.hidden = true;
  let video = null;
  const canPreview = src && !/\.m3u8(?:[?#]|$)/i.test(src);
  if (canPreview) {
    video = document.createElement("video");
    video.muted = true;
    video.preload = "metadata";
    video.playsInline = true;
    video.src = mediaUrl(src);
    if (poster) video.poster = mediaUrl(poster);
    frame.append(video);
  }
  const svgBox = document.createElement("div");
  el.append(svgBox, frame, tip);
  const xLabel = (t) => (percentAxis ? Math.round((t / (duration || 1)) * 100) + "%" : fmt.time(t));

  const dispose = responsive(el, (width) => {
    const pad = { l: 44, r: 12, t: 12, b: 28 };
    const w = width - pad.l - pad.r, h = height - pad.t - pad.b;
    const bins = series[0]?.data.length || 1;
    const x = (i) => pad.l + (i / bins) * w;
    const y = (v) => pad.t + (1 - v) * h;
    let svg = `<svg xmlns="${NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Gráfico de retenção">`;
    for (let p = 0; p <= 100; p += 20) svg += `<line x1="${pad.l}" x2="${pad.l + w}" y1="${y(p / 100)}" y2="${y(p / 100)}" class="grid"/><text x="${pad.l - 8}" y="${y(p / 100) + 4}" class="axis" text-anchor="end">${p}%</text>`;
    const ticks = Math.max(2, Math.min(8, Math.floor(w / 110)));
    for (let i = 0; i <= ticks; i++) {
      const t = (duration * i) / ticks;
      svg += `<text x="${pad.l + (i / ticks) * w}" y="${height - 8}" class="axis" text-anchor="${i === 0 ? "start" : i === ticks ? "end" : "middle"}">${xLabel(t)}</text>`;
    }
    if (pitch > 0 && duration > 0 && pitch < duration) {
      const px = pad.l + (pitch / duration) * w;
      svg += `<line x1="${px}" x2="${px}" y1="${pad.t}" y2="${pad.t + h}" class="pitch"/><text x="${px + 6}" y="${pad.t + 14}" class="pitch-label">Pitch ${fmt.time(pitch)}</text>`;
    }
    series.forEach((s, k) => {
      if (!s.data.length) return;
      let d = `M${x(0)},${y(s.data[0])}`;
      s.data.forEach((v, i) => {
        d += `H${x(i)}V${y(v)}`;
      });
      d += `H${x(bins)}`;
      if (series.length === 1 || (k === 0 && !s.dashed && series.every((o, j) => j === 0 || o.dashed)))
        svg += `<path d="${d}V${y(0)}H${x(0)}Z" fill="${s.color}" opacity=".14"/>`;
      svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" ${s.dashed ? 'stroke-dasharray="6 5"' : ""} stroke-linejoin="round"/>`;
    });
    svg += `<line class="cursor" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + h}" visibility="hidden"/>`;
    svg += `<rect class="hit" x="${pad.l}" y="${pad.t}" width="${w}" height="${h}" fill="transparent"/></svg>`;
    svgBox.innerHTML = svg;
    const hit = svgBox.querySelector(".hit"), cursor = svgBox.querySelector(".cursor");
    let pending = 0;
    hit.onpointermove = (e) => {
      const r = hit.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(0.9999, (e.clientX - r.left) / r.width));
      const i = Math.floor(ratio * bins);
      const t = ratio * duration;
      const cx = pad.l + ratio * w;
      cursor.setAttribute("x1", cx);
      cursor.setAttribute("x2", cx);
      cursor.setAttribute("visibility", "visible");
      tip.hidden = false;
      tip.innerHTML = `<b>${xLabel(t)}</b>${series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${fmt.pct1(s.data[i] ?? 0)}</b></div>`).join("")}`;
      const left = Math.min(width - tip.offsetWidth - 4, Math.max(4, cx + 14));
      tip.style.left = `${cx > width - tip.offsetWidth - 30 ? cx - tip.offsetWidth - 14 : left}px`;
      tip.style.top = `${pad.t + 8}px`;
      if (video && !percentAxis) {
        frame.hidden = false;
        frame.style.left = `${Math.min(width - 168, Math.max(pad.l, cx - 80))}px`;
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(() => {
          if (Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration - 0.05, t);
        });
      }
    };
    hit.onpointerleave = () => {
      cursor.setAttribute("visibility", "hidden");
      tip.hidden = true;
      frame.hidden = true;
    };
  });
  return dispose;
}

/**
 * Daily line chart. series: [{ name, color, values: number[], format: (v) => string }].
 * With several series each one is scaled to its own maximum (the tooltip shows real values).
 */
export function lineChart(el, { labels, series, height = 320 }) {
  el.classList.add("chart");
  el.innerHTML = "";
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  const box = document.createElement("div");
  el.append(box, tip);
  const single = series.length === 1;
  return responsive(el, (width) => {
    const pad = { l: single ? 52 : 16, r: 16, t: 14, b: 30 };
    const w = width - pad.l - pad.r, h = height - pad.t - pad.b;
    const n = labels.length;
    const x = (i) => pad.l + (n <= 1 ? w / 2 : (i / (n - 1)) * w);
    const max = (s) => Math.max(...s.values, 0) || 1;
    let svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
    for (let k = 0; k <= 4; k++) {
      const gy = pad.t + (k / 4) * h;
      svg += `<line x1="${pad.l}" x2="${pad.l + w}" y1="${gy}" y2="${gy}" class="grid"/>`;
      if (single) svg += `<text x="${pad.l - 8}" y="${gy + 4}" class="axis" text-anchor="end">${esc(series[0].format(max(series[0]) * (1 - k / 4)))}</text>`;
    }
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 90))));
    labels.forEach((l, i) => {
      if (i % every === 0 || i === n - 1) svg += `<text x="${x(i)}" y="${height - 8}" class="axis" text-anchor="middle">${esc(l)}</text>`;
    });
    for (const s of series) {
      const m = max(s);
      const pts = s.values.map((v, i) => `${x(i)},${pad.t + (1 - v / m) * h}`);
      if (single) svg += `<path d="M${pts.join("L")}L${x(n - 1)},${pad.t + h}L${x(0)},${pad.t + h}Z" fill="${s.color}" opacity=".12"/>`;
      svg += `<path d="M${pts.join("L")}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`;
      if (n <= 45) s.values.forEach((v, i) => (svg += `<circle cx="${x(i)}" cy="${pad.t + (1 - v / m) * h}" r="2.5" fill="${s.color}"/>`));
    }
    svg += `<line class="cursor" y1="${pad.t}" y2="${pad.t + h}" visibility="hidden"/><rect class="hit" x="${pad.l}" y="0" width="${w}" height="${height}" fill="transparent"/></svg>`;
    box.innerHTML = svg;
    const hit = box.querySelector(".hit"), cursor = box.querySelector(".cursor");
    hit.onpointermove = (e) => {
      const r = hit.getBoundingClientRect();
      const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))));
      cursor.setAttribute("x1", x(i));
      cursor.setAttribute("x2", x(i));
      cursor.setAttribute("visibility", "visible");
      tip.hidden = false;
      tip.innerHTML = `<b>${esc(labels[i])}</b>${series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${esc(s.format(s.values[i]))}</b></div>`).join("")}`;
      tip.style.left = `${x(i) > width / 2 ? x(i) - tip.offsetWidth - 12 : x(i) + 12}px`;
      tip.style.top = `${pad.t}px`;
    };
    hit.onpointerleave = () => {
      tip.hidden = true;
      cursor.setAttribute("visibility", "hidden");
    };
  });
}

/** Funnel: steps [{ label, value }] as vertical bars relative to the first step. */
export function funnelChart(el, steps) {
  const first = steps[0]?.value || 0;
  el.innerHTML = `<div class="funnel">${steps.map((s, i) => {
    const share = first ? s.value / first : 0;
    const prev = i ? steps[i - 1].value : 0;
    const step = i && prev ? s.value / prev : null;
    return `<div class="funnel-col">
      <div class="funnel-bar-wrap"><div class="funnel-badge"><b>${fmt.pct1(share)}</b><small>${fmt.n(s.value)}</small></div>
        <div class="funnel-bar" style="height:${Math.max(1.5, share * 100)}%;opacity:${1 - i * 0.12}"></div></div>
      <div class="funnel-label">${i + 1}. ${esc(s.label)}</div>
      ${step != null ? `<div class="funnel-step" title="Conversão a partir da etapa anterior">→ ${fmt.pct1(step)}</div>` : '<div class="funnel-step">&nbsp;</div>'}
    </div>`;
  }).join("")}</div>`;
}

const DAYS = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
/** Weekday × 2-hour heatmap. values[weekday][slot]; levels by share of the maximum. */
export function heatmap(el, values, format) {
  const max = Math.max(0, ...values.flat());
  const level = (v) => (!v || !max ? 0 : v / max > 0.75 ? 4 : v / max > 0.5 ? 3 : v / max > 0.25 ? 2 : 1);
  let html = '<div class="heat">';
  for (let slot = 0; slot < 12; slot++) {
    html += `<div class="heat-h">${slot * 2}h–${slot * 2 + 2}h</div>`;
    for (let d = 0; d < 7; d++) {
      const v = values[d][slot];
      html += `<div class="heat-c l${level(v)}" title="${DAYS[d]} ${slot * 2}h–${slot * 2 + 2}h: ${esc(format(v))}"></div>`;
    }
  }
  html += '<div></div>' + DAYS.map((d) => `<div class="heat-d">${d}</div>`).join("") + "</div>";
  el.innerHTML = html;
}
