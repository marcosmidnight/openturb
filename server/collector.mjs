/**
 * OpenTurb collector — a zero-dependency analytics backend for the player.
 *
 *   POST /sessions      open a playback session (public)
 *   POST /events        deliver a batch of playback events (public, token-bound)
 *   GET  /api/videos    list tracked videos (admin)
 *   GET  /api/stats     retention, play rate, watch time and breakdowns (admin)
 *   GET  /dashboard     built-in dashboard
 *   GET  /health        liveness probe
 *
 * Storage is SQLite through `node:sqlite` (Node ≥ 22.13). No IP addresses are
 * stored; only what the player sends plus the User-Agent header.
 */
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPanel, countryOf } from "./panel.mjs";

const EVENT_TYPES = new Set(["ready", "play", "resume", "pause", "seek", "buffer", "heartbeat", "ratechange", "ended", "exit", "hidden", "visible", "click", "error"]);
const MAX_BODY = 64 * 1024;
const MAX_BATCH = 60;
const MAX_EVENTS_PER_SESSION = 20000;
const BINS = 100;
const DAY = 86400000;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  vsl TEXT NOT NULL,
  device_id TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL,
  last_at TEXT NOT NULL,
  duration REAL NOT NULL DEFAULT 0,
  origin TEXT NOT NULL DEFAULT '',
  page_url TEXT NOT NULL DEFAULT '',
  referrer TEXT NOT NULL DEFAULT '',
  campaign TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  traffic TEXT NOT NULL DEFAULT '{}',
  language TEXT NOT NULL DEFAULT '',
  screen TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  player_version TEXT NOT NULL DEFAULT '',
  event_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sessions_vsl_started ON sessions (vsl, started_at);
CREATE TABLE IF NOT EXISTS events (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  type TEXT NOT NULL,
  position REAL NOT NULL,
  from_pos REAL,
  to_pos REAL,
  elapsed REAL NOT NULL DEFAULT 0,
  rate REAL NOT NULL DEFAULT 1,
  at TEXT NOT NULL,
  PRIMARY KEY (session_id, seq)
) WITHOUT ROWID;
`;

const text = (value, max = 300) => (typeof value === "string" ? value.slice(0, max) : "");
const finite = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

/** Merge watched intervals and return which of `bins` equal slices of `duration` they cover. */
export function coverage(intervals, duration, bins = BINS) {
  const covered = new Uint8Array(bins);
  if (!(duration > 0)) return covered;
  const merged = [];
  for (const [from, to] of [...intervals].sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && from <= last[1] + 0.5) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  for (let i = 0, j = 0; i < bins; i++) {
    const point = ((i + 0.5) * duration) / bins;
    while (j < merged.length && merged[j][1] < point) j++;
    if (j < merged.length && merged[j][0] <= point) covered[i] = 1;
  }
  return covered;
}

/**
 * Where does the audience drop the most during the first 80% of the video?
 * The smart progress bar accelerates until that point. Returns `null` without
 * enough evidence (≥100 visitors and a drop of at least 3%).
 */
export function progressProfile(visitorCoverages, duration) {
  const samples = visitorCoverages.length;
  if (samples < 100 || !(duration >= 30)) return null;
  const points = Array.from({ length: 16 }, (_, i) => (duration * (i + 1)) / 20);
  let previous = samples, largest = 0, second = 0;
  points.forEach((point, i) => {
    const watched = visitorCoverages.filter((intervals) => intervals.some(([from, to]) => from <= point && to >= point)).length;
    // Coverage can rise after seeks; a later rise must not create a false drop.
    const current = Math.min(previous, watched);
    const drop = (previous - current) / samples;
    if (drop > largest) {
      largest = drop;
      second = (duration * (i + 1)) / 20;
    }
    previous = current;
  });
  if (largest < 0.03) return null;
  return {
    samples,
    duration,
    surgeSeconds: Math.max(5, Math.min(120, duration * 0.4, second)),
    targetPercent: 60 + Math.min(15, largest * 50),
  };
}

const mode = (values) => {
  const counts = new Map();
  let best = 0, winner = 0;
  for (const v of values) {
    if (!(v > 0)) continue;
    const key = Math.round(v * 10) / 10;
    const n = (counts.get(key) || 0) + 1;
    counts.set(key, n);
    if (n > best) [best, winner] = [n, key];
  }
  return winner;
};

/**
 * @param {object} options
 * @param {string} [options.database]   SQLite file (default in-memory)
 * @param {string} [options.secret]     HMAC secret for session tokens (persisted when omitted)
 * @param {string} [options.adminToken] Bearer token for /api and /dashboard (persisted when omitted)
 * @param {string[]} [options.origins]  Allowed page origins; empty = any
 * @param {boolean} [options.trustProxy] Read client IP (rate limiting only) from X-Forwarded-For
 * @param {number} [options.retentionDays] Delete sessions older than this (0 = keep forever)
 * @param {string} [options.playerScript] Path to openturb.min.js to serve at /openturb.min.js
 */
export function createCollector(options = {}) {
  const db = new DatabaseSync(options.database || ":memory:");
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  // Columns added after 0.1.0: migrate databases created by older versions.
  const columns = new Set(db.prepare("PRAGMA table_info(sessions)").all().map((c) => c.name));
  if (!columns.has("country")) db.exec("ALTER TABLE sessions ADD COLUMN country TEXT NOT NULL DEFAULT ''");
  if (!columns.has("ab_test")) db.exec("ALTER TABLE sessions ADD COLUMN ab_test TEXT NOT NULL DEFAULT ''");
  db.exec("CREATE INDEX IF NOT EXISTS sessions_last ON sessions (last_at)");
  const getMeta = db.prepare("SELECT value FROM meta WHERE key = ?");
  const setMeta = db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)");
  const persisted = (key, given) => {
    if (given) return given;
    setMeta.run(key, crypto.randomBytes(24).toString("base64url"));
    return getMeta.get(key).value;
  };
  const secret = persisted("secret", options.secret);
  const adminToken = persisted("admin_token", options.adminToken);
  const origins = new Set((options.origins || []).map((o) => o.replace(/\/+$/, "")));
  const dashboardHtml = fs.readFileSync(new URL("./dashboard.html", import.meta.url), "utf8");
  const playerScript = options.playerScript && fs.existsSync(options.playerScript) ? fs.readFileSync(options.playerScript) : null;

  const sign = (id) => crypto.createHmac("sha256", secret).update(id).digest("base64url");
  const verify = (id, token) => {
    if (typeof id !== "string" || typeof token !== "string") return false;
    const expected = Buffer.from(sign(id));
    const given = Buffer.from(token);
    return expected.length === given.length && crypto.timingSafeEqual(expected, given);
  };

  const insertSession = db.prepare(`INSERT INTO sessions
    (id, vsl, device_id, started_at, last_at, duration, origin, page_url, referrer, campaign, source, traffic, language, screen, user_agent, player_version, country, ab_test)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const findSession = db.prepare("SELECT id, started_at, last_at, event_count FROM sessions WHERE id = ?");
  const insertEvent = db.prepare(`INSERT OR IGNORE INTO events
    (session_id, seq, type, position, from_pos, to_pos, elapsed, rate, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const touchSession = db.prepare("UPDATE sessions SET last_at = MAX(last_at, ?), event_count = event_count + ? WHERE id = ?");

  // Small in-memory rate limiter for the public endpoints.
  const buckets = new Map();
  const limited = (ip, kind, limit) => {
    const key = kind + ":" + ip;
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.reset < now) {
      if (buckets.size > 50000) buckets.clear();
      bucket = { count: 0, reset: now + 60000 };
      buckets.set(key, bucket);
    }
    return ++bucket.count > limit;
  };

  const profileCache = new Map();
  function profileFor(vsl, duration) {
    if (!(duration > 0)) return null;
    const key = vsl + "|" + Math.round(duration);
    const cached = profileCache.get(key);
    if (cached && cached.until > Date.now()) return cached.value;
    const now = Date.now();
    const rows = db.prepare(`SELECT s.device_id, s.id, e.from_pos, e.to_pos FROM sessions s JOIN events e ON e.session_id = s.id
      WHERE s.vsl = ? AND ABS(s.duration - ?) < 1 AND s.started_at >= ? AND s.last_at <= ?
        AND e.from_pos IS NOT NULL AND e.to_pos > e.from_pos AND e.elapsed > 0`)
      .all(vsl, duration, new Date(now - 30 * DAY).toISOString(), new Date(now - 15 * 60000).toISOString());
    const visitors = new Map();
    for (const row of rows) {
      const visitor = row.device_id || "session:" + row.id;
      if (!visitors.has(visitor)) visitors.set(visitor, []);
      visitors.get(visitor).push([row.from_pos, row.to_pos]);
    }
    const value = progressProfile([...visitors.values()], duration);
    if (profileCache.size > 500) profileCache.clear();
    profileCache.set(key, { until: now + 300000, value });
    return value;
  }

  function openSession(body, request) {
    const vsl = text(body.vsl, 120);
    if (!vsl) throw new HttpError(400, "vsl is required");
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const duration = finite(body.duration, 0, 86400) ? body.duration : 0;
    const traffic = body.traffic && typeof body.traffic === "object"
      ? Object.fromEntries(Object.entries(body.traffic).filter(([k, v]) => /^utm_[a-z]+$/.test(k) && typeof v === "string").slice(0, 10).map(([k, v]) => [k, v.slice(0, 300)]))
      : {};
    insertSession.run(
      id, vsl, text(body.device_id, 64), now, now, duration, request.origin,
      text(body.page_url, 1000), text(body.referrer, 1000), text(body.campaign, 200), text(body.source, 200),
      JSON.stringify(traffic), text(body.language, 35),
      finite(body.screen_width, 0, 20000) && finite(body.screen_height, 0, 20000) ? `${body.screen_width}x${body.screen_height}` : "",
      text(request.userAgent, 400), text(body.player_version, 40),
      request.country || countryOf({}, body.language), text(request.abTest, 40),
    );
    return { session: id, token: sign(id), started_at: now, progress_profile: profileFor(vsl, duration) };
  }

  function receiveEvents(body) {
    if (!verify(body.session, body.token)) throw new HttpError(403, "invalid session token");
    const session = findSession.get(body.session);
    if (!session) throw new HttpError(404, "unknown session");
    if (!Array.isArray(body.events) || body.events.length > MAX_BATCH) throw new HttpError(400, "events must be an array of at most 60 items");
    if (session.event_count + body.events.length > MAX_EVENTS_PER_SESSION) throw new HttpError(413, "session event limit reached");
    const earliest = Date.parse(session.started_at) - DAY;
    const latest = Date.now() + 5 * 60000;
    let accepted = 0, lastAt = session.last_at;
    db.exec("BEGIN");
    try {
      for (const e of body.events) {
        if (!e || !Number.isInteger(e.seq) || e.seq < 0 || e.seq > 1e7 || !EVENT_TYPES.has(e.type) || !finite(e.position, 0, 86400)) continue;
        const at = Date.parse(e.at);
        if (!Number.isFinite(at) || at < earliest || at > latest) continue;
        const ranged = finite(e.from, 0, 86400) && finite(e.to, 0, 86400) && e.to >= e.from && e.to - e.from <= 600;
        const elapsed = ranged && finite(e.elapsed, 0, 600) ? e.elapsed : 0;
        const iso = new Date(at).toISOString();
        const result = insertEvent.run(body.session, e.seq, e.type, e.position, ranged ? e.from : null, ranged ? e.to : null,
          elapsed, finite(e.playback_rate, 0.25, 4) ? e.playback_rate : 1, iso);
        if (result.changes) {
          accepted++;
          if (iso > lastAt) lastAt = iso;
        }
      }
      touchSession.run(lastAt, accepted, body.session);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return { accepted };
  }

  function videos() {
    return db.prepare(`SELECT vsl, COUNT(*) sessions, MAX(started_at) last_seen FROM sessions GROUP BY vsl ORDER BY last_seen DESC`).all();
  }

  /** Aggregate metrics for one video in [from, to). */
  function stats({ vsl, from, to, source = "", campaign = "" }) {
    if (!vsl) throw new HttpError(400, "vsl is required");
    const start = from ? new Date(from) : new Date(Date.now() - 30 * DAY);
    const end = to ? new Date(to) : new Date(Date.now() + 60000);
    if (Number.isNaN(+start) || Number.isNaN(+end)) throw new HttpError(400, "invalid period");
    const filters = ["vsl = ?", "started_at >= ?", "started_at < ?"];
    const params = [vsl, start.toISOString(), end.toISOString()];
    if (source) filters.push("source = ?"), params.push(source);
    if (campaign) filters.push("campaign = ?"), params.push(campaign);
    const where = filters.join(" AND ");
    const sessions = new Map();
    for (const s of db.prepare(`SELECT id, device_id, started_at, duration, source, campaign FROM sessions WHERE ${where}`).all(...params))
      sessions.set(s.id, { ...s, played: false, clicked: false, watch: 0, intervals: [] });
    for (const e of db.prepare(`SELECT session_id, type, from_pos, to_pos, elapsed FROM events WHERE session_id IN (SELECT id FROM sessions WHERE ${where})`).iterate(...params)) {
      const s = sessions.get(e.session_id);
      if (!s) continue;
      if (e.type === "play" || e.type === "resume" || e.elapsed > 0) s.played = true;
      if (e.type === "click") s.clicked = true;
      s.watch += e.elapsed;
      if (e.from_pos != null && e.to_pos > e.from_pos && e.elapsed > 0) s.intervals.push([e.from_pos, e.to_pos]);
    }
    const all = [...sessions.values()];
    const duration = mode(all.map((s) => s.duration)) || Math.max(0, ...all.flatMap((s) => s.intervals.map((i) => i[1])));
    const retention = new Array(BINS).fill(0);
    const summarize = (group) => {
      const played = group.filter((s) => s.played);
      let completed = 0, coveredBins = 0;
      for (const s of played) {
        const covered = coverage(s.intervals, duration);
        if (covered[BINS - 5]) completed++;
        for (let i = 0; i < BINS; i++) coveredBins += covered[i];
        if (group === all) for (let i = 0; i < BINS; i++) retention[i] += covered[i];
      }
      const watch = played.reduce((sum, s) => sum + s.watch, 0);
      return {
        sessions: group.length,
        visitors: new Set(group.map((s) => s.device_id || s.id)).size,
        plays: played.length,
        play_rate: group.length ? played.length / group.length : 0,
        watch_time: watch,
        avg_watch_time: played.length ? watch / played.length : 0,
        avg_percent_watched: played.length ? coveredBins / played.length / BINS : 0,
        completion_rate: played.length ? completed / played.length : 0,
        early_exit_rate: played.length ? played.filter((s) => s.watch < 10).length / played.length : 0,
        clicks: group.filter((s) => s.clicked).length,
        click_rate: played.length ? group.filter((s) => s.clicked && s.played).length / played.length : 0,
      };
    };
    const totals = summarize(all);
    const by = (key) => {
      const groups = new Map();
      for (const s of all) {
        const k = s[key] || "(none)";
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(s);
      }
      return [...groups].map(([name, group]) => ({ name, ...summarize(group) })).sort((a, b) => b.sessions - a.sessions).slice(0, 50);
    };
    const days = new Map();
    for (const s of all) {
      const day = s.started_at.slice(0, 10);
      const d = days.get(day) || { day, sessions: 0, plays: 0, clicks: 0 };
      d.sessions++;
      if (s.played) d.plays++;
      if (s.clicked) d.clicks++;
      days.set(day, d);
    }
    return {
      vsl,
      from: start.toISOString(),
      to: end.toISOString(),
      duration,
      totals,
      retention: retention.map((n, i) => ({ at: ((i + 0.5) * duration) / BINS, share: totals.plays ? n / totals.plays : 0 })),
      daily: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
      sources: by("source"),
      campaigns: by("campaign"),
      progress_profile: profileFor(vsl, duration),
    };
  }

  const panel = createPanel({ db, options, adminToken, coverage, mode });

  function purge() {
    if (!(options.retentionDays > 0)) return 0;
    return db.prepare("DELETE FROM sessions WHERE started_at < ?").run(new Date(Date.now() - options.retentionDays * DAY).toISOString()).changes;
  }
  purge();
  const purgeTimer = setInterval(purge, 6 * 3600000);
  purgeTimer.unref?.();

  const readBody = (req) => new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, "body too large"));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        reject(new HttpError(400, "invalid JSON"));
      }
    });
    req.on("error", reject);
  });

  /** Node `http` request handler. Mount it under any prefix with `options.base`. */
  async function handle(req, res) {
    const base = (options.base || "").replace(/\/+$/, "");
    const url = new URL(req.url || "/", "http://collector.local");
    let route = url.pathname;
    if (base) {
      if (!route.startsWith(base + "/") && route !== base) return send(res, 404, { error: "not found" });
      route = route.slice(base.length) || "/";
    }
    const origin = (req.headers.origin || "").replace(/\/+$/, "");
    // A/B test variants report to /ab/<test>/sessions so their sessions are tagged.
    let abTest = "";
    const abRoute = /^\/ab\/([\w-]{1,40})\/(sessions|events)$/.exec(route);
    if (abRoute) [abTest, route] = [abRoute[1], "/" + abRoute[2]];
    const publicRoute = route === "/sessions" || route === "/events";
    if (publicRoute) {
      // Without an allow-list (env or panel domains) any page may embed the player and report to us.
      const allowed = panel.originAllowed(origin, origins, req.headers.host);
      if (origin && allowed) res.setHeader("Access-Control-Allow-Origin", origin), res.setHeader("Vary", "Origin");
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods", "POST");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Access-Control-Max-Age", "86400");
        return send(res, allowed ? 204 : 403);
      }
      if (!allowed) return send(res, 403, { error: "origin not allowed" });
    }
    try {
      const forwarded = options.trustProxy ? String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() : "";
      const ip = forwarded || req.socket?.remoteAddress || "unknown";
      if (req.method === "POST" && route === "/sessions") {
        if (limited(ip, "s", 60)) return send(res, 429, { error: "too many sessions" });
        return send(res, 200, openSession(await readBody(req), { origin, userAgent: req.headers["user-agent"] || "", country: countryOf(req.headers), abTest }));
      }
      if (req.method === "POST" && route === "/events") {
        if (limited(ip, "e", 600)) return send(res, 429, { error: "too many requests" });
        return send(res, 200, receiveEvents(await readBody(req)));
      }
      if (req.method === "GET" && route === "/health") return send(res, 200, { ok: true });
      if (req.method === "GET" && (route === "/dashboard" || route === "/dashboard/")) {
        res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'");
        return send(res, 200, dashboardHtml, "text/html; charset=utf-8");
      }
      if (await panel.handle(req, res, route, url, send, HttpError)) return;
      if (req.method === "GET" && route === "/openturb.min.js" && playerScript) {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "public, max-age=3600");
        return send(res, 200, playerScript, "text/javascript; charset=utf-8");
      }
      if (route.startsWith("/api/")) {
        const auth = String(req.headers.authorization || "");
        const given = Buffer.from(auth.startsWith("Bearer ") ? auth.slice(7) : "");
        const expected = Buffer.from(adminToken);
        if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return send(res, 401, { error: "unauthorized" });
        if (req.method === "GET" && route === "/api/videos") return send(res, 200, { videos: videos() });
        if (req.method === "GET" && route === "/api/stats")
          return send(res, 200, stats(Object.fromEntries(["vsl", "from", "to", "source", "campaign"].map((k) => [k, url.searchParams.get(k) || ""]))));
      }
      return send(res, 404, { error: "not found" });
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message });
      console.error(error);
      return send(res, 500, { error: "internal error" });
    }
  }

  return {
    handle,
    stats,
    videos,
    purge,
    adminToken,
    panel,
    db,
    close() {
      clearInterval(purgeTimer);
      db.close();
    },
  };
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body, type = "application/json; charset=utf-8") {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (body === undefined) return res.end();
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", res.getHeader("Cache-Control") || "no-store");
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

/** Resolve the default player bundle shipped next to the collector. */
export const defaultPlayerScript = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist", "openturb.min.js");
