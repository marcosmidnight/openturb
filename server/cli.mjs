#!/usr/bin/env node
/**
 * Run the OpenTurb collector as a standalone HTTP server.
 *
 *   PORT                      default 8787
 *   HOST                      default 0.0.0.0
 *   OPENTURB_DB               SQLite file, default ./data/openturb.sqlite
 *   OPENTURB_ORIGINS          comma-separated page origins allowed to report (empty = any)
 *   OPENTURB_ADMIN_TOKEN      dashboard/API token (generated and stored when unset)
 *   OPENTURB_SECRET           session token secret (generated and stored when unset)
 *   OPENTURB_TRUST_PROXY      "1" to read client IPs from X-Forwarded-For (rate limiting only)
 *   OPENTURB_RETENTION_DAYS   delete sessions older than N days (default 0 = never)
 *   OPENTURB_BASE             path prefix, e.g. /ot
 *   OPENTURB_MEDIA            folder for videos uploaded in the panel, default <db folder>/media
 *   OPENTURB_MAX_UPLOAD_MB    largest upload accepted by the panel, default 2048
 *   OPENTURB_PUBLIC_URL       public URL of this collector (embed codes, uploaded media), default from Host
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createCollector, defaultPlayerScript } from "./collector.mjs";

const env = process.env;
const database = path.resolve(env.OPENTURB_DB || "data/openturb.sqlite");
fs.mkdirSync(path.dirname(database), { recursive: true });
const collector = createCollector({
  database,
  origins: (env.OPENTURB_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
  adminToken: env.OPENTURB_ADMIN_TOKEN || undefined,
  secret: env.OPENTURB_SECRET || undefined,
  trustProxy: env.OPENTURB_TRUST_PROXY === "1",
  retentionDays: Number(env.OPENTURB_RETENTION_DAYS) || 0,
  base: env.OPENTURB_BASE || "",
  playerScript: defaultPlayerScript,
  mediaDir: env.OPENTURB_MEDIA || path.join(path.dirname(database), "media"),
  maxUploadMb: Number(env.OPENTURB_MAX_UPLOAD_MB) || 2048,
  publicUrl: env.OPENTURB_PUBLIC_URL || "",
  version: JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
});
const port = Number(env.PORT) || 8787;
const host = env.HOST || "0.0.0.0";
const server = http.createServer((req, res) => void collector.handle(req, res));
server.requestTimeout = 15000;
server.listen(port, host, () => {
  const base = env.OPENTURB_BASE || "";
  console.log(`OpenTurb collector listening on http://${host}:${port}${base}`);
  console.log(`  database   ${database}`);
  console.log(`  panel      http://localhost:${port}${base}/admin`);
  console.log(`  dashboard  http://localhost:${port}${base}/dashboard`);
  if (!env.OPENTURB_ADMIN_TOKEN) console.log(`  admin token ${collector.adminToken}  (set OPENTURB_ADMIN_TOKEN to choose your own)`);
});
const stop = () => server.close(() => {
  collector.close();
  process.exit(0);
});
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
