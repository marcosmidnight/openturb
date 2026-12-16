// Build the static metrics demo (site/public/metrics/): the real collector dashboard,
// fed with stats the real collector computed from simulated visits to the demo VSL.
//
//   node scripts/demo-metrics.mjs
//
// The visits follow the hero player's script (site/main.ts): chapters at 3/6/9 s and
// the offer with its CTA at 12 s, so the retention curve drops where a real one would.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createCollector } from "../server/collector.mjs";

const root = new URL("../", import.meta.url);
const out = (p) => new URL(p, root).pathname;
const VSL = "hero";
const OFFER = 12;
const DAYS = 90;
const PERIODS = [1, 7, 30, 90, 365];

let duration = 16;
try {
  duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out("site/public/media/demo.mp4")]).toString()) || duration;
} catch { /* ffprobe missing: keep the default */ }
duration = Math.round(duration * 10) / 10;

const collector = createCollector({ adminToken: "demo" });
const insertS = collector.db.prepare(`INSERT INTO sessions (id, vsl, device_id, started_at, last_at, duration, source, campaign) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
const insertE = collector.db.prepare(`INSERT INTO events (session_id, seq, type, position, from_pos, to_pos, elapsed, rate, at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`);

let seed = 17828236;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// [source, campaign, share of traffic, play rate, attention multiplier]
const sources = [
  ["meta", "black-friday", 0.5, 0.74, 0.9],
  ["google", "search-brand", 0.22, 0.86, 1.25],
  ["youtube", "retargeting", 0.18, 0.8, 1.5],
  ["", "", 0.1, 0.7, 1],
];

const now = Date.now();
collector.db.exec("BEGIN");
// Whole days only: today would show up as a partial, falling day on the chart.
for (let d = DAYS; d >= 1; d--) {
  // Traffic grows over the quarter, with a campaign spike two weeks ago.
  const n = Math.round(70 + (DAYS - d) * 1.4 + 35 * Math.sin(d / 5) + rnd() * 25 + (d >= 12 && d <= 16 ? 140 : 0));
  for (let k = 0; k < n; k++) {
    const id = `s${d}-${k}`;
    let acc = 0;
    const r = rnd();
    const [source, campaign, , playRate, attention] = sources.find(([, , w]) => (acc += w) >= r) || sources[0];
    const start = new Date(Math.floor(now / 86400000) * 86400000 - d * 86400000 + rnd() * 86000000);
    const device = rnd() < 0.12 ? `dev${d}-${k % 40}` : `dev${d}-${k}`;
    insertS.run(id, VSL, device, start.toISOString(), start.toISOString(), duration, source, campaign);
    if (rnd() > playRate) continue;

    // Steep loss in the first seconds, a second drop when the offer starts, then the closers stay.
    let watched = -Math.log(1 - rnd() * 0.999) * 7.5 * attention;
    if (watched > OFFER - 0.5 && rnd() < 0.38) watched = OFFER - 0.5 + rnd() * 1.2;
    if (watched > duration * 0.7 && rnd() < 0.55) watched = duration;
    watched = Math.min(duration, Math.max(0.4, watched));

    insertE.run(id, 0, "play", 0, null, null, 0, start.toISOString());
    let seq = 1;
    for (let t = 0; t < watched; t += 2) {
      const to = Math.min(watched, t + 2);
      insertE.run(id, seq++, "heartbeat", to, t, to, to - t, new Date(+start + to * 1000).toISOString());
    }
    if (watched >= OFFER && rnd() < (source === "google" ? 0.16 : 0.09))
      insertE.run(id, seq++, "click", watched, null, null, 0, new Date(+start + watched * 1000).toISOString());
    if (watched >= duration) insertE.run(id, seq++, "complete", duration, null, null, 0, new Date(+start + duration * 1000).toISOString());
  }
}
collector.db.exec("COMMIT");

const stats = {};
for (const days of PERIODS) {
  const from = new Date(now - days * 86400000).toISOString();
  const base = collector.stats({ vsl: VSL, from });
  stats[`${days}|`] = base;
  for (const s of base.sources) if (s.name !== "(none)") stats[`${days}|${s.name}`] = collector.stats({ vsl: VSL, from, source: s.name });
}
collector.close();

const dir = out("site/public/metrics/");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(dir + "data.json", JSON.stringify({ generated: new Date(now).toISOString(), videos: [{ vsl: VSL, sessions: stats["90|"].totals.sessions }], stats }));

// The dashboard, unchanged, with a fetch shim that answers its API calls from data.json.
const shim = `<script>
sessionStorage.setItem("openturb-token", "demo");
const demoData = fetch("data.json").then((r) => r.json());
const json = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
window.fetch = async (input) => {
  const d = await demoData, url = new URL(String(input), location.href);
  if (url.pathname.endsWith("/api/videos")) return json({ videos: d.videos });
  const ago = (Date.now() - Date.parse(url.searchParams.get("from"))) / 864e5;
  const days = ${JSON.stringify(PERIODS)}.reduce((a, b) => (Math.abs(b - ago) < Math.abs(a - ago) ? b : a));
  return json(d.stats[days + "|" + (url.searchParams.get("source") || "")] || d.stats[days + "|"]);
};
</script>`;
const banner = `<div class="demo-note" data-pt="<b>Dados de demonstração.</b> Visitas simuladas à VSL de exemplo de ${duration.toFixed(0)} segundos da página inicial, agregadas pelo coletor real do OpenTurb. <a href='../index.html'>← Voltar ao site</a>"><b>Demo data.</b> Simulated visits to the ${duration.toFixed(0)}-second example VSL on the home page, aggregated by the real OpenTurb collector. <a href="../index.html">← Back to the site</a></div>
<script data-note>{const n=document.currentScript.previousElementSibling,l=localStorage.getItem("openturb-site-lang")||navigator.language;if(l.toLowerCase().startsWith("pt"))n.innerHTML=n.dataset.pt;}</script>`;
let html = fs.readFileSync(out("server/dashboard.html"), "utf8")
  .replace("<title>OpenTurb · Analytics</title>", "<title>OpenTurb · Analytics demo</title>")
  .replace("</style>", ".demo-note{max-width:1180px;margin:20px auto 0;padding:12px 20px;border-radius:999px;background:var(--lime);color:var(--fg);font-size:13px;font-weight:300}.demo-note b{font-weight:500}@media(max-width:1220px){.demo-note{margin-inline:20px}}.demo-note a{color:inherit;font-weight:600;margin-left:6px}#logout{display:none}\n</style>")
  .replace('<main id="app">', banner + '\n<main id="app">')
  .replace("<script>", shim + "\n<script>")
  // Microsoft Clarity for the published demo page only (not the collector's own dashboard).
  .replace("</head>", `<script>(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","zu6jmby3ca");</script>\n</head>`);
fs.writeFileSync(dir + "index.html", html);

const t = stats["30|"].totals;
console.log(`metrics demo: ${stats["90|"].totals.sessions} sessions, ${duration}s video, last 30 days play rate ${(t.play_rate * 100).toFixed(1)}%, completion ${(t.completion_rate * 100).toFixed(1)}%`);
