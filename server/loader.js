/*! OpenTurb loader: mounts panel-managed videos and A/B tests.
 *
 *   <div data-openturb-video="VIDEO_ID"></div>
 *   <div data-openturb-ab="TEST_ID"></div>
 *   <script src="https://collector.example/loader.js" defer></script>
 *
 * Fetches each video's published settings, loads the player bundle once,
 * fires Meta Pixel / GA4 / GTM events at the moments chosen in the panel and
 * appends the playback session to checkout links so sales can be attributed.
 */
(() => {
  if (window.__openturbLoader) return window.__openturbLoader.scan();
  const script = document.currentScript || document.querySelector('script[src$="/loader.js"]');
  const base = new URL(script ? script.src : location.href).href.replace(/\/loader\.js(?:[?#].*)?$/, "");
  const sessions = new Map(); // player element -> { session, video }
  let lastSession = null;
  let param = "sck";
  let player;

  const loadPlayer = () => (player ||= window.OpenTurb ? Promise.resolve(window.OpenTurb) : new Promise((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = base + "/openturb.min.js";
    tag.async = true;
    tag.onload = () => resolve(window.OpenTurb);
    tag.onerror = () => reject(Error("OpenTurb: player bundle failed to load"));
    document.head.appendChild(tag);
  }));

  const getJson = async (path) => {
    const response = await fetch(base + path, { credentials: "omit" });
    if (!response.ok) throw Error("OpenTurb: " + path + " answered " + response.status);
    return response.json();
  };

  const pick = (test) => {
    const key = "openturb-ab:" + test.id;
    let chosen;
    try {
      chosen = localStorage.getItem(key);
    } catch { /* no storage: pick per page view */ }
    if (!test.variants.some((v) => v.video === chosen)) {
      const total = test.variants.reduce((n, v) => n + v.weight, 0);
      let r = Math.random() * total;
      chosen = (test.variants.find((v) => (r -= v.weight) < 0) || test.variants[0]).video;
      try {
        localStorage.setItem(key, chosen);
      } catch { /* ignore */ }
    }
    return chosen;
  };

  async function mountOne(el) {
    if (el.__openturb) return;
    el.__openturb = true;
    try {
      let id = el.getAttribute("data-openturb-video");
      let tracking = "";
      const testId = el.getAttribute("data-openturb-ab");
      if (testId) {
        const test = await getJson("/ab/" + encodeURIComponent(testId) + ".json");
        if (!test.variants.length) return;
        id = test.variants.length === 1 ? test.variants[0].video : pick(test);
        if (test.tracked) tracking = base + "/ab/" + encodeURIComponent(testId);
      }
      const [video, OpenTurb] = await Promise.all([getJson("/p/" + encodeURIComponent(id) + ".json"), loadPlayer()]);
      param = video.param || param;
      el.__openturbVideo = video;
      el.setAttribute("data-openturb-player", video.id);
      el.setAttribute("data-src", video.src);
      if (video.title) el.setAttribute("data-title", video.title);
      if (video.duration) el.setAttribute("data-duration", String(video.duration));
      el.setAttribute("data-config", JSON.stringify(video.config || {}));
      if (video.config && video.config.messages) el.setAttribute("data-messages", JSON.stringify(video.config.messages));
      if (el.getAttribute("data-tracking") !== "false") el.setAttribute("data-tracking", tracking || video.tracking);
      await OpenTurb.mountElement(el);
    } catch (error) {
      el.__openturb = false;
      console.error(error);
    }
  }

  function scan(root = document) {
    for (const el of root.querySelectorAll("[data-openturb-video],[data-openturb-ab]")) void mountOne(el);
  }

  // ---- pixels: fire once per page view and video
  const fired = new Set();
  function fire(el, name, extra) {
    const video = el && el.__openturbVideo;
    if (!video) return;
    const pixels = video.pixels || {};
    const key = video.id + ":" + name;
    if (fired.has(key)) return;
    fired.add(key);
    const data = Object.assign({ video_id: video.id, video_title: video.title }, extra);
    if (pixels.meta && typeof window.fbq === "function") window.fbq("trackCustom", name, data);
    if (pixels.ga4 && typeof window.gtag === "function") window.gtag("event", name, data);
    if (pixels.gtm && Array.isArray(window.dataLayer)) window.dataLayer.push(Object.assign({ event: name }, data));
  }
  const ownerOf = (event) => event.composedPath().find((n) => n instanceof Element && n.__openturbVideo);

  document.addEventListener("openturb:session", (event) => {
    const el = ownerOf(event);
    lastSession = event.detail.session;
    if (el) sessions.set(el, event.detail.session);
  });
  document.addEventListener("openturb:event", (event) => {
    const el = ownerOf(event);
    if (!el) return;
    const video = el.__openturbVideo;
    const pixels = video.pixels || {};
    const type = event.detail.type;
    if (type === "play" && pixels.play !== false) fire(el, pixels.play_event || "VideoPlay");
    if (type === "click" && pixels.cta !== false) fire(el, pixels.cta_event || "VideoCTA");
    const duration = video.duration || 0;
    if (duration > 0 && Array.isArray(pixels.milestones))
      for (const percent of pixels.milestones)
        if (event.detail.position >= (duration * percent) / 100) fire(el, "VideoWatched" + percent, { percent });
    if (pixels.pitch && video.pitch && event.detail.position >= video.pitch) fire(el, "VideoPitch");
  });

  // ---- conversions: carry the session to checkout pages in the chosen query parameter
  document.addEventListener("click", (event) => {
    const path = event.composedPath();
    const link = path.find((n) => n instanceof HTMLAnchorElement && n.href);
    if (!link) return;
    const el = path.find((n) => n instanceof Element && n.__openturbVideo);
    const session = (el && sessions.get(el)) || (link.closest("[data-openturb-cta]") || link.hasAttribute("data-openturb-checkout") ? lastSession : null);
    if (!session) return;
    try {
      const url = new URL(link.href, location.href);
      if (url.origin === location.origin && !link.hasAttribute("data-openturb-checkout") && !el) return;
      if (!url.searchParams.get(param)) url.searchParams.set(param, session);
      for (const [k, v] of new URLSearchParams(location.search)) if (/^utm_/.test(k) && !url.searchParams.has(k)) url.searchParams.set(k, v);
      link.href = url.href;
    } catch { /* leave the link alone */ }
  }, true);

  window.__openturbLoader = { scan };
  const start = () => {
    scan();
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n instanceof Element) {
        if (n.matches("[data-openturb-video],[data-openturb-ab]")) void mountOne(n);
        scan(n);
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
