// Generate the README banners (brand/readme/*.svg).
//
//   node scripts/readme-banners.mjs
//
// Pure SVG, system fonts only, so GitHub renders them without external requests.
import fs from "node:fs";

const dir = new URL("../brand/readme/", import.meta.url);
fs.mkdirSync(dir, { recursive: true });

const C = {
  bg: "#F7F7F4", card: "#FFFFFF", text: "#0A0A0B", muted: "#5B5B63", dim: "#8E8E96",
  lime: "#C4F542", deep: "#4D7C0F", line: "#0A0A0B",
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const SANS = `font-family: Geist, -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", "Helvetica Neue", Arial, sans-serif;`;

// Same language as the landing page: warm off-white, blurred lime fields,
// frosted glass surfaces and thin type.
const defs = (w, h) => `
  <defs>
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M48 0H0V48" fill="none" stroke="${C.line}" stroke-opacity=".045"/>
    </pattern>
    <radialGradient id="fade" cx=".5" cy="0" r="1"><stop offset=".2" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <mask id="gridmask"><rect width="${w}" height="${h}" fill="url(#fade)"/></mask>
    <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${Math.round(h / 6)}"/></filter>
    <filter id="lift" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#0A0A0B" flood-opacity=".10"/></filter>
    <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".82"/><stop offset="1" stop-color="#fff" stop-opacity=".58"/></linearGradient>
    <linearGradient id="arc" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#A3E635"/><stop offset="1" stop-color="#65A30D"/></linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#A3E635"/><stop offset="1" stop-color="#65A30D"/></linearGradient>
    <style>
      .sans { ${SANS} }
      .mono { font-family: "Geist Mono", ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace; }
      .grow { animation: grow 6s cubic-bezier(.2,.9,.3,1) infinite; transform-box: fill-box; transform-origin: left; }
      @keyframes grow { 0% { transform: scaleX(0); } 70%,100% { transform: scaleX(1); } }
      .pulse { animation: pulse 1.8s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      @keyframes pulse { 50% { opacity: .55; } }
    </style>
  </defs>
  <rect width="${w}" height="${h}" fill="${C.bg}"/>
  <g filter="url(#soft)">
    <ellipse cx="${w * 0.82}" cy="${h * 0.05}" rx="${w * 0.26}" ry="${h * 0.55}" fill="${C.lime}" fill-opacity=".55"/>
    <ellipse cx="${w * 0.05}" cy="${h * 0.95}" rx="${w * 0.2}" ry="${h * 0.45}" fill="#D9F99D" fill-opacity=".6"/>
  </g>
  <rect width="${w}" height="${h}" fill="url(#grid)" mask="url(#gridmask)"/>`;

/** Frosted glass surface. */
const glass = (x, y, w, h, r, extra = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#glass)" stroke="#fff" stroke-opacity=".9" filter="url(#lift)" ${extra}/>`;
/** Glass pill with mono text; returns [svg, width]. */
const pill = (x, y, text, { color = C.muted, size = 12, mono = true, pad = 14 } = {}) => {
  const w = Math.round(text.length * size * (mono ? 0.62 : 0.56) + pad * 2), h = size + 16;
  return `${glass(x, y, w, h, h / 2)}<text x="${x + w / 2}" y="${y + h / 2 + size * 0.36}" class="${mono ? "mono" : "sans"}" font-size="${size}" fill="${color}" text-anchor="middle" letter-spacing="${mono ? 0.6 : 0}">${esc(text)}</text>`;
};

const mark = (x, y, s) => `
  <g transform="translate(${x} ${y}) scale(${s / 64})">
    <rect width="64" height="64" rx="16" fill="#fff"/>
    <rect x=".5" y=".5" width="63" height="63" rx="15.5" fill="none" stroke="${C.line}" stroke-opacity=".10"/>
    <path d="M32 11a21 21 0 1 1-20.6 16.9" fill="none" stroke="url(#arc)" stroke-width="6" stroke-linecap="round"/>
    <path d="M27 22.2v19.6c0 1 1.1 1.6 1.9 1.1l15.2-9.8c.8-.5.8-1.7 0-2.2L28.9 21.1c-.8-.5-1.9.1-1.9 1.1Z" fill="${C.text}"/>
  </g>`;

const svg = (w, h, label, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${body}\n</svg>\n`;

// ---------- hero ----------
const heroLabel = "OpenTurb: the open-source video sales letter player";
const hero = svg(1280, 460, heroLabel, `${defs(1280, 460)}
  ${mark(64, 52, 34)}
  <rect x="156" y="67" width="43" height="10" fill="${C.lime}"/>
  <text x="110" y="76" class="sans" font-size="21" font-weight="500" letter-spacing="-.6" fill="${C.text}">OpenTurb</text>
  ${pill(1048, 50, "MIT · OPEN SOURCE")}
  <text x="60" y="214" class="sans" font-size="76" font-weight="200" letter-spacing="-4" fill="${C.text}">The video player</text>
  <rect x="134" y="270" width="326" height="22" fill="${C.lime}"/>
  <text x="60" y="292" class="sans" font-size="76" font-weight="200" letter-spacing="-4" fill="${C.text}">for <tspan font-weight="300">sales letters</tspan>.</text>
  <text x="64" y="352" class="sans" font-size="21" font-weight="300" fill="${C.muted}" letter-spacing="-.2">Smart progress · muted autoplay hook · timed CTAs · honest analytics</text>
  <text x="64" y="408" class="mono" font-size="12" fill="${C.dim}" letter-spacing="2.4">MARCOSMIDNIGHT.COM</text>

  <!-- player, framed in glass like the landing page -->
  <g transform="translate(784 112)">
    ${glass(0, 0, 440, 262, 26)}
    <rect x="9" y="9" width="422" height="236" rx="19" fill="#1A1F16"/>
    <rect x="9" y="9" width="422" height="236" rx="19" fill="url(#arc)" fill-opacity=".18"/>
    <g class="pulse"><rect x="80" y="74" width="280" height="96" rx="16" fill="${C.lime}"/></g>
    <path d="M112 112h8l10-8v28l-10-8h-8z" fill="${C.text}"/>
    <path d="M136 113a10 10 0 0 1 0 14M140 108a16 16 0 0 1 0 24" fill="none" stroke="${C.text}" stroke-width="2.4" stroke-linecap="round"/>
    <text x="160" y="116" class="sans" font-size="15" font-weight="500" fill="${C.text}">Your video has started</text>
    <text x="160" y="137" class="sans" font-size="14" font-weight="400" fill="${C.text}" fill-opacity=".75">Click to listen</text>
    <rect x="9" y="239" width="422" height="6" fill="#fff" fill-opacity=".18"/>
    <rect x="9" y="239" width="270" height="6" fill="${C.lime}" class="grow"/>
  </g>
  ${pill(838, 396, "seek 0.2 s", { color: C.deep })}${pill(956, 396, "play 0.0 s", { color: C.deep })}${pill(1074, 396, "ready 0.0 s", { color: C.deep })}`);
fs.writeFileSync(new URL("hero.svg", dir), hero);

// ---------- feature illustrations (drawn in a 300×130 box) ----------
const T = (x, y, s, fill, txt, extra = "") =>
  `<text x="${x}" y="${y}" class="mono" font-size="${s}" fill="${fill}" ${extra}>${esc(txt)}</text>`;

const art = {
  progress: `
    <path d="M0 120H300M0 120V0" stroke="${C.line}" stroke-opacity=".12"/>
    <path d="M0 120L300 0" stroke="${C.dim}" stroke-dasharray="4 5" fill="none"/>
    <path d="M0 120C30 40 70 36 120 32S240 14 300 0" stroke="url(#bar)" stroke-width="3" fill="none"/>
    ${T(6, 112, 11, C.dim, "linear")}${T(150, 16, 11, C.deep, "smart")}`,
  hook: `
    <g class="pulse"><rect x="40" y="22" width="220" height="80" rx="16" fill="${C.lime}"/></g>
    <path d="M66 54h9l11-9v32l-11-9h-9z" fill="${C.text}"/>
    <path d="M92 56a11 11 0 0 1 0 18M97 49a19 19 0 0 1 0 32" fill="none" stroke="${C.text}" stroke-width="2.5" stroke-linecap="round"/>
    <text x="116" y="58" class="sans" font-size="14" font-weight="500" fill="${C.text}">Video started</text>
    <text x="116" y="78" class="sans" font-size="13" fill="${C.text}" fill-opacity=".8">Click to listen</text>`,
  resume: `
    <text x="150" y="30" class="sans" font-size="15" font-weight="300" fill="${C.muted}" text-anchor="middle">You were at 07:42</text>
    <rect x="30" y="52" width="116" height="44" rx="22" fill="${C.text}"/>
    <text x="88" y="79" class="sans" font-size="15" font-weight="400" fill="#fff" text-anchor="middle">Continue</text>
    <rect x="156.5" y="52.5" width="115" height="43" rx="21.5" fill="#fff" stroke="${C.line}" stroke-opacity=".12"/>
    <text x="214" y="79" class="sans" font-size="15" font-weight="400" fill="${C.text}" text-anchor="middle">Start over</text>`,
  timed: `
    <path d="M0 96H300" stroke="${C.line}" stroke-opacity=".15" stroke-width="4" stroke-linecap="round"/>
    <path d="M0 96H200" stroke="url(#bar)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="60" cy="96" r="6" fill="${C.bg}" stroke="${C.deep}" stroke-width="2"/>
    <circle cx="140" cy="96" r="6" fill="${C.bg}" stroke="${C.deep}" stroke-width="2"/>
    <circle cx="240" cy="96" r="6" fill="${C.lime}"/>
    ${T(42, 124, 11, C.dim, "0:45")}${T(122, 124, 11, C.dim, "4:10")}${T(222, 124, 11, C.deep, "10:12")}
    <rect x="176" y="22" width="128" height="40" rx="20" fill="${C.text}"/>
    <text x="240" y="47" class="sans" font-size="14" font-weight="400" fill="#fff" text-anchor="middle">Get access →</text>
    <path d="M240 62V84" stroke="${C.deep}" stroke-dasharray="3 3"/>`,
  locked: `
    <path d="M0 96H300" stroke="${C.line}" stroke-opacity=".15" stroke-width="4" stroke-linecap="round"/>
    <path d="M0 96H120" stroke="url(#bar)" stroke-width="4" stroke-linecap="round"/>
    <path d="M200 96h70" stroke="${C.dim}" stroke-width="2" stroke-dasharray="3 4"/>
    <path d="M270 88l12 8-12 8" stroke="${C.dim}" fill="none" stroke-width="2"/>
    <path d="M180 82l20 28M200 82l-20 28" stroke="#FF453A" stroke-width="3" stroke-linecap="round"/>
    <rect x="128" y="18" width="44" height="36" rx="9" fill="${C.text}"/>
    <path d="M138 18v-6a12 12 0 0 1 24 0v6" fill="none" stroke="${C.text}" stroke-width="4"/>
    <circle cx="150" cy="34" r="4" fill="${C.lime}"/><rect x="148.5" y="36" width="3" height="9" fill="${C.lime}"/>`,
  analytics: `
    <path d="M0 120H300M0 120V0" stroke="${C.line}" stroke-opacity=".12"/>
    <path d="M0 6C20 40 40 50 80 56S160 66 200 72S260 90 300 96V120H0Z" fill="${C.lime}" fill-opacity=".45"/>
    <path d="M0 6C20 40 40 50 80 56S160 66 200 72S260 90 300 96" stroke="url(#bar)" stroke-width="3" fill="none"/>
    <path d="M200 0V120" stroke="${C.deep}" stroke-dasharray="3 4"/>
    ${T(208, 14, 11, C.deep, "pitch · 61%")}${T(6, 112, 11, C.dim, "retention")}`,
  streaming: [["1080p", 300, C.dim], ["720p", 220, C.deep], ["480p", 150, C.dim], ["360p", 96, C.dim]].map(([q, w, c], i) => `
    ${T(0, 22 + i * 32, 12, c, q)}
    <rect x="64" y="${12 + i * 32}" width="${w - 64}" height="14" rx="3" fill="${i === 1 ? "url(#bar)" : C.line}" fill-opacity="${i === 1 ? 1 : 0.12}"/>`).join(""),
  dropin: `
    <rect x="0" y="10" width="300" height="104" rx="14" fill="#fff" fill-opacity=".7" stroke="${C.line}" stroke-opacity=".08"/>
    ${T(18, 44, 13, C.deep, "<openturb-player")}
    ${T(36, 68, 13, C.muted, 'src="/vsl.m3u8"')}
    ${T(18, 92, 13, C.deep, "></openturb-player>")}`,
  a11y: `
    ${[["CC", 52, true], ["3:12 · Offer", 128, false], ["PiP", 52, false]].reduce((acc, [l, w, on]) => {
      acc.out += `<rect x="${acc.x}.5" y="14.5" width="${w}" height="34" rx="17" fill="${on ? C.text : "#fff"}" fill-opacity="${on ? 1 : 0.7}" stroke="${C.line}" stroke-opacity="${on ? 0 : 0.1}"/>
    <text x="${acc.x + w / 2}" y="37" class="mono" font-size="13" fill="${on ? "#fff" : C.text}" text-anchor="middle">${l}</text>`;
      acc.x += w + 10;
      return acc;
    }, { x: 0, out: "" }).out}
    ${["←", "space", "→", "M", "F"].map((k, i) => {
      const xs = [0, 52, 160, 212, 264], ws = [44, 100, 44, 44, 36];
      return `<rect x="${xs[i]}.5" y="74.5" width="${ws[i]}" height="38" rx="10" fill="#fff" fill-opacity=".7" stroke="${C.line}" stroke-opacity=".1"/>
    <text x="${xs[i] + ws[i] / 2}" y="99" class="mono" font-size="13" fill="${C.muted}" text-anchor="middle">${k}</text>`;
    }).join("")}`,
  events: [["openturb:event", "play"], ["openturb:milestone", "50%"], ["openturb:event", "click"], ["openturb:milestone", "100%"]].map(([e, v], i) => `
    <circle cx="8" cy="${18 + i * 30}" r="4" fill="${i === 2 ? "#65A30D" : C.dim}"/>
    ${T(24, 23 + i * 30, 13, i === 2 ? C.text : C.muted, `${e} · ${v}`)}
    ${i === 2 ? T(300, 23 + i * 30, 12, C.deep, "→ fbq()", 'text-anchor="end"') : ""}`).join(""),
  delivery: [["fetch", "batch of 60", "sent", true], ["pagehide", "sendBeacon", "sent", true], ["offline", "saved locally", "queued", false], ["next visit", "replayed", "sent", true]].map(([a, b, c, ok], i) => `
    <circle cx="8" cy="${18 + i * 30}" r="4" fill="${ok ? "#65A30D" : C.dim}"/>
    ${T(24, 23 + i * 30, 13, C.text, a)}${T(124, 23 + i * 30, 13, C.muted, b)}
    ${T(300, 23 + i * 30, 12, ok ? C.deep : C.dim, c, 'text-anchor="end"')}`).join(""),
  safe: `
    <rect x="0" y="4" width="300" height="116" rx="14" fill="#fff" fill-opacity=".7" stroke="${C.line}" stroke-opacity=".08"/>
    ${[['"radius": 999', "→ 40"], ['"color": "red"', "→ default"], ['"url": "javascript:…"', "✕ dropped"]].map(([k, v], i) => `
    ${T(16, 36 + i * 30, 13, C.muted, k)}${T(284, 36 + i * 30, 12, i === 2 ? "#DC2626" : C.deep, v, 'text-anchor="end"')}`).join("")}`,
};

export const features = [
  ["progress", "Smart Progress Bar", "Feels short at the start, lands exactly at 100%."],
  ["hook", "Muted Autoplay Hook", "Starts silent. One click to listen."],
  ["resume", "Resume Prompt", "Returning visitors pick up where they left off."],
  ["timed", "Timed Content", "CTAs and headlines on the exact second."],
  ["locked", "Locked Narrative", "Nobody skips to the price."],
  ["analytics", "Honest Analytics", "Real watch time. Your server. No cookies."],
  ["streaming", "Streaming Done Right", "HLS that starts fast on any connection."],
  ["dropin", "Drop-in & Isolated", "One tag. Your CSS stays out of the player."],
  ["a11y", "Accessible by Default", "Keyboard, captions, chapters, reduced motion."],
  ["events", "Conversion Events", "Fire your pixel at the moments that matter."],
  ["delivery", "No Lost Views", "Closed tabs and flaky networks don't erase data."],
  ["safe", "Safe Configuration", "Options from any CMS can't break your page."],
];

features.forEach(([key, name, line], i) => {
  const n = String(i + 1).padStart(2, "0");
  const total = String(features.length).padStart(2, "0");
  const label = `${n} · ${name}: ${line}`;
  const steps = features.map((_, j) =>
    `<rect x="${64 + j * 18}" y="214" width="${j === i ? 26 : 10}" height="4" rx="2" transform="translate(${j > i ? 16 : 0} 0)" fill="${C.text}" fill-opacity="${j === i ? 1 : 0.14}"/>`).join("");
  const out = svg(1280, 260, label, `${defs(1280, 260)}
  ${pill(64, 44, `FEATURE ${n} / ${total}`, { color: C.deep })}
  <text x="60" y="150" class="sans" font-size="54" font-weight="200" letter-spacing="-2.6" fill="${C.text}">${esc(name)}</text>
  <text x="64" y="188" class="sans" font-size="21" font-weight="300" fill="${C.muted}" letter-spacing="-.2">${esc(line)}</text>
  ${steps}
  ${glass(860, 36, 360, 188, 24)}
  <g transform="translate(890 66)">${art[key]}</g>`);
  fs.writeFileSync(new URL(`feature-${n}-${key}.svg`, dir), out);
});

console.log(`wrote ${features.length + 1} banners to brand/readme/`);
