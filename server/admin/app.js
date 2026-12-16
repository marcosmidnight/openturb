// OpenTurb panel: router, layout and sign-in.
import { $, api, auth, base, esc, fmt, icon } from "./lib.js";
import * as library from "./library.js";
import * as video from "./video.js";
import * as analytics from "./analytics.js";
import * as pages from "./pages.js";

const root = $("#app");
export const state = { me: null, guard: null };

const NAV = [
  ["videos", "#/videos", "video", "Meus vídeos"],
  ["ab", "#/ab", "ab", "Testes A/B"],
  ["security", "#/security", "shield", "Segurança"],
  ["conversions", "#/conversions", "cart", "Conversões"],
  ["settings", "#/settings", "gear", "Configurações"],
];

/** Sidebar of the top-level sections. */
export function mainNav(active) {
  return `${NAV.map(([key, href, ic, label]) => `<a class="nav${key === active ? " on" : ""}" href="${href}">${icon(ic)}${label}</a>`).join("")}
    <a class="nav" href="https://github.com/marcos-midnight/openturb/tree/main/docs" target="_blank" rel="noopener">${icon("book")}Documentação</a>
    <div class="grow"></div><div class="foot">OpenTurb ${esc(state.me?.version || "")}</div>`;
}

const routes = [
  [/^#\/videos(?:\/folder\/([\w-]+))?$/, library.view],
  [/^#\/videos\/top$/, library.top],
  [/^#\/videos\/trash$/, library.trash],
  [/^#\/video\/([\w-]+)$/, video.details],
  [/^#\/video\/([\w-]+)\/edit(?:\/([\w-]+))?$/, video.editor],
  [/^#\/video\/([\w-]+)\/analytics(?:\/([\w-]+))?(?:\/([\w-]+))?$/, analytics.view],
  [/^#\/ab$/, pages.abList],
  [/^#\/ab\/([\w-]+)$/, pages.abDetail],
  [/^#\/security(?:\/(\w+))?$/, pages.security],
  [/^#\/conversions(?:\/(\w+))?$/, pages.conversions],
  [/^#\/settings(?:\/(\w+))?$/, pages.settings],
];

let cleanup = null;
let current = location.hash;
let topTimer = 0;

function shell() {
  if ($(".shell")) return;
  root.innerHTML = `<header class="top">
      <a class="logo" href="#/videos"><svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#fff" stroke="#0A0A0B" stroke-opacity=".12"/><path d="M32 10a22 22 0 1 1-21.5 17.3" fill="none" stroke="#65A30D" stroke-width="6" stroke-linecap="round"/><path d="M27 22.5v19l15-9.5z" fill="#0A0A0B"/></svg><b>Open<span>Turb</span></b></a>
      <span class="sp"></span>
      <a class="live-pill" id="live-pill" href="#/videos" title="Pessoas assistindo agora"><i></i><span>0 assistindo</span></a>
      <div class="usage" id="usage"><div><span>Plays este mês</span><b>—</b></div><div class="bar"><i style="width:0"></i></div></div>
      <button class="avatar" id="avatar" title="Conta">OT</button>
    </header>
    <div class="shell"><aside class="side" id="side"></aside><main class="main" id="main"></main></div>`;
  $("#avatar").onclick = (e) =>
    import("./lib.js").then(({ menu }) => menu(e.currentTarget, [
      { label: "Configurações", icon: "gear", onClick: () => (location.hash = "#/settings") },
      { label: "Dashboard clássico", icon: "chart", onClick: () => window.open(base + "/dashboard", "_blank") },
      "-",
      { label: "Sair", icon: "logout", danger: true, onClick: logout },
    ]));
  refreshTop();
  clearInterval(topTimer);
  topTimer = setInterval(refreshTop, 20000);
}

async function refreshTop() {
  try {
    state.me = await api("/me");
    const usage = $("#usage");
    if (!usage) return;
    usage.querySelector("b").textContent = fmt.n(state.me.plays_this_month);
    const foot = $(".side .foot");
    if (foot && foot.textContent.trim() === "OpenTurb") foot.textContent = `OpenTurb ${state.me.version}`;
    // The bar shows the month's progress (OpenTurb has no play limits).
    const d = new Date();
    usage.querySelector(".bar i").style.width = `${(d.getDate() / new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()) * 100}%`;
    const pill = $("#live-pill");
    pill.classList.toggle("on", state.me.live > 0);
    pill.querySelector("span").textContent = `${fmt.n(state.me.live)} assistindo`;
  } catch { /* handled by api() */ }
}

function logout() {
  auth.clear();
  location.hash = "#/login";
}

function login(message = "") {
  clearInterval(topTimer);
  root.innerHTML = `<div class="login"><form class="card">
    <a class="logo"><svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#fff" stroke="#0A0A0B" stroke-opacity=".12"/><path d="M32 10a22 22 0 1 1-21.5 17.3" fill="none" stroke="#65A30D" stroke-width="6" stroke-linecap="round"/><path d="M27 22.5v19l15-9.5z" fill="#0A0A0B"/></svg><b>Open<span>Turb</span></b></a>
    <h1>Entrar no painel</h1>
    <p class="muted" style="margin:0">Use o token de administrador exibido quando o collector iniciou (ou o valor de <code>OPENTURB_ADMIN_TOKEN</code>).</p>
    <label class="field"><span>Token de administrador</span><input class="input" name="t" type="password" autocomplete="current-password" required autofocus></label>
    <label class="check"><input type="checkbox" name="remember" checked> Manter conectado neste navegador</label>
    <button class="btn primary">Entrar</button>
    <small class="muted" id="msg" style="color:var(--danger)">${esc(message)}</small>
  </form></div>`;
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    auth.set(f.t.value.trim(), f.remember.checked);
    try {
      await api("/me");
      location.hash = "#/videos";
      route();
    } catch (error) {
      auth.clear();
      $("#msg").textContent = error.status === 401 ? "Token inválido." : error.message;
    }
  };
}

export async function route() {
  const hash = location.hash || "#/videos";
  if (state.guard && hash !== current) {
    if (!window.confirm("Você tem alterações não salvas. Sair mesmo assim?")) {
      history.replaceState(null, "", current);
      return;
    }
    state.guard = null;
  }
  current = hash;
  if (typeof cleanup === "function") cleanup();
  cleanup = null;
  document.querySelector(".popover")?.remove();
  document.querySelector(".menu")?.remove();
  if (hash === "#/login" || !auth.token) return login();
  const found = routes.find(([re]) => re.test(hash));
  if (!found) {
    location.hash = "#/videos";
    return;
  }
  shell();
  const params = found[0].exec(hash).slice(1);
  const main = $("#main"), side = $("#side");
  main.innerHTML = '<div class="empty">Carregando…</div>';
  window.scrollTo(0, 0);
  try {
    cleanup = await found[1]({ params, main, side, state, mainNav });
  } catch (error) {
    if (error.status === 401) return;
    main.innerHTML = `<div class="card empty">${icon("info", 28)}<b>Não foi possível carregar.</b><br><span class="muted">${esc(error.message)}</span></div>`;
    console.error(error);
  }
}

window.addEventListener("hashchange", route);
window.addEventListener("beforeunload", (e) => {
  if (state.guard) e.preventDefault();
});
route();
