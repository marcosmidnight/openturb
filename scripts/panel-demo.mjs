// Run the admin panel locally with realistic demo data.
//
//   npm run panel:demo            → http://localhost:8787/admin  (token: demo)
//
// Creates data/panel-demo/ from scratch on every start: three videos using the
// site's demo clip, 30 days of simulated visits (countries, devices, UTMs,
// clicks and sales), a running A/B test, domains, and a handful of "live"
// viewers that keep watching while the server runs. Never point this at a
// real database: it deletes the folder it uses.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createCollector, defaultPlayerScript } from "../server/collector.mjs";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const dir = path.join(root, "data", "panel-demo");
const media = path.join(dir, "media");
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(media, { recursive: true });
fs.copyFileSync(path.join(root, "site/public/media/demo.mp4"), path.join(media, "demo.mp4"));
fs.copyFileSync(path.join(root, "site/public/media/poster.jpg"), path.join(media, "poster.jpg"));

let duration = 16;
try {
  duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(media, "demo.mp4")]).toString()) || duration;
} catch { /* ffprobe missing: keep the default */ }
duration = Math.round(duration * 10) / 10;
const PITCH = Math.round(duration * 0.72);

const port = Number(process.env.PORT) || 8787;
const collector = createCollector({
  database: path.join(dir, "openturb.sqlite"),
  adminToken: process.env.OPENTURB_ADMIN_TOKEN || "demo",
  playerScript: defaultPlayerScript,
  mediaDir: media,
  version: JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version + " · demo",
});
const db = collector.db;

let seed = 20261213;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (pairs) => {
  let r = rnd() * pairs.reduce((n, p) => n + p[1], 0);
  return (pairs.find((p) => (r -= p[1]) < 0) || pairs[0])[0];
};
const iso = (ms) => new Date(ms).toISOString();
const now = Date.now();

// ------------------------------------------------------------------ catalog
const pt = { autoplayTitle: "Seu vídeo já começou", autoplaySubtitle: "Clique para ouvir", resumeMessage: "Você já começou a assistir a este vídeo",
  resumeContinue: "Continuar assistindo?", resumeRestart: "Assistir do início?", resumeFinished: "Você já assistiu a este vídeo", resumeReplay: "Assistir novamente" };
const messages = { watch: "Assistir ao vídeo", clickToPlay: "Clique para assistir", play: "Reproduzir", pause: "Pausar", replay: "Assistir novamente", unmute: "Ativar som", paused: "Pausado", ended: "Vídeo encerrado" };
const cta = (start, color) => ({ id: "cta-compra", kind: "cta", placement: "below", text: "Quero garantir minha vaga", url: "https://pay.exemplo.com/checkout/oferta", start, end: 0,
  newTab: true, persist: true, scroll: true, pulse: true, shadow: true, color: "#0A0A0B", background: color, fontSize: 20, radius: 12, padding: 16, image: "", selector: "" });
const ts = iso(now - 32 * 86400000);
db.prepare("INSERT INTO folders (id, name, created_at) VALUES (?, ?, ?)").run("lancamento", "Lançamento de dezembro", ts);
const insertVideo = db.prepare(`INSERT INTO videos (id, title, src, poster, duration, folder_id, config, pixels, pitch_time, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const videos = [
  { id: "vsl-principal", title: "VSL Principal · Método 21 Dias", folder: null, color: "#C4F542", weight: 0.55, playRate: 0.78, attention: 1.05, convert: 0.34 },
  { id: "vsl-gancho-b", title: "VSL Gancho B · Pergunta direta", folder: null, color: "#F59E0B", weight: 0.3, playRate: 0.84, attention: 1.25, convert: 0.38 },
  { id: "depoimentos", title: "Depoimentos de alunas", folder: "lancamento", color: "#60A5FA", weight: 0.15, playRate: 0.6, attention: 0.8, convert: 0.12 },
];
for (const v of videos) {
  const config = {
    ...pt, messages, color: v.color, textColor: "#0A0A0B", autoplay: v.id !== "depoimentos", autoplayBackground: v.color, resume: true, progress: true,
    aspectRatio: "16/9", radius: 14, overlays: v.id === "depoimentos" ? [] : [cta(PITCH, v.color),
      { id: "headline-topo", kind: "headline", placement: "above", text: "Assista até o final: a oferta aparece só uma vez", start: 0, end: 0, color: "#0A0A0B", background: "#00000000", fontSize: 22, radius: 8, padding: 8 }],
  };
  insertVideo.run(v.id, v.title, "/media/demo.mp4", "/media/poster.jpg", duration, v.folder, JSON.stringify(config),
    JSON.stringify({ meta: true, ga4: false, play: true, cta: true, milestones: [25, 50, 75], pitch: true }), v.id === "depoimentos" ? 0 : PITCH, ts, ts);
}
db.prepare("INSERT INTO ab_tests (id, name, variants, status, winner, created_at) VALUES (?, ?, ?, 'running', '', ?)")
  .run("teste-gancho", "Gancho: história vs pergunta direta", JSON.stringify([{ video: "vsl-principal", weight: 50 }, { video: "vsl-gancho-b", weight: 50 }]), iso(now - 14 * 86400000));
for (const d of ["minhaoferta.com.br", "metodo21dias.com"]) db.prepare("INSERT INTO domains (domain, created_at) VALUES (?, ?)").run(d, ts);
const audit = db.prepare("INSERT INTO audit (at, action, target, detail) VALUES (?, ?, ?, ?)");
[
  [31, "vídeo criado", "VSL Principal · Método 21 Dias", "vsl-principal"], [31, "domínio adicionado", "minhaoferta.com.br", ""], [24, "vídeo criado", "VSL Gancho B · Pergunta direta", "vsl-gancho-b"],
  [14, "teste A/B criado", "Gancho: história vs pergunta direta", "teste-gancho"], [6, "vídeo editado", "VSL Principal · Método 21 Dias", "config, pitch_time"], [2, "configurações alteradas", "", "platforms"],
].forEach(([d, a, t, x]) => audit.run(iso(now - d * 86400000), a, t, x));
for (const [k, v] of [["platforms", '["Hotmart","Kiwify"]'], ["param", "sck"], ["currency", "BRL"]]) db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run("panel:" + k, v);

// ---------------------------------------------------------------- audience
const COUNTRIES = [["BR", 82], ["PT", 7], ["US", 4], ["AO", 2.5], ["MZ", 1.5], ["JP", 1], ["ES", 1], ["", 1]];
const UAS = [
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0", 22],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", 14],
  ["Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", 20],
  ["Mozilla/5.0 (Linux; Android 14; moto g84) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0]", 14],
  ["Mozilla/5.0 (Linux; Android 13; SM-A145M) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36", 5],
  ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", 12],
  ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0", 3],
  ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", 6],
  ["Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", 2],
  ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", 2],
];
// [utm_source, utm_medium, campaigns, share, attention multiplier]
const TRAFFIC = [
  ["facebook", "cpc", ["BF-ABO-Mulheres-35+", "BF-CBO-Lookalike-1%", "Remarketing-7d"], 46, 0.95],
  ["instagram", "cpc", ["Reels-Depoimento", "Stories-Oferta"], 18, 0.9],
  ["google", "cpc", ["Search-Marca", "Search-Concorrentes"], 14, 1.3],
  ["youtube", "video", ["InStream-Gancho"], 9, 1.15],
  ["email", "newsletter", ["Lista-Leads-Dez"], 6, 1.5],
  ["", "", [""], 7, 1],
];
const ORIGINS = [["https://minhaoferta.com.br", 70], ["https://lp.minhaoferta.com.br", 18], ["https://metodo21dias.com", 10], ["https://copiaoferta.site", 2]];
const HOUR = [1, 0.6, 0.3, 0.2, 0.2, 0.3, 0.6, 1, 1.4, 1.6, 1.7, 1.8, 2, 1.9, 1.7, 1.7, 1.8, 2, 2.4, 2.8, 3.1, 3, 2.4, 1.6];

const insertSession = db.prepare(`INSERT INTO sessions (id, vsl, device_id, started_at, last_at, duration, origin, page_url, referrer, campaign, source, traffic, language, screen, user_agent, player_version, event_count, country, ab_test)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '0.1.0', ?, ?, ?)`);
const insertEvent = db.prepare("INSERT INTO events (session_id, seq, type, position, from_pos, to_pos, elapsed, rate, at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)");
const insertConversion = db.prepare("INSERT INTO conversions (id, vsl, session_id, device_id, value, currency, platform, external_id, status, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)");

function visit(video, start, live = false) {
  const id = crypto.randomUUID();
  const country = pick(COUNTRIES);
  const ua = pick(UAS);
  const [source, medium, campaigns, , attention] = pick(TRAFFIC.map((t) => [t, t[3]]));
  const campaign = campaigns[Math.floor(rnd() * campaigns.length)];
  const origin = pick(ORIGINS);
  const traffic = source ? { utm_source: source, utm_medium: medium, utm_campaign: campaign, utm_content: pick([["criativo-01", 3], ["criativo-02", 2], ["criativo-video-03", 2]]) } : {};
  const device = `d-${Math.floor(rnd() * 1e9).toString(36)}`;
  const ab = video.id !== "depoimentos" && start > now - 14 * 86400000 ? "teste-gancho" : "";
  let seq = 0, at = start, last = start;
  const events = [];
  const played = rnd() < video.playRate * (source === "email" ? 1.1 : 1);
  if (played) {
    events.push(["play", 0, null, null, 0]);
    let watched = -Math.log(1 - rnd() * 0.999) * duration * 0.33 * attention * video.attention;
    if (watched > PITCH - 0.5 && rnd() < 0.35) watched = PITCH - 0.5 + rnd();
    if (watched > duration * 0.8 && rnd() < 0.6) watched = duration;
    watched = Math.min(duration, Math.max(0.5, watched));
    if (live) watched = Math.min(watched, duration * rnd());
    for (let t = 0; t < watched; t += 2) {
      const to = Math.min(watched, t + 2);
      events.push(["heartbeat", to, t, to, to - t]);
    }
    if (!live && watched >= PITCH && video.id !== "depoimentos" && rnd() < 0.24 * attention) {
      events.push(["click", watched, null, null, 0]);
      if (rnd() < video.convert) {
        const usd = country === "US";
        insertConversion.run(crypto.randomUUID(), video.id, id, device, usd ? 47 : pick([[197, 6], [297, 3], [97, 1]]), usd ? "USD" : "BRL", pick([["hotmart", 3], ["kiwify", 2]]),
          "HP" + Math.floor(rnd() * 1e8), iso(start + watched * 1000 + 60000 + rnd() * 600000));
      }
    }
    if (watched >= duration) events.push(["ended", duration, null, null, 0]);
    else if (!live) events.push(["exit", watched, null, null, 0]);
  }
  insertSession.run(id, video.id, device, iso(start), iso(start), duration, origin, origin + "/oferta", source === "facebook" ? "https://l.facebook.com/" : source === "google" ? "https://www.google.com/" : "",
    campaign, source, JSON.stringify(traffic), country === "BR" || !country ? "pt-BR" : country === "PT" ? "pt-PT" : "en-US", /Mobile|iPhone|Android/.test(ua) ? "390x844" : "1920x1080", ua, events.length, country, ab);
  for (const [type, position, from, to, elapsed] of events) {
    at = start + (to ?? position) * 1000 + 300;
    last = at;
    insertEvent.run(id, seq++, type, position, from, to, elapsed, iso(at));
  }
  db.prepare("UPDATE sessions SET last_at = ? WHERE id = ?").run(iso(last), id);
  return { id, video, position: events.at(-1)?.[1] || 0, seq };
}

db.exec("BEGIN");
let total = 0;
for (let d = 29; d >= 0; d--) {
  const day = new Date(now - d * 86400000);
  day.setHours(0, 0, 0, 0);
  const n = Math.round((90 + (29 - d) * 4 + 40 * Math.sin(d / 3) + rnd() * 30 + (d >= 8 && d <= 11 ? 160 : 0)) * (day.getDay() === 0 ? 0.75 : 1));
  for (let k = 0; k < n; k++) {
    const hour = pick(HOUR.map((w, h) => [h, w]));
    const start = +day + hour * 3600000 + rnd() * 3600000;
    if (start > now - 60000) continue;
    const video = pick(videos.map((v) => [v, v.weight]));
    if (video.id === "vsl-gancho-b" && start < now - 24 * 86400000) continue;
    visit(video, start);
    total++;
  }
}
db.exec("COMMIT");

// --------------------------------------------------------------- live viewers
const live = [];
function tick() {
  const t = Date.now();
  for (const v of [...live]) {
    const from = v.position, to = Math.min(duration, from + 4);
    v.position = to;
    insertEvent.run(v.id, v.seq++, to >= duration ? "ended" : "heartbeat", to, from, to, to - from, iso(t));
    db.prepare("UPDATE sessions SET last_at = ?, event_count = event_count + 1 WHERE id = ?").run(iso(t), v.id);
    if (to >= duration || rnd() < 0.08) live.splice(live.indexOf(v), 1);
  }
  while (live.length < 4 + Math.floor(rnd() * 6)) {
    const v = visit(pick(videos.map((x) => [x, x.weight])), t - 1000, true);
    db.prepare("UPDATE sessions SET last_at = ? WHERE id = ?").run(iso(t), v.id);
    if (v.seq) live.push(v);
  }
}
tick();
setInterval(tick, 4000).unref();

const server = http.createServer((req, res) => void collector.handle(req, res));
server.listen(port, "127.0.0.1", () => {
  console.log(`OpenTurb panel demo · ${total} simulated visits over 30 days`);
  console.log(`  panel   http://localhost:${port}/admin   (token: ${process.env.OPENTURB_ADMIN_TOKEN ? "OPENTURB_ADMIN_TOKEN" : "demo"})`);
  console.log(`  embed   http://localhost:${port}/embed/vsl-principal`);
  console.log(`  data    ${dir}`);
});
const stop = () => server.close(() => (collector.close(), process.exit(0)));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
