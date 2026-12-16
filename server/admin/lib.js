// Shared helpers for the OpenTurb panel: API client, formatting, dialogs, date ranges.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Collector root, e.g. "" or "/ot" when the collector runs under a prefix. */
export const base = location.pathname.replace(/\/admin(?:\/.*)?$/, "");
export const origin = location.origin + base;

const TOKEN_KEY = "openturb-admin-token";
export const auth = {
  get token() {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";
  },
  set(token, remember) {
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  },
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = "GET", body, raw = false } = {}) {
  const response = await fetch(base + "/api/panel" + path, {
    method,
    headers: { Authorization: "Bearer " + auth.token, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) {
    auth.clear();
    location.hash = "#/login";
    throw new ApiError(401, "Sessão expirada");
  }
  if (!response.ok) {
    let message = response.statusText;
    try {
      message = (await response.json()).error || message;
    } catch { /* not JSON */ }
    throw new ApiError(response.status, message);
  }
  return raw ? response : response.json();
}

/** PUT a file to the upload endpoint with progress. Resolves to `{ url }`. */
export function uploadFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", base + "/api/panel/upload?name=" + encodeURIComponent(file.name));
    xhr.setRequestHeader("Authorization", "Bearer " + auth.token);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new ApiError(xhr.status, data.error || "Falha no upload"));
    };
    xhr.onerror = () => reject(new ApiError(0, "Falha de rede no upload"));
    xhr.send(file);
  });
}

/** Absolute URL for media stored by the collector ("/media/x.mp4"). */
export const mediaUrl = (url) => (url && url.startsWith("/") ? location.origin + url : url || "");

const nf = new Intl.NumberFormat("pt-BR");
const pf = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmt = {
  n: (v) => (v == null ? "—" : nf.format(Math.round(v))),
  pct: (v) => (v == null ? "—" : pf.format(v * 100) + "%"),
  pct1: (v) => (v == null ? "—" : (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%"),
  time(seconds) {
    const s = Math.max(0, Math.round(seconds || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${String(m).padStart(2, "0")}:${x}`;
  },
  money(value, currency = "BRL") {
    try {
      return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(value || 0);
    } catch {
      return `${currency} ${pf.format(value || 0)}`;
    }
  },
  date: (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—"),
  datetime: (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—"),
  ago(iso) {
    if (!iso) return "—";
    const s = (Date.now() - Date.parse(iso)) / 1000;
    if (s < 60) return "agora mesmo";
    if (s < 3600) return `há ${Math.round(s / 60)} min`;
    if (s < 86400) return `há ${Math.round(s / 3600)} h`;
    return `há ${Math.round(s / 86400)} d`;
  },
};

/** "1:23" / "01:02:03" / "83" → seconds. */
export function parseTime(value) {
  const parts = String(value || "").trim().split(":").map((p) => Number(p.replace(",", ".")));
  if (!parts.length || parts.some((p) => !Number.isFinite(p) || p < 0)) return NaN;
  return parts.reduce((total, p) => total * 60 + p, 0);
}

export const icons = {
  video: '<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h8A2.5 2.5 0 0 1 16 6.5v7a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 3 13.5z"/><path d="m16 8.5 4.2-2.4a.5.5 0 0 1 .8.4v7a.5.5 0 0 1-.8.4L16 11.5"/>',
  ab: '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7 15h10"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M3 4h2.2l2.2 11h10.4l2-8H6.3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  download: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/>',
  upload: '<path d="M12 21V9m0 0-4 4m4-4 4 4M4 3h16"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  dots: '<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  retention: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  summary: '<path d="M3 3v18h18"/><path d="m7 14 4-5 4 3 5-6"/>',
  funnel: '<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  live: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  compare: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
};
export const icon = (name, size = 18) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ""}</svg>`;

// ------------------------------------------------------------------ dialogs

export function toast(message, kind = "ok") {
  let box = $("#toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    document.body.append(box);
  }
  const el = document.createElement("div");
  el.className = "toast " + kind;
  el.textContent = message;
  box.append(el);
  setTimeout(() => el.classList.add("out"), 3200);
  setTimeout(() => el.remove(), 3600);
}

export function modal({ title, body = "", actions = [], wide = false, onOpen }) {
  const back = document.createElement("div");
  back.className = "modal-back";
  back.innerHTML = `<div class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="Fechar">${icon("x")}</button></div>
    <div class="modal-body">${body}</div>
    ${actions.length ? `<div class="modal-foot">${actions.map((a, i) => `<button class="btn ${a.kind || ""}" data-action="${i}">${esc(a.label)}</button>`).join("")}</div>` : ""}
  </div>`;
  const close = () => {
    back.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => e.key === "Escape" && close();
  back.addEventListener("mousedown", (e) => e.target === back && close());
  back.querySelector("[data-close]").onclick = close;
  back.querySelectorAll("[data-action]").forEach((b) => {
    b.onclick = async () => {
      const action = actions[Number(b.dataset.action)];
      if (!action.onClick) return close();
      b.disabled = true;
      try {
        const keep = await action.onClick(back.querySelector(".modal"), close);
        if (keep !== true) close();
      } catch (error) {
        toast(error.message, "err");
      } finally {
        b.disabled = false;
      }
    };
  });
  document.addEventListener("keydown", onKey);
  document.body.append(back);
  const el = back.querySelector(".modal");
  onOpen?.(el, close);
  el.querySelector("input,select,textarea")?.focus();
  return { el, close };
}

export function confirmDialog(title, message, { danger = false, confirm = "Confirmar" } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const { el } = modal({
      title,
      body: `<p class="muted">${message}</p>`,
      actions: [
        { label: "Cancelar", onClick: () => resolve(false) },
        { label: confirm, kind: danger ? "danger" : "primary", onClick: () => ((answered = true), resolve(true)) },
      ],
    });
    new MutationObserver((_, obs) => {
      if (!el.isConnected) {
        obs.disconnect();
        if (!answered) resolve(false);
      }
    }).observe(document.body, { childList: true });
  });
}

export function promptDialog(title, label, value = "", { placeholder = "", confirm = "Salvar" } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const { el } = modal({
      title,
      body: `<label class="field"><span>${esc(label)}</span><input class="input" name="v" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`,
      actions: [
        { label: "Cancelar", onClick: () => resolve(null) },
        { label: confirm, kind: "primary", onClick: (m) => ((done = true), resolve(m.querySelector("[name=v]").value.trim())) },
      ],
    });
    el.querySelector("input").addEventListener("keydown", (e) => e.key === "Enter" && el.querySelector('[data-action="1"]').click());
    new MutationObserver((_, obs) => {
      if (!el.isConnected) {
        obs.disconnect();
        if (!done) resolve(null);
      }
    }).observe(document.body, { childList: true });
  });
}

export async function copy(text, message = "Copiado!") {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  toast(message);
}

/** Small dropdown menu anchored to a button. */
export function menu(anchor, items) {
  document.querySelector(".menu")?.remove();
  const el = document.createElement("div");
  el.className = "menu";
  el.innerHTML = items.map((it, i) => (it === "-" ? '<hr>' : `<button data-i="${i}" class="${it.danger ? "danger" : ""}">${it.icon ? icon(it.icon, 16) : ""}${esc(it.label)}</button>`)).join("");
  document.body.append(el);
  const r = anchor.getBoundingClientRect();
  el.style.top = `${r.bottom + window.scrollY + 6}px`;
  el.style.left = `${Math.max(8, r.right + window.scrollX - el.offsetWidth)}px`;
  const close = (e) => {
    if (e && el.contains(e.target)) return;
    el.remove();
    document.removeEventListener("mousedown", close);
  };
  el.querySelectorAll("button").forEach((b) => (b.onclick = () => {
    close();
    items[Number(b.dataset.i)].onClick();
  }));
  setTimeout(() => document.addEventListener("mousedown", close));
}

// --------------------------------------------------------------- date range

const RANGE_KEY = "openturb-range";
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const PRESETS = {
  today: { label: "Hoje", make: () => [startOfDay(new Date()), addDays(startOfDay(new Date()), 1)] },
  yesterday: { label: "Ontem", make: () => [addDays(startOfDay(new Date()), -1), startOfDay(new Date())] },
  "7d": { label: "Últimos 7 dias", make: () => [addDays(startOfDay(new Date()), -6), addDays(startOfDay(new Date()), 1)] },
  "30d": { label: "Últimos 30 dias", make: () => [addDays(startOfDay(new Date()), -29), addDays(startOfDay(new Date()), 1)] },
  "90d": { label: "Últimos 90 dias", make: () => [addDays(startOfDay(new Date()), -89), addDays(startOfDay(new Date()), 1)] },
  month: { label: "Este mês", make: () => [new Date(new Date().getFullYear(), new Date().getMonth(), 1), addDays(startOfDay(new Date()), 1)] },
  all: { label: "Todo o período", make: () => [new Date(2020, 0, 1), addDays(startOfDay(new Date()), 1)] },
};

export function getRange() {
  const saved = JSON.parse(sessionStorage.getItem(RANGE_KEY) || "null");
  if (saved && saved.preset && PRESETS[saved.preset]) {
    const [from, to] = PRESETS[saved.preset].make();
    return { preset: saved.preset, from, to };
  }
  if (saved && saved.from) return { preset: "", from: new Date(saved.from), to: new Date(saved.to) };
  const [from, to] = PRESETS["7d"].make();
  return { preset: "7d", from, to };
}
export function setRange(range) {
  sessionStorage.setItem(RANGE_KEY, JSON.stringify(range.preset ? { preset: range.preset } : { from: range.from.toISOString(), to: range.to.toISOString() }));
}
export const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export const rangeQuery = (range = getRange()) => `from=${encodeURIComponent(range.from.toISOString())}&to=${encodeURIComponent(range.to.toISOString())}&tz=${encodeURIComponent(tz)}`;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const rangeLabel = (r = getRange()) => (r.preset && r.preset !== "7d" && r.preset !== "30d" && r.preset !== "90d" && r.preset !== "month" ? PRESETS[r.preset].label : `${r.from.toLocaleDateString("pt-BR")} – ${addDays(r.to, -1).toLocaleDateString("pt-BR")}`);

/** Period picker with presets, custom dates and ‹ › shifting. Calls `onChange(range)`. */
export function rangePicker(onChange) {
  const wrap = document.createElement("div");
  wrap.className = "range";
  const render = () => {
    wrap.innerHTML = `<button class="btn" data-open>${icon("calendar", 16)}<span>${esc(rangeLabel())}</span></button>
      <button class="icon-btn" data-shift="-1" aria-label="Período anterior">‹</button><button class="icon-btn" data-shift="1" aria-label="Próximo período">›</button>`;
    wrap.querySelector("[data-open]").onclick = open;
    wrap.querySelectorAll("[data-shift]").forEach((b) => (b.onclick = () => {
      const r = getRange();
      const span = r.to - r.from;
      const sign = Number(b.dataset.shift);
      const next = { preset: "", from: new Date(+r.from + sign * span), to: new Date(+r.to + sign * span) };
      setRange(next);
      render();
      onChange(getRange());
    }));
  };
  const open = () => {
    document.querySelector(".popover")?.remove();
    const r = getRange();
    const pop = document.createElement("div");
    pop.className = "popover";
    pop.innerHTML = `<div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<button class="${r.preset === k ? "on" : ""}" data-p="${k}">${p.label}</button>`).join("")}</div>
      <div class="custom"><label class="field"><span>De</span><input class="input" type="date" name="from" value="${ymd(r.from)}"></label>
      <label class="field"><span>Até</span><input class="input" type="date" name="to" value="${ymd(addDays(r.to, -1))}"></label>
      <button class="btn primary" data-apply>Aplicar</button><small class="muted">Fuso: ${esc(tz)}</small></div>`;
    document.body.append(pop);
    const a = wrap.getBoundingClientRect();
    pop.style.top = `${a.bottom + window.scrollY + 6}px`;
    pop.style.left = `${Math.max(8, a.right + window.scrollX - pop.offsetWidth)}px`;
    const close = (e) => {
      if (e && (pop.contains(e.target) || wrap.contains(e.target))) return;
      pop.remove();
      document.removeEventListener("mousedown", close);
    };
    setTimeout(() => document.addEventListener("mousedown", close));
    pop.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => {
      setRange({ preset: b.dataset.p });
      close();
      render();
      onChange(getRange());
    }));
    pop.querySelector("[data-apply]").onclick = () => {
      const [fy, fm, fd] = pop.querySelector("[name=from]").value.split("-").map(Number);
      const [ty, tm, td] = pop.querySelector("[name=to]").value.split("-").map(Number);
      if (!fy || !ty) return;
      const from = new Date(fy, fm - 1, fd), to = new Date(ty, tm - 1, td + 1);
      if (to <= from) return toast("A data final deve ser depois da inicial", "err");
      setRange({ preset: "", from, to });
      close();
      render();
      onChange(getRange());
    };
  };
  render();
  return wrap;
}

export const PALETTE = ["#65A30D", "#2563EB", "#DB2777", "#EA580C", "#7C3AED", "#0891B2", "#CA8A04", "#DC2626", "#059669", "#9333EA", "#0EA5E9", "#F59E0B"];

export const COUNTRY = (code) => {
  if (!code || code === "Desconhecido") return "Desconhecido";
  try {
    return new Intl.DisplayNames(["pt-BR"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
};
export const flag = (code) => (/^[A-Z]{2}$/.test(code || "") ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "🌐");
