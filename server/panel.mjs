/**
 * OpenTurb admin panel — video library, player editor, analytics, A/B tests,
 * domains, audit log and conversion tracking, mounted by the collector.
 *
 *   GET  /admin                      single-page panel (static files in ./admin)
 *   GET  /loader.js                  embed loader: fetches a video's settings and mounts the player
 *   GET  /p/:id.json                 public settings of a published video
 *   GET  /ab/:id.json                public variants of a running A/B test
 *   GET  /embed/:id                  iframe embed page
 *   GET  /media/:file                uploaded media (Range requests supported)
 *   POST /webhooks/conversions/:key  sales platform webhook
 *   *    /api/panel/...              admin API (Bearer token)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";

const BINS = 200;
const DAY = 86400000;
const LIVE_WINDOW = 35000;
const ID = /^[\w-]{1,120}$/;

const PANEL_SCHEMA = `
CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  src TEXT NOT NULL DEFAULT '',
  poster TEXT NOT NULL DEFAULT '',
  duration REAL NOT NULL DEFAULT 0,
  folder_id TEXT,
  config TEXT NOT NULL DEFAULT '{}',
  pixels TEXT NOT NULL DEFAULT '{}',
  pitch_time REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE TABLE IF NOT EXISTS domains (domain TEXT PRIMARY KEY, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS ab_tests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  variants TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'running',
  winner TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE TABLE IF NOT EXISTS conversions (
  id TEXT PRIMARY KEY,
  vsl TEXT NOT NULL DEFAULT '',
  session_id TEXT NOT NULL DEFAULT '',
  device_id TEXT NOT NULL DEFAULT '',
  value REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT '',
  external_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS conversions_vsl_at ON conversions (vsl, at);
CREATE UNIQUE INDEX IF NOT EXISTS conversions_external ON conversions (platform, external_id) WHERE external_id != '';
`;

const MEDIA_TYPES = {
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".vtt": "text/vtt; charset=utf-8",
};
const STATIC_TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };
const ADMIN_CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src * data: blob:; media-src * data: blob:; connect-src *; worker-src blob:; frame-ancestors 'none'";

const text = (value, max = 300) => (typeof value === "string" ? value.slice(0, max) : "");
const now = () => new Date().toISOString();
const newId = (bytes = 9) => crypto.randomBytes(bytes).toString("base64url").replace(/[-_]/g, "x");
const json = (value, fallback) => {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

/** ISO country code from CDN geolocation headers, else from a language tag's region ("pt-BR" → "BR"). */
export function countryOf(headers = {}, language = "") {
  for (const name of ["cf-ipcountry", "x-vercel-ip-country", "cloudfront-viewer-country", "x-country-code", "x-appengine-country"]) {
    const value = String(headers[name] || "").toUpperCase();
    if (/^[A-Z]{2}$/.test(value) && value !== "XX" && value !== "T1") return value;
  }
  const region = /^[a-z]{2,3}[-_]([a-z]{2})\b/i.exec(String(language || ""));
  return region ? region[1].toUpperCase() : "";
}

/** Device class, operating system and browser from a User-Agent. */
export function parseUserAgent(ua = "") {
  const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua) ? "Tablet" : /Mobi|iPhone|iPod|Android|IEMobile|Opera Mini/i.test(ua) ? "Mobile" : ua ? "Desktop" : "Desconhecido";
  const os = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "ChromeOS"
    : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Outro";
  const browser = /Instagram/.test(ua) ? "Instagram" : /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook" : /TikTok|musical_ly/i.test(ua) ? "TikTok"
    : /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Chrome\/|CriOS/.test(ua) ? "Chrome" : /Firefox\/|FxiOS/.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Outro";
  return { device, os, browser };
}

const BREAKDOWNS = {
  country: (s) => s.country || "Desconhecido",
  device: (s) => s.ua.device,
  os: (s) => s.ua.os,
  browser: (s) => s.ua.browser,
  domain: (s) => s.host || "(desconhecido)",
};
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];

/** Read a request body as JSON or form data (webhooks), capped at `max` bytes. */
function readPayload(req, HttpError, max = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > max) {
        reject(new HttpError(413, "body too large"));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolve({});
      if (/x-www-form-urlencoded/.test(req.headers["content-type"] || "")) return resolve(Object.fromEntries(new URLSearchParams(raw)));
      try {
        resolve(JSON.parse(raw));
      } catch {
        try {
          resolve(Object.fromEntries(new URLSearchParams(raw)));
        } catch {
          reject(new HttpError(400, "invalid body"));
        }
      }
    });
    req.on("error", reject);
  });
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const BAD_STATUS = /refund|reembols|cancel|chargeback|declin|recus|expir|pending|aguard|waiting|billet_printed|dispute|protest/i;
const GOOD_STATUS = /approv|aprovad|paid|pago|complete|conclu|success/i;
const VALUE_KEYS = ["value", "amount", "price", "total", "full_price", "order_total", "total_price", "sale_amount", "product_price", "charge_amount", "amount_cents", "total_cents"];

/** Pull session, value, currency, status and order id out of any platform's webhook payload. */
export function extractConversion(body, sessionExists) {
  const found = { strings: [], numbers: [], status: "", currency: "", external: "", vsl: "" };
  const walk = (value, key = "", depth = 0) => {
    if (depth > 8 || value == null) return;
    if (Array.isArray(value)) return value.slice(0, 50).forEach((v) => walk(v, key, depth + 1));
    if (typeof value === "object") return Object.entries(value).slice(0, 200).forEach(([k, v]) => walk(v, k.toLowerCase(), depth + 1));
    const str = String(value);
    if (typeof value === "string") found.strings.push(str);
    if (!found.status && /^(status|event|purchase_status|order_status|payment_status|webhook_event_type|sale_status)$/.test(key)) found.status = str;
    if (!found.currency && /currency/.test(key) && /^[a-z]{3}$/i.test(str)) found.currency = str.toUpperCase();
    if (!found.external && /^(transaction|transaction_id|order_id|order_ref|sale_id|purchase_id|code)$/.test(key)) found.external = str.slice(0, 120);
    if (!found.vsl && /^(vsl|video|video_id)$/.test(key)) found.vsl = str.slice(0, 120);
    const n = typeof value === "number" ? value : /^-?\d+(?:\.\d+)?$/.test(str) ? Number(str) : NaN;
    if (Number.isFinite(n) && VALUE_KEYS.includes(key)) found.numbers.push([key, n]);
  };
  walk(body);
  let session = "";
  for (const str of found.strings) {
    for (const match of str.match(UUID) || []) if (sessionExists(match.toLowerCase())) { session = match.toLowerCase(); break; }
    if (session) break;
  }
  found.numbers.sort((a, b) => VALUE_KEYS.indexOf(a[0]) - VALUE_KEYS.indexOf(b[0]));
  const [valueKey, raw] = found.numbers[0] || ["", 0];
  const value = /cents|charge_amount/.test(valueKey) ? raw / 100 : raw;
  const ignored = !!found.status && BAD_STATUS.test(found.status) && !GOOD_STATUS.test(found.status);
  return { session, value: Math.max(0, Math.round(value * 100) / 100), currency: found.currency, status: found.status.slice(0, 60), external: found.external, vsl: found.vsl, ignored };
}

/** Two-proportion z-test: probability that `a` really beats `b` (one-sided, normal approximation). */
export function confidence(successA, totalA, successB, totalB) {
  if (!totalA || !totalB) return 0;
  const pA = successA / totalA, pB = successB / totalB;
  const pooled = (successA + successB) / (totalA + totalB);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / totalA + 1 / totalB));
  if (!se) return 0;
  const z = (pA - pB) / se;
  // Abramowitz–Stegun approximation of the normal CDF.
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

export function createPanel({ db, options, adminToken, coverage, mode }) {
  db.exec(PANEL_SCHEMA);
  const adminDir = new URL("./admin/", import.meta.url);
  const mediaDir = options.mediaDir ? path.resolve(options.mediaDir) : "";
  if (mediaDir) fs.mkdirSync(mediaDir, { recursive: true });
  const maxUpload = (Number(options.maxUploadMb) || 2048) * 1024 * 1024;
  const base = (options.base || "").replace(/\/+$/, "");

  const getSetting = db.prepare("SELECT value FROM meta WHERE key = ?");
  const putSetting = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  const setting = (key, fallback) => getSetting.get("panel:" + key)?.value ?? fallback;
  if (!setting("webhook_key", "")) putSetting.run("panel:webhook_key", newId(18));
  const settings = () => ({
    currency: setting("currency", "BRL"),
    param: setting("param", "sck"),
    platforms: json(setting("platforms", "[]"), []),
    webhook_key: setting("webhook_key", ""),
  });

  const insertAudit = db.prepare("INSERT INTO audit (at, action, target, detail) VALUES (?, ?, ?, ?)");
  const audit = (action, target = "", detail = "") => insertAudit.run(now(), action, String(target).slice(0, 200), String(detail).slice(0, 500));

  let domainCache = null;
  const domainList = () => (domainCache ||= db.prepare("SELECT domain FROM domains").all().map((d) => d.domain));

  /** Env origins and panel domains form one allow-list; the collector's own pages (iframe embeds) are always allowed. */
  function originAllowed(origin, envOrigins, host) {
    const domains = domainList();
    if (!envOrigins.size && !domains.length) return true;
    if (!origin) return false;
    if (envOrigins.has(origin)) return true;
    let hostname = "";
    try {
      const parsed = new URL(origin);
      hostname = parsed.hostname;
      if (host && parsed.host === host) return true;
    } catch {
      return false;
    }
    return domains.some((d) => hostname === d || hostname.endsWith("." + d));
  }

  // ---------------------------------------------------------------- videos

  const videoRow = db.prepare("SELECT * FROM videos WHERE id = ?");
  const decodeVideo = (v) => v && { ...v, config: json(v.config, {}), pixels: json(v.pixels, {}) };
  const getVideo = (id) => decodeVideo(videoRow.get(id));

  function library({ folder = "", q = "", trash = false } = {}) {
    const filters = [trash ? "v.deleted_at IS NOT NULL" : "v.deleted_at IS NULL"];
    const params = [];
    if (!trash && folder) filters.push("v.folder_id = ?"), params.push(folder);
    if (!trash && !folder && !q) filters.push("v.folder_id IS NULL");
    if (q) filters.push("v.title LIKE ?"), params.push(`%${q.replace(/[%_]/g, "")}%`);
    const videos = db.prepare(`SELECT v.id, v.title, v.src, v.poster, v.duration, v.folder_id, v.created_at, v.updated_at, v.deleted_at,
        (SELECT COUNT(*) FROM sessions s WHERE s.vsl = v.id) views,
        (SELECT COUNT(DISTINCT s.id) FROM sessions s JOIN events e ON e.session_id = s.id WHERE s.vsl = v.id AND e.type IN ('play', 'resume')) plays
      FROM videos v WHERE ${filters.join(" AND ")} ORDER BY v.created_at DESC`).all(...params);
    const folders = trash || folder || q ? [] : db.prepare(`SELECT f.id, f.name, f.created_at, (SELECT COUNT(*) FROM videos v WHERE v.folder_id = f.id AND v.deleted_at IS NULL) videos
      FROM folders f ORDER BY f.name`).all();
    const current = folder ? db.prepare("SELECT id, name FROM folders WHERE id = ?").get(folder) || null : null;
    // vsl ids that report sessions but were never registered in the panel.
    const detected = trash || folder || q ? [] : db.prepare(`SELECT vsl, COUNT(*) views, MAX(started_at) last_seen FROM sessions
      WHERE vsl NOT IN (SELECT id FROM videos) GROUP BY vsl ORDER BY last_seen DESC LIMIT 20`).all();
    return { videos, folders, folder: current, detected };
  }

  function topVideos(days = 30) {
    const since = new Date(Date.now() - days * DAY).toISOString();
    const rows = db.prepare(`SELECT v.id, v.title, v.poster, v.src, v.duration,
        COUNT(DISTINCT s.id) views,
        COUNT(DISTINCT CASE WHEN e.type IN ('play', 'resume') THEN s.id END) plays,
        COUNT(DISTINCT CASE WHEN e.type = 'click' THEN s.id END) clicks
      FROM videos v JOIN sessions s ON s.vsl = v.id AND s.started_at >= ? LEFT JOIN events e ON e.session_id = s.id AND e.type IN ('play', 'resume', 'click')
      WHERE v.deleted_at IS NULL GROUP BY v.id ORDER BY plays DESC LIMIT 50`).all(since);
    const conv = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(value), 0) revenue FROM conversions WHERE vsl = ? AND at >= ?");
    return rows.map((r) => ({ ...r, play_rate: r.views ? r.plays / r.views : 0, ...conv.get(r.id, since) }));
  }

  const PATCHABLE = ["title", "src", "poster", "duration", "folder_id", "config", "pixels", "pitch_time"];
  function saveVideo(id, body, create = false) {
    const current = create ? null : getVideo(id);
    if (!create && !current) throw new PanelError(404, "vídeo não encontrado");
    const next = { ...(current || { title: "", src: "", poster: "", duration: 0, folder_id: null, config: {}, pixels: {}, pitch_time: 0 }) };
    for (const key of PATCHABLE) {
      if (!(key in body)) continue;
      const v = body[key];
      if (key === "config" || key === "pixels") next[key] = v && typeof v === "object" && !Array.isArray(v) ? v : {};
      else if (key === "duration" || key === "pitch_time") next[key] = Number.isFinite(Number(v)) ? Math.max(0, Math.min(86400, Number(v))) : 0;
      else if (key === "folder_id") next[key] = v && db.prepare("SELECT 1 FROM folders WHERE id = ?").get(String(v)) ? String(v) : null;
      else next[key] = text(v, key === "title" ? 200 : 2000);
    }
    if (!next.title.trim()) throw new PanelError(400, "o título é obrigatório");
    const config = JSON.stringify(next.config);
    if (config.length > 400000) throw new PanelError(413, "configuração grande demais");
    const ts = now();
    if (create)
      db.prepare(`INSERT INTO videos (id, title, src, poster, duration, folder_id, config, pixels, pitch_time, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, next.title, next.src, next.poster, next.duration, next.folder_id, config, JSON.stringify(next.pixels), next.pitch_time, ts, ts);
    else
      db.prepare(`UPDATE videos SET title = ?, src = ?, poster = ?, duration = ?, folder_id = ?, config = ?, pixels = ?, pitch_time = ?, updated_at = ? WHERE id = ?`)
        .run(next.title, next.src, next.poster, next.duration, next.folder_id, config, JSON.stringify(next.pixels), next.pitch_time, ts, id);
    return getVideo(id);
  }

  function removeMedia(url) {
    if (!mediaDir || typeof url !== "string") return;
    const match = /\/media\/([\w-]+\.[a-z0-9]+)$/.exec(url);
    if (match) fs.rm(path.join(mediaDir, match[1]), { force: true }, () => {});
  }

  function purgeVideo(id) {
    const video = getVideo(id);
    if (!video) throw new PanelError(404, "vídeo não encontrado");
    db.exec("BEGIN");
    try {
      db.prepare("DELETE FROM sessions WHERE vsl = ?").run(id);
      db.prepare("DELETE FROM conversions WHERE vsl = ?").run(id);
      db.prepare("DELETE FROM videos WHERE id = ?").run(id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    removeMedia(video.src);
    removeMedia(video.poster);
    for (const overlay of video.config.overlays || []) removeMedia(overlay.image);
  }

  // ------------------------------------------------------------- analytics

  /** Load sessions of one video with their watched coverage, clicks and conversions. */
  function load({ vsl, from, to, abTest = "" }) {
    const start = from ? new Date(from) : new Date(Date.now() - 30 * DAY);
    const end = to ? new Date(to) : new Date(Date.now() + 60000);
    if (Number.isNaN(+start) || Number.isNaN(+end)) throw new PanelError(400, "período inválido");
    const filters = ["vsl = ?", "started_at >= ?", "started_at < ?"];
    const params = [vsl, start.toISOString(), end.toISOString()];
    if (abTest) filters.push("ab_test = ?"), params.push(abTest);
    const where = filters.join(" AND ");
    const sessions = new Map();
    for (const s of db.prepare(`SELECT id, device_id, started_at, last_at, duration, source, campaign, traffic, country, user_agent, origin, page_url FROM sessions WHERE ${where}`).iterate(...params)) {
      let host = "";
      try {
        host = new URL(s.origin || s.page_url).hostname;
      } catch { /* no origin */ }
      sessions.set(s.id, {
        id: s.id, visitor: s.device_id || s.id, started_at: s.started_at, last_at: s.last_at, duration: s.duration, source: s.source, campaign: s.campaign,
        traffic: json(s.traffic, {}), country: s.country, ua: parseUserAgent(s.user_agent), host,
        played: false, clicked: false, watch: 0, intervals: [], conversions: [],
      });
    }
    for (const e of db.prepare(`SELECT session_id, type, from_pos, to_pos, elapsed FROM events WHERE session_id IN (SELECT id FROM sessions WHERE ${where})`).iterate(...params)) {
      const s = sessions.get(e.session_id);
      if (!s) continue;
      if (e.type === "play" || e.type === "resume" || e.elapsed > 0) s.played = true;
      if (e.type === "click") s.clicked = true;
      s.watch += e.elapsed;
      if (e.from_pos != null && e.to_pos > e.from_pos && e.elapsed > 0) s.intervals.push([e.from_pos, e.to_pos]);
    }
    const conversions = db.prepare("SELECT session_id, value, currency, at FROM conversions WHERE vsl = ? AND at >= ? AND at < ?").all(vsl, start.toISOString(), end.toISOString());
    for (const c of conversions) sessions.get(c.session_id)?.conversions.push(c);
    const all = [...sessions.values()];
    const video = getVideo(vsl);
    const duration = (video && video.duration) || mode(all.map((s) => s.duration)) || Math.max(0, ...all.flatMap((s) => s.intervals.map((i) => i[1])));
    const pitch = video ? video.pitch_time : 0;
    const pitchBin = pitch > 0 && duration > 0 ? Math.min(BINS - 1, Math.floor((pitch / duration) * BINS)) : -1;
    for (const s of all) {
      const covered = s.played ? coverage(s.intervals, duration, BINS) : new Uint8Array(BINS);
      let sum = 0;
      for (let i = 0; i < BINS; i++) sum += covered[i];
      s.covered = covered;
      s.fraction = sum / BINS;
      s.pitch = pitchBin >= 0 && covered[pitchBin] === 1;
      s.complete = covered[BINS - 10] === 1;
    }
    return { start, end, all, conversions, duration, pitch, video };
  }

  /** The metric set shown on every analytics screen, for any group of sessions. */
  function metrics(group, conversions, hasPitch) {
    const played = group.filter((s) => s.played);
    const uniqueViews = new Set(group.map((s) => s.visitor)).size;
    const uniquePlays = new Set(played.map((s) => s.visitor)).size;
    const revenue = {};
    for (const c of conversions) revenue[c.currency || "BRL"] = Math.round(((revenue[c.currency || "BRL"] || 0) + c.value) * 100) / 100;
    const watch = played.reduce((sum, s) => sum + s.watch, 0);
    const clicks = group.filter((s) => s.clicked).length;
    return {
      views: group.length,
      unique_views: uniqueViews,
      plays: played.length,
      unique_plays: uniquePlays,
      play_rate: uniqueViews ? uniquePlays / uniqueViews : 0,
      engagement: played.length ? played.reduce((sum, s) => sum + s.fraction, 0) / played.length : 0,
      pitch_retention: hasPitch && played.length ? played.filter((s) => s.pitch).length / played.length : null,
      pitch_audience: hasPitch ? played.filter((s) => s.pitch).length : null,
      clicks,
      click_rate: uniquePlays ? clicks / uniquePlays : 0,
      conversions: conversions.length,
      conversion_rate: uniquePlays ? conversions.length / uniquePlays : 0,
      revenue,
      watch_time: watch,
      avg_watch_time: played.length ? watch / played.length : 0,
      completion_rate: played.length ? played.filter((s) => s.complete).length / played.length : 0,
    };
  }

  function retentionOf(group) {
    const played = group.filter((s) => s.played);
    const counts = new Array(BINS).fill(0);
    for (const s of played) for (let i = 0; i < BINS; i++) counts[i] += s.covered[i];
    return counts.map((n) => (played.length ? Math.round((n / played.length) * 10000) / 10000 : 0));
  }

  const conversionsOf = (group) => group.flatMap((s) => s.conversions);

  function analytics({ vsl, from, to, breakdown = "", utm = "utm_campaign", abTest = "" }) {
    if (!vsl) throw new PanelError(400, "vídeo obrigatório");
    const data = load({ vsl, from, to, abTest });
    const hasPitch = data.pitch > 0;
    const result = {
      vsl, from: data.start.toISOString(), to: data.end.toISOString(), duration: data.duration, pitch_time: data.pitch,
      totals: metrics(data.all, data.conversions, hasPitch),
      retention: retentionOf(data.all),
      bins: BINS,
    };
    const key = breakdown === "traffic" ? (UTM_KEYS.includes(utm) ? (s) => s.traffic[utm] || "(sem " + utm + ")" : null) : BREAKDOWNS[breakdown];
    if (key) {
      const groups = new Map();
      for (const s of data.all) {
        const k = key(s);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(s);
      }
      result.segments = [...groups].map(([name, group]) => ({ name, ...metrics(group, conversionsOf(group), hasPitch), retention: retentionOf(group) }))
        .sort((a, b) => b.views - a.views).slice(0, 30);
    }
    return result;
  }

  const zoned = (timeZone) => {
    let format;
    try {
      format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hourCycle: "h23" });
    } catch {
      format = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hourCycle: "h23" });
    }
    const weekdays = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
    return (iso) => {
      const parts = Object.fromEntries(format.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
      return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24, weekday: weekdays[parts.weekday] ?? 0 };
    };
  };

  function daily({ vsl, from, to, tz = "UTC" }) {
    const data = load({ vsl, from, to });
    const local = zoned(tz);
    const days = new Map();
    for (const s of data.all) {
      const { day } = local(s.started_at);
      if (!days.has(day)) days.set(day, []);
      days.get(day).push(s);
    }
    const loose = new Map();
    for (const c of data.conversions) {
      const { day } = local(c.at);
      if (!loose.has(day)) loose.set(day, []);
      loose.get(day).push(c);
    }
    const keys = [...new Set([...days.keys(), ...loose.keys()])].sort();
    return { vsl, from: data.start.toISOString(), to: data.end.toISOString(), days: keys.map((day) => ({ day, ...metrics(days.get(day) || [], loose.get(day) || [], data.pitch > 0) })) };
  }

  function heatmap({ vsl, from, to, tz = "UTC" }) {
    const data = load({ vsl, from, to });
    const local = zoned(tz);
    const cells = Array.from({ length: 7 }, () => Array.from({ length: 12 }, () => []));
    for (const s of data.all) {
      const { weekday, hour } = local(s.started_at);
      cells[weekday][Math.floor(hour / 2)].push(s);
    }
    return { vsl, cells: cells.map((row) => row.map((group) => metrics(group, conversionsOf(group), data.pitch > 0))) };
  }

  function live(vsl) {
    const since = new Date(Date.now() - LIVE_WINDOW).toISOString();
    const rows = db.prepare(`SELECT id, vsl, country, user_agent, source, started_at, last_at FROM sessions WHERE last_at >= ? ${vsl ? "AND vsl = ?" : ""} ORDER BY last_at DESC LIMIT 500`)
      .all(...(vsl ? [since, vsl] : [since]));
    const last = db.prepare("SELECT type, position FROM events WHERE session_id = ? ORDER BY seq DESC LIMIT 1");
    const viewers = [];
    for (const r of rows) {
      const e = last.get(r.id);
      if (!e || ["exit", "ended", "pause", "hidden"].includes(e.type)) continue;
      viewers.push({ id: r.id.slice(0, 8), vsl: r.vsl, country: r.country, ...parseUserAgent(r.user_agent), source: r.source, position: e.position, started_at: r.started_at });
    }
    return { viewers, at: now() };
  }

  // -------------------------------------------------------------- A/B tests

  const decodeTest = (t) => t && { ...t, variants: json(t.variants, []) };
  function saveTest(id, body, create) {
    const current = create ? null : decodeTest(db.prepare("SELECT * FROM ab_tests WHERE id = ?").get(id));
    if (!create && !current) throw new PanelError(404, "teste não encontrado");
    const name = "name" in body ? text(body.name, 120).trim() : current.name;
    if (!name) throw new PanelError(400, "o nome é obrigatório");
    let variants = current ? current.variants : [];
    if (Array.isArray(body.variants)) {
      variants = body.variants.slice(0, 6).map((v) => ({ video: text(v.video, 120), weight: Math.max(0, Math.min(100, Number(v.weight) || 0)) }))
        .filter((v) => v.video && getVideo(v.video));
      if (new Set(variants.map((v) => v.video)).size !== variants.length) throw new PanelError(400, "um vídeo aparece duas vezes");
      if (variants.length < 2) throw new PanelError(400, "escolha pelo menos 2 vídeos");
      if (!variants.some((v) => v.weight > 0)) variants.forEach((v) => (v.weight = 1));
    }
    let status = current ? current.status : "running";
    let winner = current ? current.winner : "";
    let ended = current ? current.ended_at : null;
    if (body.status && ["running", "paused", "ended"].includes(body.status)) {
      status = body.status;
      ended = status === "ended" ? ended || now() : null;
    }
    if ("winner" in body) {
      winner = variants.some((v) => v.video === body.winner) ? body.winner : "";
      if (winner) [status, ended] = ["ended", ended || now()];
    }
    if (create) db.prepare("INSERT INTO ab_tests (id, name, variants, status, winner, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, name, JSON.stringify(variants), status, winner, now());
    else db.prepare("UPDATE ab_tests SET name = ?, variants = ?, status = ?, winner = ?, ended_at = ? WHERE id = ?").run(name, JSON.stringify(variants), status, winner, ended, id);
    return decodeTest(db.prepare("SELECT * FROM ab_tests WHERE id = ?").get(id));
  }

  function testResults(id, { from, to } = {}) {
    const test = decodeTest(db.prepare("SELECT * FROM ab_tests WHERE id = ?").get(id));
    if (!test) throw new PanelError(404, "teste não encontrado");
    const variants = test.variants.map((v) => {
      const video = getVideo(v.video);
      const data = analytics({ vsl: v.video, from: from || test.created_at, to: to || test.ended_at || undefined, abTest: id });
      return { ...v, title: video ? video.title : v.video, duration: data.duration, totals: data.totals, retention: data.retention };
    });
    // Primary metric: conversions when there are any, else button clicks, else completion.
    const metric = variants.some((v) => v.totals.conversions) ? "conversions" : variants.some((v) => v.totals.clicks) ? "clicks" : "completion";
    const success = (v) => (metric === "conversions" ? v.totals.conversions : metric === "clicks" ? v.totals.clicks : Math.round(v.totals.completion_rate * v.totals.plays));
    const trials = (v) => (metric === "completion" ? v.totals.plays : v.totals.unique_plays);
    const rate = (v) => (trials(v) ? success(v) / trials(v) : 0);
    const best = [...variants].sort((a, b) => rate(b) - rate(a))[0];
    for (const v of variants) {
      v.rate = rate(v);
      const rivals = variants.filter((o) => o !== v);
      v.confidence = v === best && rivals.length ? Math.min(...rivals.map((o) => confidence(success(v), trials(v), success(o), trials(o)))) : null;
    }
    return { test, metric, variants, leader: best && best.totals.plays ? best.video : "" };
  }

  // --------------------------------------------------------------- public

  const publicUrl = (req) => {
    if (options.publicUrl) return options.publicUrl.replace(/\/+$/, "");
    const proto = options.trustProxy && req.headers["x-forwarded-proto"] ? String(req.headers["x-forwarded-proto"]).split(",")[0] : req.socket?.encrypted ? "https" : "http";
    return `${proto}://${req.headers.host || "localhost"}${base}`;
  };

  function publicVideo(req, id) {
    const v = getVideo(id);
    if (!v || v.deleted_at || !v.src) return null;
    const origin = publicUrl(req);
    const host = origin.slice(0, origin.length - base.length);
    const resolve = (url) => (typeof url === "string" && url.startsWith("/") ? host + url : url);
    const config = { ...v.config, poster: resolve(v.config.poster || v.poster), pauseImage: resolve(v.config.pauseImage), endImage: resolve(v.config.endImage),
      autoplayImage: resolve(v.config.autoplayImage), captionsSrc: resolve(v.config.captionsSrc) };
    if (Array.isArray(config.overlays)) config.overlays = config.overlays.map((o) => ({ ...o, image: resolve(o.image) }));
    const s = settings();
    return { id: v.id, title: v.title, src: resolve(v.src), duration: v.duration || undefined, pitch: v.pitch_time || undefined, config, pixels: v.pixels, tracking: origin, param: s.param };
  }

  function publicTest(id) {
    const t = decodeTest(db.prepare("SELECT * FROM ab_tests WHERE id = ?").get(id));
    if (!t) return null;
    const live = (v) => {
      const video = getVideo(v.video);
      return video && !video.deleted_at;
    };
    if (t.winner) return { id: t.id, variants: [{ video: t.winner, weight: 1 }], tracked: false };
    const variants = t.variants.filter(live);
    // Paused or ended without a winner: serve the first variant without tagging.
    if (t.status !== "running") return { id: t.id, variants: variants.slice(0, 1).map((v) => ({ ...v, weight: 1 })), tracked: false };
    return { id: t.id, variants, tracked: true };
  }

  const LOADER = fs.readFileSync(new URL("./loader.js", import.meta.url), "utf8");
  const EMBED = (id, origin) => `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Vídeo</title><style>html,body{margin:0;background:transparent}</style></head><body>
<div data-openturb-video="${id}"></div><script src="${origin}/loader.js" defer></script></body></html>`;

  function serveFile(req, res, file, type, cache) {
    let stat;
    try {
      stat = fs.statSync(file);
      if (!stat.isFile()) throw Error();
    } catch {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader("Content-Type", type);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", cache);
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    let start = 0, end = stat.size - 1;
    if (range && (range[1] || range[2])) {
      if (range[1]) [start, end] = [Number(range[1]), range[2] ? Math.min(end, Number(range[2])) : end];
      else start = Math.max(0, stat.size - Number(range[2]));
      if (start > end || start >= stat.size) {
        res.statusCode = 416;
        res.setHeader("Content-Range", `bytes */${stat.size}`);
        return res.end();
      }
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
    } else res.statusCode = 200;
    res.setHeader("Content-Length", end - start + 1);
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file, { start, end }).on("error", () => res.destroy()).pipe(res);
  }

  async function upload(req, url) {
    if (!mediaDir) throw new PanelError(501, "uploads desativados: inicie o collector com um banco em arquivo");
    const ext = path.extname(text(url.searchParams.get("name"), 200)).toLowerCase();
    if (!MEDIA_TYPES[ext]) throw new PanelError(415, "formato não suportado (use MP4, WebM, MOV, JPG, PNG, WebP ou VTT)");
    const declared = Number(req.headers["content-length"]);
    if (declared > maxUpload) throw new PanelError(413, "arquivo maior que o limite");
    const name = newId(12) + ext;
    const target = path.join(mediaDir, name);
    const partial = target + ".part";
    let size = 0;
    const limiter = new Transform({
      transform(chunk, _encoding, done) {
        size += chunk.length;
        done(size > maxUpload ? new PanelError(413, "arquivo maior que o limite") : null, chunk);
      },
    });
    try {
      await pipeline(req, limiter, fs.createWriteStream(partial));
      fs.renameSync(partial, target);
    } catch (error) {
      fs.rmSync(partial, { force: true });
      throw error instanceof PanelError ? error : new PanelError(400, "upload interrompido");
    }
    audit("upload", name, `${(size / 1048576).toFixed(1)} MB`);
    return { url: `${base}/media/${name}`, size };
  }

  // ---------------------------------------------------------------- routes

  const authorized = (req) => {
    const auth = String(req.headers.authorization || "");
    const given = Buffer.from(auth.startsWith("Bearer ") ? auth.slice(7) : "");
    const expected = Buffer.from(adminToken);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  };

  /** Returns `true` when the route belongs to the panel. */
  async function handle(req, res, route, url, send, HttpError) {
    const method = req.method;
    const q = (k) => url.searchParams.get(k) || "";
    const reply = (status, body, type) => (type ? send(res, status, body, type) : send(res, status, body), true);
    try {
      // Static panel
      if ((method === "GET" || method === "HEAD") && route === "/admin") {
        res.statusCode = 302;
        res.setHeader("Location", base + "/admin/");
        res.end();
        return true;
      }
      if ((method === "GET" || method === "HEAD") && route.startsWith("/admin/")) {
        const name = route === "/admin/" ? "index.html" : route.slice(7);
        if (!/^[\w.-]+$/.test(name) || !STATIC_TYPES[path.extname(name)]) return reply(404, { error: "not found" });
        const file = new URL(name, adminDir);
        if (!fs.existsSync(file)) return reply(404, { error: "not found" });
        res.setHeader("Content-Security-Policy", ADMIN_CSP);
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("Referrer-Policy", "same-origin");
        return reply(200, fs.readFileSync(file, name.endsWith(".html") || name.endsWith(".js") || name.endsWith(".css") ? "utf8" : undefined), STATIC_TYPES[path.extname(name)]);
      }
      if ((method === "GET" || method === "HEAD") && route.startsWith("/media/")) {
        const name = route.slice(7);
        if (!mediaDir || !/^[\w-]+\.[a-z0-9]+$/.test(name) || !MEDIA_TYPES[path.extname(name)]) return reply(404, { error: "not found" });
        serveFile(req, res, path.join(mediaDir, name), MEDIA_TYPES[path.extname(name)], "public, max-age=31536000, immutable");
        return true;
      }
      if (method === "GET" && route === "/loader.js") {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "public, max-age=300");
        return reply(200, LOADER, "text/javascript; charset=utf-8");
      }
      let match;
      if (method === "GET" && (match = /^\/p\/([\w-]{1,120})\.json$/.exec(route))) {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "public, max-age=30");
        const video = publicVideo(req, match[1]);
        return reply(video ? 200 : 404, video || { error: "vídeo não encontrado" });
      }
      if (method === "GET" && (match = /^\/ab\/([\w-]{1,40})\.json$/.exec(route))) {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "public, max-age=30");
        const test = publicTest(match[1]);
        return reply(test ? 200 : 404, test || { error: "teste não encontrado" });
      }
      if (method === "GET" && (match = /^\/embed\/([\w-]{1,120})$/.exec(route))) {
        if (!publicVideo(req, match[1])) return reply(404, { error: "vídeo não encontrado" });
        res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src * data: blob:; media-src * data: blob:; connect-src *; worker-src blob:");
        return reply(200, EMBED(match[1], publicUrl(req)), "text/html; charset=utf-8");
      }
      if (method === "POST" && (match = /^\/webhooks\/conversions\/([\w-]{8,80})$/.exec(route))) {
        const key = Buffer.from(match[1]);
        const expected = Buffer.from(settings().webhook_key);
        if (key.length !== expected.length || !crypto.timingSafeEqual(key, expected)) return reply(403, { error: "invalid key" });
        const body = await readPayload(req, HttpError);
        const sessionRow = db.prepare("SELECT id, vsl, device_id FROM sessions WHERE id = ?");
        const c = extractConversion(body, (id) => !!sessionRow.get(id));
        const platform = text(q("platform"), 40) || "webhook";
        if (c.ignored) return reply(202, { recorded: false, reason: "status " + c.status });
        const session = c.session ? sessionRow.get(c.session) : null;
        const vsl = session ? session.vsl : getVideo(c.vsl) ? c.vsl : "";
        const result = db.prepare(`INSERT OR IGNORE INTO conversions (id, vsl, session_id, device_id, value, currency, platform, external_id, status, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(crypto.randomUUID(), vsl, session ? session.id : "", session ? session.device_id : "", c.value, c.currency || settings().currency, platform, c.external, c.status, now());
        return reply(200, { recorded: result.changes > 0, attributed: !!session, vsl });
      }

      if (!route.startsWith("/api/panel/")) return false;
      if (!authorized(req)) return reply(401, { error: "unauthorized" });
      const parts = route.slice(11).split("/");
      const body = method === "POST" || method === "PATCH" || method === "PUT" ? (parts[0] === "upload" ? null : await readPayload(req, HttpError, 1024 * 1024)) : null;
      const [resource, id, action] = parts;

      if (resource === "me" && method === "GET") {
        const month = new Date();
        month.setUTCDate(1);
        month.setUTCHours(0, 0, 0, 0);
        const plays = db.prepare(`SELECT COUNT(DISTINCT s.id) n FROM sessions s JOIN events e ON e.session_id = s.id AND e.type IN ('play', 'resume') WHERE s.started_at >= ?`).get(month.toISOString()).n;
        return reply(200, { plays_this_month: plays, uploads: !!mediaDir, version: options.version || "", public_url: publicUrl(req), settings: settings(), live: live("").viewers.length });
      }
      if (resource === "library" && method === "GET") return reply(200, library({ folder: q("folder"), q: q("q"), trash: q("trash") === "1" }));
      if (resource === "top" && method === "GET") return reply(200, { videos: topVideos(Number(q("days")) || 30) });
      if (resource === "upload" && (method === "PUT" || method === "POST")) return reply(200, await upload(req, url));

      if (resource === "folders") {
        if (method === "POST" && !id) {
          const name = text(body.name, 80).trim();
          if (!name) return reply(400, { error: "nome obrigatório" });
          const folder = { id: newId(), name, created_at: now() };
          db.prepare("INSERT INTO folders (id, name, created_at) VALUES (?, ?, ?)").run(folder.id, folder.name, folder.created_at);
          audit("pasta criada", name);
          return reply(200, folder);
        }
        if (method === "PATCH" && id) {
          const name = text(body.name, 80).trim();
          if (!name) return reply(400, { error: "nome obrigatório" });
          db.prepare("UPDATE folders SET name = ? WHERE id = ?").run(name, id);
          return reply(200, { id, name });
        }
        if (method === "DELETE" && id) {
          db.prepare("UPDATE videos SET folder_id = NULL WHERE folder_id = ?").run(id);
          db.prepare("DELETE FROM folders WHERE id = ?").run(id);
          audit("pasta removida", id);
          return reply(200, { ok: true });
        }
      }

      if (resource === "videos") {
        if (method === "GET" && !id) return reply(200, { videos: db.prepare("SELECT id, title, duration, poster FROM videos WHERE deleted_at IS NULL ORDER BY title").all() });
        if (method === "POST" && !id) {
          const wanted = text(body.id, 120).trim();
          if (wanted && !ID.test(wanted)) return reply(400, { error: "ID inválido: use letras, números, - e _" });
          if (wanted && videoRow.get(wanted)) return reply(409, { error: "já existe um vídeo com esse ID" });
          const video = saveVideo(wanted || newId(), body, true);
          audit("vídeo criado", video.title, video.id);
          return reply(200, video);
        }
        const video = id && getVideo(id);
        if (!video) return reply(404, { error: "vídeo não encontrado" });
        if (method === "GET" && !action) return reply(200, video);
        if (method === "PATCH" && !action) {
          const saved = saveVideo(id, body);
          const changed = Object.keys(body).filter((k) => PATCHABLE.includes(k)).join(", ");
          if (!(Object.keys(body).length === 1 && "duration" in body)) audit("vídeo editado", saved.title, changed);
          return reply(200, saved);
        }
        if (method === "POST" && action === "duplicate") {
          const copy = saveVideo(newId(), { ...video, title: video.title + " (cópia)" }, true);
          audit("vídeo duplicado", video.title, copy.id);
          return reply(200, copy);
        }
        if (method === "DELETE" && !action) {
          if (q("purge") === "1") {
            purgeVideo(id);
            audit("vídeo excluído definitivamente", video.title, id);
          } else {
            db.prepare("UPDATE videos SET deleted_at = ? WHERE id = ?").run(now(), id);
            audit("vídeo movido para a lixeira", video.title, id);
          }
          return reply(200, { ok: true });
        }
        if (method === "POST" && action === "restore") {
          db.prepare("UPDATE videos SET deleted_at = NULL WHERE id = ?").run(id);
          audit("vídeo restaurado", video.title, id);
          return reply(200, getVideo(id));
        }
        if (method === "POST" && action === "reset-metrics") {
          const removed = db.prepare("DELETE FROM sessions WHERE vsl = ?").run(id).changes;
          db.prepare("DELETE FROM conversions WHERE vsl = ?").run(id);
          audit("métricas resetadas", video.title, `${removed} sessões`);
          return reply(200, { removed });
        }
      }

      if (resource === "analytics" && method === "GET" && id) {
        const params = { vsl: id, from: q("from"), to: q("to"), tz: q("tz") || "UTC" };
        if (!action || action === "retention") return reply(200, analytics({ ...params, breakdown: q("breakdown"), utm: q("utm") || "utm_campaign" }));
        if (action === "daily") return reply(200, daily(params));
        if (action === "heatmap") return reply(200, heatmap(params));
        if (action === "live") return reply(200, live(id));
        if (action === "export") {
          const data = analytics({ ...params, breakdown: q("breakdown"), utm: q("utm") || "utm_campaign" });
          const rows = [data.totals, ...(data.segments || [])];
          const cols = ["views", "unique_views", "plays", "unique_plays", "play_rate", "engagement", "pitch_retention", "pitch_audience", "clicks", "conversions", "conversion_rate", "watch_time", "completion_rate"];
          const csv = [["segmento", ...cols, "receita"].join(","), ...rows.map((r, i) => [JSON.stringify(i ? r.name : "Total"), ...cols.map((c) => r[c] ?? ""), JSON.stringify(Object.entries(r.revenue).map(([k, v]) => `${k} ${v}`).join(" "))].join(","))].join("\n");
          res.setHeader("Content-Disposition", `attachment; filename="openturb-${id}.csv"`);
          return reply(200, csv, "text/csv; charset=utf-8");
        }
      }
      if (resource === "live" && method === "GET") return reply(200, live(""));

      if (resource === "ab") {
        if (method === "GET" && !id) {
          const tests = db.prepare("SELECT * FROM ab_tests ORDER BY created_at DESC").all().map(decodeTest);
          return reply(200, { tests });
        }
        if (method === "POST" && !id) {
          const test = saveTest(newId(), body, true);
          audit("teste A/B criado", test.name, test.id);
          return reply(200, test);
        }
        if (method === "GET" && id && !action) return reply(200, testResults(id, { from: q("from"), to: q("to") }));
        if (method === "PATCH" && id) {
          const test = saveTest(id, body, false);
          audit("teste A/B atualizado", test.name, [body.status, body.winner && "vencedor " + body.winner].filter(Boolean).join(", "));
          return reply(200, test);
        }
        if (method === "DELETE" && id) {
          db.prepare("DELETE FROM ab_tests WHERE id = ?").run(id);
          audit("teste A/B removido", id);
          return reply(200, { ok: true });
        }
      }

      if (resource === "domains") {
        if (method === "GET") {
          const since = new Date(Date.now() - 30 * DAY).toISOString();
          const seen = db.prepare("SELECT origin, COUNT(*) sessions, MAX(started_at) last_session FROM sessions WHERE origin != '' AND started_at >= ? GROUP BY origin").all(since);
          const hostOf = (o) => {
            try {
              return new URL(o).hostname;
            } catch {
              return o;
            }
          };
          const domains = db.prepare("SELECT domain, created_at FROM domains ORDER BY domain").all().map((d) => {
            const mine = seen.filter((s) => {
              const h = hostOf(s.origin);
              return h === d.domain || h.endsWith("." + d.domain);
            });
            return { ...d, sessions: mine.reduce((n, s) => n + s.sessions, 0), last_session: mine.map((s) => s.last_session).sort().at(-1) || null };
          });
          const listed = (h) => domains.some((d) => h === d.domain || h.endsWith("." + d.domain));
          const detected = seen.map((s) => ({ ...s, host: hostOf(s.origin) })).filter((s) => !listed(s.host));
          return reply(200, { domains, detected, env_origins: (options.origins || []).length });
        }
        if (method === "POST") {
          const domain = text(body.domain, 253).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/:].*$/, "").replace(/^www\./, "");
          if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9-]{1,63}$/.test(domain)) return reply(400, { error: "domínio inválido" });
          db.prepare("INSERT OR IGNORE INTO domains (domain, created_at) VALUES (?, ?)").run(domain, now());
          domainCache = null;
          audit("domínio adicionado", domain);
          return reply(200, { domain });
        }
        if (method === "DELETE" && id) {
          db.prepare("DELETE FROM domains WHERE domain = ?").run(decodeURIComponent(id));
          domainCache = null;
          audit("domínio removido", decodeURIComponent(id));
          return reply(200, { ok: true });
        }
      }

      if (resource === "audit" && method === "GET") {
        const page = Math.max(0, Number(q("page")) || 0);
        return reply(200, { entries: db.prepare("SELECT * FROM audit ORDER BY id DESC LIMIT 100 OFFSET ?").all(page * 100) });
      }

      if (resource === "settings") {
        if (method === "GET") return reply(200, settings());
        if (method === "PUT" || method === "PATCH") {
          if (typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency)) putSetting.run("panel:currency", body.currency);
          if (typeof body.param === "string" && /^[\w-]{1,40}$/.test(body.param)) putSetting.run("panel:param", body.param);
          if (Array.isArray(body.platforms)) putSetting.run("panel:platforms", JSON.stringify(body.platforms.filter((p) => typeof p === "string").slice(0, 8).map((p) => p.slice(0, 40))));
          if (body.rotate_webhook_key === true) putSetting.run("panel:webhook_key", newId(18));
          audit("configurações alteradas", "", Object.keys(body).join(", "));
          return reply(200, settings());
        }
      }

      if (resource === "conversions") {
        if (method === "GET") {
          const rows = db.prepare(`SELECT c.*, v.title FROM conversions c LEFT JOIN videos v ON v.id = c.vsl ORDER BY c.at DESC LIMIT 200`).all();
          return reply(200, { conversions: rows });
        }
        if (method === "DELETE" && id) {
          db.prepare("DELETE FROM conversions WHERE id = ?").run(id);
          audit("conversão removida", id);
          return reply(200, { ok: true });
        }
      }
      return reply(404, { error: "not found" });
    } catch (error) {
      if (error instanceof PanelError || error instanceof HttpError) return reply(error.status, { error: error.message });
      console.error(error);
      return reply(500, { error: "internal error" });
    }
  }

  return { handle, originAllowed, analytics, daily, heatmap, live, testResults, settings, audit, library };
}

class PanelError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
