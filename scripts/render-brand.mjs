// Render brand PNGs (README banners, social preview) and the player and
// dashboard screenshots used on the site and in the README. Requires `npx playwright install chromium`.
//
//   node scripts/render-brand.mjs
import fs from "node:fs";
import http from "node:http";
import { chromium } from "playwright";

const root = new URL("../", import.meta.url);
const out = (p) => new URL(p, root).pathname;
const mark = fs.readFileSync(out("brand/mark.svg"), "utf8");
const fonts = `<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono&display=swap" rel="stylesheet">`;

// Same language as the landing page: off-white, blurred lime fields, frosted
// glass pills and thin type (see site/style.css and scripts/readme-banners.mjs).
const fonts2 = fonts.replace("wght@400;500;600", "wght@200;300;400;500").replace("Geist+Mono", "Geist+Mono:wght@400");
const page = (w, h, body) => `<!doctype html><html><head>${fonts2}<style>
*{box-sizing:border-box}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}
body{position:relative;font:300 16px Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased;color:#0A0A0B;background:#F7F7F4}
body::before{content:"";position:absolute;inset:-20%;filter:blur(60px);
  background:radial-gradient(34% 40% at 84% 8%,rgba(196,245,66,.7),transparent 70%),radial-gradient(28% 36% at 6% 96%,rgba(217,249,157,.8),transparent 70%)}
body::after{content:"";position:absolute;inset:0;
  background:linear-gradient(rgba(10,10,11,.045) 1px,transparent 1px) 0 0/48px 48px,linear-gradient(90deg,rgba(10,10,11,.045) 1px,transparent 1px) 0 0/48px 48px;
  -webkit-mask-image:radial-gradient(ellipse at 50% 0%,#000 25%,transparent 75%)}
main{position:absolute;inset:0;z-index:1}
.word{font-weight:500;letter-spacing:-.04em}.word b{font-weight:500;background:linear-gradient(transparent 56%,#C4F542 56%)}
.thin{font-weight:200;letter-spacing:-.055em;line-height:1}
.mark-hl{background:linear-gradient(transparent 62%,#C4F542 62%,#C4F542 92%,transparent 92%);font-weight:300}
.tag{color:#5B5B63}
.mono{font-family:"Geist Mono",monospace;font-weight:400}
.pill{display:inline-flex;align-items:center;border-radius:999px;padding:10px 20px;background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.9);
  box-shadow:inset 0 1px 0 #fff,0 0 0 1px rgba(10,10,11,.05),0 18px 36px -22px rgba(10,10,11,.25);backdrop-filter:blur(20px)}
.ink{color:#4D7C0F}
</style></head><body><main>${body}</main></body></html>`;
const logo = (size) => mark.replace('width="64" height="64"', `width="${size}" height="${size}"`);

const banner = page(1600, 480, `
  <div style="position:absolute;inset:0;display:flex;align-items:center;gap:56px;padding:0 120px">
    <div style="width:150px;height:150px;flex:none;filter:drop-shadow(0 24px 40px rgba(10,10,11,.14))">${logo(150)}</div>
    <div style="flex:1">
      <div class="thin" style="font-size:128px">Open<span class="mark-hl">Turb</span></div>
      <div class="tag" style="font-size:34px;margin-top:22px;letter-spacing:-.015em">The open-source video sales letter player</div>
    </div>
    <span class="pill mono ink" style="position:absolute;top:44px;right:56px;font-size:15px;letter-spacing:.12em">MIT · OPEN SOURCE</span>
  </div>`);

const social = page(1280, 640, `
  <div style="position:absolute;inset:0;padding:72px 88px 64px;display:flex;flex-direction:column">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <div style="display:flex;align-items:center;gap:16px">
        <div style="width:52px;height:52px">${logo(52)}</div>
        <div class="word" style="font-size:34px">Open<b>Turb</b></div>
      </div>
      <span class="pill mono ink" style="font-size:14px;letter-spacing:.12em">MIT · OPEN SOURCE</span>
    </div>
    <div class="thin" style="font-size:92px;margin-top:70px">The video player<br>built for <span class="mark-hl">sales letters</span>.</div>
    <div class="tag" style="font-size:25px;margin-top:34px;letter-spacing:-.01em">Smart progress · muted autoplay hook · resume · timed CTAs · honest analytics</div>
    <div class="mono tag" style="margin-top:auto;font-size:16px;letter-spacing:.06em">github.com/marcos-midnight/openturb</div>
  </div>`);

/** Screenshot the landing page player and the metrics demo (needs `npm run metrics && npm run build:site` first). */
async function player(browser) {
  const root = out("site-dist/");
  if (!fs.existsSync(root + "index.html")) return console.warn("skip player.png: run npm run build:site first");
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".m3u8": "application/vnd.apple.mpegurl", ".ts": "video/mp2t", ".m4s": "video/iso.segment" };
  const server = http.createServer((req, res) => {
    const file = root + decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "").replace(/\.\./g, "") || root + "index.html";
    const path = fs.existsSync(file) && fs.statSync(file).isFile() ? file : root + "index.html";
    res.writeHead(200, { "content-type": types[path.slice(path.lastIndexOf("."))] || "application/octet-stream" });
    fs.createReadStream(path).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const p = await browser.newPage({ viewport: { width: 1280, height: 880 }, deviceScaleFactor: 2, locale: "en-US" });
  await p.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: out("brand/readme/player.png") });
  await p.setViewportSize({ width: 1280, height: 1040 });
  await p.goto(`http://127.0.0.1:${server.address().port}/metrics/index.html`, { waitUntil: "networkidle" });
  await p.waitForSelector("#retention svg");
  const box = await p.locator("#retention svg").boundingBox();
  await p.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
  await p.waitForTimeout(200);
  await p.screenshot({ path: out("site/public/dashboard.png") });
  await p.close();
  server.close();
}

// CHROMIUM_PATH lets you reuse an existing Chromium instead of the bundled one.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const shoot = async (html, w, h, file) => {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(html, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: out(file) });
  await p.close();
};
await shoot(banner, 1600, 480, "brand/banner.png");
await shoot(social, 1280, 640, "brand/social-preview.png");
fs.copyFileSync(out("brand/social-preview.png"), out("site/public/social-preview.png"));
await player(browser);
await browser.close();
console.log("brand assets rendered");
